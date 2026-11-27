import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { openRuPayment, reportRuPayment } from "./service";
import { ruPaymentLinkSchema, RU_PAYMENT_HOLD_MS } from "./schema";
import {
  checkBeatForBuyer,
  reserveOrderBeat,
  releaseExpiredReservations,
  RESERVATION_MS,
} from "@/lib/orders/reservations";
import { lockBeatForExclusiveSale } from "@/lib/orders/exclusive-sale";
import { confirmManualOrder } from "@/lib/contracts/confirm-manual";
import { ContaboS3Storage } from "@/lib/storage/contabo-s3-storage";
const enabled = process.env.RF_PAYMENT_INTEGRATION_TEST === "1";
test(
  "RF payment link: agreement gates, tracked intent, atomic 30-minute hold, frozen order and manual-only fulfillment",
  { skip: !enabled, timeout: 120000 },
  async (t) => {
    assert.equal(
      new URL(process.env.DATABASE_URL!).pathname,
      "/hamloprod_rf_payment_test",
    );
    assert.equal(process.env.RESEND_API_KEY, "");
    for (const url of [
      "http://yoomoney.ru/x",
      "javascript:alert(1)",
      "https://user:pass@yoomoney.ru/x",
      "https://",
    ])
      assert.equal(ruPaymentLinkSchema.safeParse({ url }).success, false);
    assert.equal(
      ruPaymentLinkSchema.safeParse({ url: "https://yoomoney.ru/to/fixture" })
        .success,
      true,
    );
    const ids: string[] = [],
      userIds: string[] = [];
    const objects = new Map();
    const put = ContaboS3Storage.prototype.putObject,
      sign = ContaboS3Storage.prototype.createSignedDownloadUrl;
    ContaboS3Storage.prototype.putObject = async (i) => {
      objects.set(i.key, i.body);
      return { key: i.key, visibility: i.visibility };
    };
    ContaboS3Storage.prototype.createSignedDownloadUrl = async (i) => ({
      url: `https://fixture.invalid/${i.key}`,
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    });
    t.after(async () => {
      ContaboS3Storage.prototype.putObject = put;
      ContaboS3Storage.prototype.createSignedDownloadUrl = sign;
      await prisma.order.deleteMany({ where: { beatId: { in: ids } } });
      await prisma.beat.deleteMany({ where: { id: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      await prisma.$disconnect();
    });
    const makeUser = async () => {
      const u = await prisma.user.create({
        data: { email: `rf-${randomUUID()}@example.invalid` },
      });
      userIds.push(u.id);
      return u;
    };
    const a = await makeUser(),
      b = await makeUser();
    const makeBeat = async (withLink = true, delivery = true) => {
      const tag = randomUUID();
      const beat = await prisma.beat.create({
        data: {
          title: "RF Payment QA",
          slug: `rf-${tag}`,
          caseNumber: `RF-${tag}`,
          genre: "trap",
          status: "available",
          publishedAt: new Date(),
          priceUsd: 20,
          priceRub: 2000,
          ...(withLink
            ? {
                ruPaymentLink: {
                  create: { url: "https://payments.example.invalid/fixture" },
                },
              }
            : {}),
          ...(delivery
            ? {
                delivery: {
                  create: {
                    url: "https://drive.google.com/file/d/rf-fixture/view",
                  },
                },
              }
            : {}),
        },
      });
      ids.push(beat.id);
      return beat;
    };
    const makeOrder = async (beatId: string, user = a, accepted = true) =>
      prisma.order.create({
        data: {
          beatId,
          buyerUserId: user.id,
          buyerEmail: user.email,
          buyerFullName: "QA Buyer",
          buyerName: "QA Buyer",
          buyerCountry: "Россия",
          buyerCity: "Москва",
          provider: "contact",
          currency: "RUB",
          market: "ru",
          basePrice: 2000,
          finalPrice: 2000,
          basePriceUsd: 0,
          finalPriceUsd: 0,
          ...(accepted
            ? {
                termsAcceptedAt: new Date(),
                personalDataConsentAt: new Date(),
                contract: {
                  create: {
                    beatId,
                    buyerEmail: user.email,
                    htmlSnapshot:
                      "<!doctype html><html><body><p>Frozen buyer agreement</p></body></html>",
                  },
                },
              }
            : {}),
        },
      });
    const beat = await makeBeat();
    const order = await makeOrder(beat.id),
      other = await makeOrder(beat.id, b);
    await assert.rejects(openRuPayment(order.id, b.id), /ORDER_NOT_FOUND/);
    const before = Date.now();
    const opened = await openRuPayment(order.id, a.id);
    assert.equal(opened.url, "https://payments.example.invalid/fixture");
    assert.ok(
      Date.parse(opened.expiresAt) >= before + RU_PAYMENT_HOLD_MS &&
        Date.parse(opened.expiresAt) <= Date.now() + RU_PAYMENT_HOLD_MS,
    );
    const again = await openRuPayment(order.id, a.id);
    assert.equal(again.expiresAt, opened.expiresAt);
    assert.equal(
      (
        await prisma.ruPaymentAttempt.findUniqueOrThrow({
          where: { orderId: order.id },
        })
      ).openCount,
      2,
    );
    assert.equal(
      await prisma.orderMessage.count({ where: { orderId: order.id } }),
      1,
    );
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .status,
      "draft",
    );
    assert.equal(objects.size, 0);
    assert.equal(
      await prisma.beatPurchase.count({ where: { userId: a.id } }),
      0,
    );
    assert.equal(
      await prisma.orderReceiptEmail.count({ where: { orderId: order.id } }),
      0,
    );
    await assert.rejects(openRuPayment(other.id, b.id), /BEAT_RESERVED/);
    await assert.rejects(
      prisma.$transaction((tx) => checkBeatForBuyer(tx, beat.id, b.id)),
      /BEAT_RESERVED/,
    );
    assert.equal(
      await prisma.$transaction((tx) =>
        lockBeatForExclusiveSale(tx, beat.id, b.id),
      ),
      false,
    );
    await prisma.order.update({
      where: { id: order.id },
      data: { adminArchivedAt: new Date() },
    });
    await openRuPayment(order.id, a.id);
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .adminArchivedAt,
      null,
    );
    await prisma.beatRuPaymentLink.update({
      where: { beatId: beat.id },
      data: { url: "https://payments.example.invalid/changed" },
    });
    await assert.rejects(
      openRuPayment(order.id, a.id),
      /RU_PAYMENT_LINK_CHANGED/,
    );
    await prisma.beatRuPaymentLink.update({
      where: { beatId: beat.id },
      data: { url: opened.url },
    });
    const reportStart = Date.now();
    const report = await reportRuPayment(order.id, a.id);
    assert.equal(report.holdExtended, true);
    const reviewHold = await prisma.beat.findUniqueOrThrow({
      where: { id: beat.id },
    });
    assert.ok(
      reviewHold.reservationExpiresAt!.getTime() >= reportStart + 24 * 3600000,
    );
    const repeatReport = await reportRuPayment(order.id, a.id);
    assert.equal(repeatReport.holdExtended, true);
    assert.equal(
      (
        await prisma.beat.findUniqueOrThrow({ where: { id: beat.id } })
      ).reservationExpiresAt!.toISOString(),
      reviewHold.reservationExpiresAt!.toISOString(),
    );
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .status,
      "draft",
    );
    assert.equal(objects.size, 0);
    await assert.rejects(openRuPayment(order.id, a.id), /RU_PAYMENT_REPORTED/);
    await assert.rejects(reportRuPayment(order.id, b.id), /ORDER_NOT_FOUND/);
    const confirmed = await confirmManualOrder(order.id);
    assert.equal(confirmed.pdfReady, true);
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: beat.id } })).status,
      "sold",
    );
    assert.equal(
      (await prisma.loyaltyPoint.findUniqueOrThrow({ where: { userId: a.id } }))
        .points,
      25,
    );
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: order.id } }))
        .deliveryMp3Url,
      "https://drive.google.com/file/d/rf-fixture/view",
    );
    assert.equal(
      (
        await prisma.contract.findUniqueOrThrow({
          where: { orderId: order.id },
        })
      ).htmlSnapshot,
      "<!doctype html><html><body><p>Frozen buyer agreement</p></body></html>",
    );
    await confirmManualOrder(order.id);
    assert.equal(
      (await prisma.loyaltyPoint.findUniqueOrThrow({ where: { userId: a.id } }))
        .points,
      25,
    );
    await assert.rejects(openRuPayment(order.id, a.id), /RU_PAYMENT_NOT_READY/);
    const weeklyBeat = await makeBeat(),
      weekly = await makeOrder(weeklyBeat.id);
    const until = await prisma.$transaction((tx) =>
      reserveOrderBeat(tx, weekly.id, { userId: a.id, role: "buyer" }),
    );
    assert.ok(until.getTime() > Date.now() + RESERVATION_MS - 2000);
    assert.equal(
      (await openRuPayment(weekly.id, a.id)).expiresAt,
      until.toISOString(),
    );
    await reportRuPayment(weekly.id, a.id);
    assert.equal(
      (
        await prisma.beat.findUniqueOrThrow({ where: { id: weeklyBeat.id } })
      ).reservationExpiresAt!.toISOString(),
      until.toISOString(),
    );
    const missing = await makeBeat(false),
      missingOrder = await makeOrder(missing.id);
    await assert.rejects(
      openRuPayment(missingOrder.id, a.id),
      /RU_PAYMENT_NOT_CONFIGURED/,
    );
    assert.equal(
      await prisma.ruPaymentAttempt.count({
        where: { orderId: missingOrder.id },
      }),
      0,
    );
    const noFile = await makeBeat(true, false),
      noFileOrder = await makeOrder(noFile.id);
    await assert.rejects(
      openRuPayment(noFileOrder.id, a.id),
      /BEAT_DELIVERY_MISSING/,
    );
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: noFile.id } }))
        .status,
      "available",
    );
    const incomplete = await makeBeat(),
      incompleteOrder = await makeOrder(incomplete.id, a, false);
    await assert.rejects(
      openRuPayment(incompleteOrder.id, a.id),
      /ORDER_NOT_READY/,
    );
    const price = await makeBeat(),
      priceOrder = await makeOrder(price.id);
    await prisma.beat.update({
      where: { id: price.id },
      data: { priceRub: 3000 },
    });
    await assert.rejects(
      openRuPayment(priceOrder.id, a.id),
      /ORDER_PRICE_CHANGED/,
    );
    const raceBeat = await makeBeat(),
      raceA = await makeOrder(raceBeat.id),
      raceB = await makeOrder(raceBeat.id, b);
    const race = await Promise.allSettled([
      openRuPayment(raceA.id, a.id),
      openRuPayment(raceB.id, b.id),
    ]);
    assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(
      await prisma.ruPaymentAttempt.count({
        where: { orderId: { in: [raceA.id, raceB.id] } },
      }),
      1,
    );
    await prisma.beat.update({
      where: { id: raceBeat.id },
      data: { reservationExpiresAt: new Date(Date.now() - 1000) },
    });
    await releaseExpiredReservations();
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: raceBeat.id } }))
        .status,
      "available",
    );
    await openRuPayment(raceA.id, a.id);
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: raceBeat.id } }))
        .reservationOrderId,
      raceA.id,
    );
    const late = await makeBeat(),
      lateA = await makeOrder(late.id),
      lateB = await makeOrder(late.id, b);
    await openRuPayment(lateA.id, a.id);
    await prisma.beat.update({
      where: { id: late.id },
      data: { reservationExpiresAt: new Date(Date.now() - 1000) },
    });
    await releaseExpiredReservations();
    await openRuPayment(lateB.id, b.id);
    assert.equal((await reportRuPayment(lateA.id, a.id)).holdExtended, false);
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: late.id } }))
        .reservationOrderId,
      lateB.id,
    );
    assert.ok(
      (
        await prisma.ruPaymentAttempt.findUniqueOrThrow({
          where: { orderId: lateA.id },
        })
      ).reportedPaidAt,
    );
    console.log(
      "PASS: intent does not charge/sell/deliver; owner, consent, price and delivery gates; concurrent holds; 7-day hold preserved; expiry; manual PDF and 25 points once; local storage fixture, no real emails/payments",
    );
  },
);
