import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import {
  createGuestPayPalCheckout,
  expirePayPalHolds,
  startPayPalBeatCheckout,
  processPayPalPayment,
  refundPayPalPayment,
  paypalEffects,
  type paypalApi,
} from "./service";
import type { PayPalOrder } from "./api";
import { lockBeatForExclusiveSale } from "@/lib/orders/exclusive-sale";
import { getHpdgAccountAccess } from "@/lib/hpdg/account-access";
import { hasPayPalAccess, paypalAccessToken } from "./access";
const enabled = process.env.PAYPAL_INTEGRATION_TEST === "1";
test(
  "direct PayPal: inventory, server confirmation, exact-once points, HPDG entitlement and refunds",
  { skip: !enabled, timeout: 60000 },
  async (t) => {
    assert.equal(
      new URL(process.env.DATABASE_URL!).pathname,
      "/hamloprod_rf_payment_test",
    );
    assert.equal(process.env.RESEND_API_KEY, "");
    const db2 = new PrismaClient();
    const users: string[] = [],
      beats: string[] = [],
      payments: string[] = [],
      keys: string[] = [];
    t.after(async () => {
      await prisma.payPalPayment.deleteMany({
        where: {
          OR: [{ id: { in: payments } }, { order: { beatId: { in: beats } } }],
        },
      });
      await prisma.order.deleteMany({ where: { beatId: { in: beats } } });
      await prisma.beat.deleteMany({ where: { id: { in: beats } } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
      await prisma.hpdgLicenseKey.deleteMany({ where: { id: { in: keys } } });
      await db2.$disconnect();
      await prisma.$disconnect();
    });
    const makeUser = async () => {
      const user = await prisma.user.create({
        data: {
          email: `paypal-${randomUUID()}@example.invalid`,
          emailVerifiedAt: new Date(),
        },
      });
      users.push(user.id);
      return user;
    };
    const a = await makeUser(),
      b = await makeUser();
    const drive = "https://drive.google.com/file/d/paypal-fixture-private/view";
    async function makeOrder(file = true, user = a) {
      const tag = randomUUID();
      const beat = await prisma.beat.create({
        data: {
          slug: `paypal-${tag}`,
          caseNumber: `PP-${tag}`,
          title: "PayPal fixture",
          priceUsd: 20,
          priceRub: 2000,
          publishedAt: new Date(),
          ...(file ? { delivery: { create: { url: drive } } } : {}),
        },
      });
      beats.push(beat.id);
      return prisma.order.create({
        data: {
          beatId: beat.id,
          buyerUserId: user.id,
          buyerEmail: user.email,
          buyerName: "Fixture Buyer",
          buyerCountry: "Finland",
          buyerCity: "Helsinki",
          basePrice: 20,
          finalPrice: 20,
          basePriceUsd: 20,
          finalPriceUsd: 20,
          provider: "paypal",
          currency: "USD",
          market: "global",
          termsAcceptedAt: new Date(),
          personalDataConsentAt: new Date(),
          contract: {
            create: {
              beatId: beat.id,
              buyerEmail: user.email,
              htmlSnapshot: "<!doctype html><p>Accepted fixture</p>",
            },
          },
        },
      });
    }
    const remotes = new Map<string, PayPalOrder>();
    let creates = 0,
      captures = 0,
      emails = 0,
      licenses = 0;
    const api: typeof paypalApi = {
      create: async (input) => {
        creates++;
        const id = `ORDER${creates.toString().padStart(12, "0")}`;
        remotes.set(id, {
          id,
          intent: "CAPTURE",
          status: "CREATED",
          purchase_units: [
            {
              reference_id: input.id,
              custom_id: input.id,
              amount: {
                value: (input.amountMinor / 100).toFixed(2),
                currency_code: input.currency,
              },
            },
          ],
        });
        return {
          id,
          approvalUrl: `https://www.sandbox.paypal.com/checkoutnow?token=${id}`,
        };
      },
      retrieve: async (id) => structuredClone(remotes.get(id)!),
      capture: async (id) => {
        captures++;
        const order = remotes.get(id)!;
        order.status = "COMPLETED";
        order.purchase_units![0].payments = {
          captures: [
            {
              id: `CAPTURE${id.slice(5)}`,
              status: "COMPLETED",
              final_capture: true,
              amount: { ...order.purchase_units![0].amount! },
            },
          ],
        };
        return structuredClone(order);
      },
    };
    const effects: typeof paypalEffects = {
      issueLicense: async () => {
        licenses++;
        return null as never;
      },
      receipt: async () => ({ status: "skipped" }) as never,
      keyEmail: async () => {
        emails++;
        return { id: "fixture-mail" };
      },
    };
    const first = await makeOrder();
    await assert.rejects(
      startPayPalBeatCheckout(first.id, b.id, prisma, api),
      /ORDER_NOT_FOUND/,
    );
    const rival = await prisma.order.create({
      data: {
        beatId: first.beatId,
        buyerUserId: b.id,
        buyerEmail: b.email,
        provider: "paypal",
        basePriceUsd: 20,
        finalPriceUsd: 20,
        basePrice: 20,
        finalPrice: 20,
        currency: "USD",
        market: "global",
        termsAcceptedAt: new Date(),
        personalDataConsentAt: new Date(),
        contract: {
          create: {
            beatId: first.beatId,
            buyerEmail: b.email,
            htmlSnapshot: "<!doctype html><p>Accepted rival fixture</p>",
          },
        },
      },
    });
    const race = await Promise.allSettled([
      startPayPalBeatCheckout(first.id, a.id, prisma, api),
      startPayPalBeatCheckout(rival.id, b.id, db2, api),
    ]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    const winner = race.find((r) => r.status === "fulfilled")!;
    assert.equal(winner.status, "fulfilled");
    if (winner.status !== "fulfilled") throw Error("race failed");
    const payment = await prisma.payPalPayment.findUniqueOrThrow({
      where: { id: winner.value.paymentId },
    });
    const winningOrderId = winner.value.orderId,
      winningBuyerId = (
        await prisma.order.findUniqueOrThrow({ where: { id: winningOrderId } })
      ).buyerUserId!;
    assert.ok(
      hasPayPalAccess(paypalAccessToken(payment.id), payment.accessHash),
    );
    assert.equal(hasPayPalAccess("forged", payment.accessHash), false);
    assert.equal(
      await prisma.$transaction((tx) =>
        lockBeatForExclusiveSale(tx, first.beatId, a.id),
      ),
      false,
    );
    const initialCreates = creates;
    assert.equal(
      (
        await startPayPalBeatCheckout(
          winningOrderId,
          winningBuyerId,
          prisma,
          api,
        )
      ).paymentUrl,
      winner.value.paymentUrl,
    );
    assert.equal(creates, initialCreates);
    await processPayPalPayment(payment.id, prisma, api, effects);
    assert.equal(captures, 0);
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: winningOrderId } }))
        .status,
      "pending_payment",
    );
    const remote = remotes.get(payment.paypalOrderId!)!;
    remote.status = "APPROVED";
    const originalAmount = remote.purchase_units![0].amount!.value;
    remote.purchase_units![0].amount!.value = "0.01";
    await assert.rejects(
      processPayPalPayment(payment.id, prisma, api, effects),
      /PAYPAL_PAYMENT_MISMATCH/,
    );
    assert.equal(captures, 0);
    remote.purchase_units![0].amount!.value = originalAmount;
    await prisma.beatDelivery.update({
      where: { beatId: first.beatId },
      data: { url: "https://drive.google.com/file/d/changed-fixture/view" },
    });
    await Promise.all([
      processPayPalPayment(payment.id, prisma, api, effects),
      processPayPalPayment(payment.id, db2, api, effects),
    ]);
    const order = await prisma.order.findUniqueOrThrow({
      where: { id: winningOrderId },
    });
    assert.equal(order.status, "paid");
    assert.equal(order.deliveryMp3Url, drive);
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: first.beatId } }))
        .status,
      "sold",
    );
    assert.equal(
      (
        await prisma.loyaltyPoint.findUniqueOrThrow({
          where: { userId: winningBuyerId },
        })
      ).points,
      25,
    );
    await processPayPalPayment(payment.id, prisma, api, effects);
    assert.equal(
      (
        await prisma.loyaltyPoint.findUniqueOrThrow({
          where: { userId: winningBuyerId },
        })
      ).points,
      25,
    );
    assert.ok(licenses >= 1);
    const missing = await makeOrder(false);
    await assert.rejects(
      startPayPalBeatCheckout(missing.id, a.id, prisma, api),
      /BEAT_DELIVERY_MISSING/,
    );
    const unaccepted = await makeOrder();
    await prisma.order.update({
      where: { id: unaccepted.id },
      data: { termsAcceptedAt: null },
    });
    await assert.rejects(
      startPayPalBeatCheckout(unaccepted.id, a.id, prisma, api),
      /CHECKOUT_ACCEPTANCE_MISSING/,
    );
    const expiring = await makeOrder();
    const exp = await startPayPalBeatCheckout(expiring.id, a.id, prisma, api);
    await prisma.payPalPayment.update({
      where: { id: exp.paymentId },
      data: { expiresAt: new Date(0) },
    });
    await expirePayPalHolds(expiring.beatId);
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: expiring.id } }))
        .status,
      "failed",
    );
    remotes.get(
      (
        await prisma.payPalPayment.findUniqueOrThrow({
          where: { id: exp.paymentId },
        })
      ).paypalOrderId!,
    )!.status = "APPROVED";
    const beforeExpired = captures;
    assert.equal(
      (await processPayPalPayment(exp.paymentId, prisma, api, effects)).status,
      "expired",
    );
    assert.equal(captures, beforeExpired);
    const uncertain = await makeOrder();
    const uncertainCheckout = await startPayPalBeatCheckout(
      uncertain.id,
      a.id,
      prisma,
      api,
    );
    const uncertainPayment = await prisma.payPalPayment.findUniqueOrThrow({
      where: { id: uncertainCheckout.paymentId },
    });
    remotes.get(uncertainPayment.paypalOrderId!)!.status = "APPROVED";
    const interruptedApi = {
      ...api,
      capture: async () => {
        throw Error("network interrupted");
      },
    };
    await processPayPalPayment(
      uncertainPayment.id,
      prisma,
      interruptedApi,
      effects,
    );
    await prisma.payPalPayment.update({
      where: { id: uncertainPayment.id },
      data: { expiresAt: new Date(0) },
    });
    await expirePayPalHolds(uncertain.beatId);
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: uncertain.id } }))
        .status,
      "pending_payment",
    );
    await processPayPalPayment(uncertainPayment.id, prisma, api, effects);
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: uncertain.id } }))
        .status,
      "paid",
    );
    const pendingOrder = await makeOrder();
    const pendingCheckout = await startPayPalBeatCheckout(
      pendingOrder.id,
      a.id,
      prisma,
      api,
    );
    const pendingPayment = await prisma.payPalPayment.findUniqueOrThrow({
      where: { id: pendingCheckout.paymentId },
    });
    const pendingRemote = remotes.get(pendingPayment.paypalOrderId!)!;
    pendingRemote.status = "APPROVED";
    const pendingApi = {
      ...api,
      capture: async (external: string) => {
        const result = await api.capture(external, pendingPayment.id);
        remotes.get(
          external,
        )!.purchase_units![0].payments!.captures![0].status = "PENDING";
        return result;
      },
    };
    assert.equal(
      (
        await processPayPalPayment(
          pendingPayment.id,
          prisma,
          pendingApi,
          effects,
        )
      ).status,
      "capturing",
    );
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: pendingOrder.id } }))
        .status,
      "pending_payment",
    );
    pendingRemote.purchase_units![0].payments!.captures![0].status = "DECLINED";
    assert.equal(
      (await processPayPalPayment(pendingPayment.id, prisma, api, effects))
        .status,
      "expired",
    );
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: pendingOrder.id } }))
        .status,
      "failed",
    );

    const previousMode = process.env.PAYPAL_MODE;
    process.env.PAYPAL_MODE = "sandbox";
    try {
      const sandboxOrder = await makeOrder();
      const sandbox = await startPayPalBeatCheckout(
        sandboxOrder.id,
        a.id,
        prisma,
        api,
      );
      const sandboxPayment = await prisma.payPalPayment.findUniqueOrThrow({
        where: { id: sandbox.paymentId },
      });
      assert.equal(sandboxPayment.mode, "sandbox");
      const pointsBefore = (
        await prisma.loyaltyPoint.findUniqueOrThrow({ where: { userId: a.id } })
      ).points;
      remotes.get(sandboxPayment.paypalOrderId!)!.status = "APPROVED";
      const licenseCalls = licenses;
      assert.equal(
        (await processPayPalPayment(sandboxPayment.id, prisma, api, effects))
          .status,
        "completed",
      );
      assert.equal(
        (
          await prisma.order.findUniqueOrThrow({
            where: { id: sandboxOrder.id },
          })
        ).status,
        "failed",
      );
      assert.equal(
        (
          await prisma.beat.findUniqueOrThrow({
            where: { id: sandboxOrder.beatId },
          })
        ).status,
        "available",
      );
      assert.equal(
        (
          await prisma.loyaltyPoint.findUniqueOrThrow({
            where: { userId: a.id },
          })
        ).points,
        pointsBefore,
      );
      assert.equal(licenses, licenseCalls);
      const hpTest = await createGuestPayPalCheckout(
        { product: "hpdg", email: b.email },
        prisma,
        api,
      );
      payments.push(hpTest.paymentId);
      const hpTestPayment = await prisma.payPalPayment.findUniqueOrThrow({
        where: { id: hpTest.paymentId },
      });
      remotes.get(hpTestPayment.paypalOrderId!)!.status = "APPROVED";
      const emailCount = emails;
      assert.equal(
        (await processPayPalPayment(hpTestPayment.id, prisma, api, effects))
          .licenseKeyId,
        null,
      );
      assert.equal(emails, emailCount);
      process.env.PAYPAL_MODE = "live";
      await processPayPalPayment(hpTestPayment.id, prisma, api, effects);
      assert.equal(
        emails,
        emailCount,
        "switching to Live cannot fulfill old Sandbox payments",
      );
    } finally {
      if (previousMode === undefined) delete process.env.PAYPAL_MODE;
      else process.env.PAYPAL_MODE = previousMode;
    }

    const hp = await createGuestPayPalCheckout(
      { product: "hpdg", email: b.email, amountMinor: 1 },
      prisma,
      api,
    );
    payments.push(hp.paymentId);
    let hpPayment = await prisma.payPalPayment.findUniqueOrThrow({
      where: { id: hp.paymentId },
    });
    assert.equal(hpPayment.amountMinor, 999);
    assert.equal(hpPayment.currency, "EUR");
    remotes.get(hpPayment.paypalOrderId!)!.status = "APPROVED";
    hpPayment = await processPayPalPayment(hp.paymentId, prisma, api, effects);
    keys.push(hpPayment.licenseKeyId!);
    assert.equal((await getHpdgAccountAccess(b.id)).status, "purchased");
    assert.equal(emails, 1);
    await processPayPalPayment(hp.paymentId, prisma, api, effects);
    assert.equal(emails, 1);
    assert.equal(
      await prisma.hpdgLicenseKey.count({ where: { email: b.email } }),
      1,
    );
    const repeat = await createGuestPayPalCheckout(
      { product: "hpdg", email: b.email },
      prisma,
      api,
    );
    payments.push(repeat.paymentId);
    const repeatPending = await prisma.payPalPayment.findUniqueOrThrow({
      where: { id: repeat.paymentId },
    });
    remotes.get(repeatPending.paypalOrderId!)!.status = "APPROVED";
    const repeatPaid = await processPayPalPayment(
      repeat.paymentId,
      prisma,
      api,
      effects,
    );
    assert.equal(repeatPaid.licenseKeyId, hpPayment.licenseKeyId);
    assert.equal(repeatPaid.createdKey, false);
    await refundPayPalPayment(hpPayment.captureId!);
    assert.equal((await getHpdgAccountAccess(b.id)).status, "purchased");
    await refundPayPalPayment(repeatPaid.captureId!);
    assert.equal((await getHpdgAccountAccess(b.id)).status, "not_purchased");
    assert.ok(
      (
        await prisma.hpdgLicenseKey.findUniqueOrThrow({
          where: { id: hpPayment.licenseKeyId! },
        })
      ).revokedAt,
    );
    const tip = await createGuestPayPalCheckout(
      { product: "tip", amountMinor: 300 },
      prisma,
      api,
    );
    payments.push(tip.paymentId);
    const tipPayment = await prisma.payPalPayment.findUniqueOrThrow({
      where: { id: tip.paymentId },
    });
    remotes.get(tipPayment.paypalOrderId!)!.status = "APPROVED";
    assert.equal(
      (await processPayPalPayment(tip.paymentId, prisma, api, effects))
        .licenseKeyId,
      null,
    );
    assert.equal(emails, 2);
  },
);
