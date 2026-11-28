import { randomUUID } from "node:crypto";
import type { PayPalPayment, Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import {
  checkBeatForBuyer,
  lockBeatRow,
  systemMessage,
  releaseExpiredPayPalClaims,
} from "@/lib/orders/reservations";
import { lockBeatForExclusiveSale } from "@/lib/orders/exclusive-sale";
import {
  preparedBeatDelivery,
  attachPaidBeatDelivery,
} from "@/lib/delivery/beat-delivery";
import { awardSalePoints } from "@/lib/loyalty/award-sale";
import { ensureOrderLicense } from "@/lib/contracts/issue";
import { sendOrderReceipt } from "@/lib/contracts/receipt-email";
import { buildKeyEmail, getMailConfig, sendEmail } from "@/lib/hpdg/key-email";
import { generateLicenseKey, licenseKeyHash } from "@/lib/hpdg/license-key";
import {
  capturePayPalOrder,
  confirmedCapture,
  createPayPalOrder,
  retrievePayPalOrder,
} from "./api";
import { HPDG_PAYPAL_AMOUNT_MINOR, PAYPAL_HOLD_MS } from "./config";
import { paypalAccessHash, paypalAccessToken } from "./access";

export const paypalApi = {
  create: createPayPalOrder,
  retrieve: retrievePayPalOrder,
  capture: capturePayPalOrder,
};
export const paypalEffects = {
  issueLicense: ensureOrderLicense,
  receipt: sendOrderReceipt,
  keyEmail: (email: string, key: string, id: string) =>
    sendEmail(email, buildKeyEmail({ key }), getMailConfig(), {
      idempotencyKey: `paypal-hpdg-${id}`,
    }),
};
const accessHash = (id: string) => paypalAccessHash(paypalAccessToken(id));

async function lockPayment(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM paypal_payments WHERE id = ${id}::uuid FOR UPDATE`;
  return tx.payPalPayment.findUniqueOrThrow({ where: { id } });
}
async function createRemote(
  payment: PayPalPayment,
  title: string,
  db: PrismaClient,
  api: typeof paypalApi,
) {
  if (payment.approvalUrl && payment.paypalOrderId)
    return { paymentId: payment.id, paymentUrl: payment.approvalUrl };
  if (payment.status !== "created" || payment.expiresAt <= new Date())
    throw Error("PAYPAL_CHECKOUT_EXPIRED");
  const site = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://hamloprod.org"
  ).replace(/\/$/, "");
  const remote = await api.create({
    id: payment.id,
    title,
    amountMinor: payment.amountMinor,
    currency: payment.currency,
    returnUrl: `${site}/paypal/return?payment=${payment.id}`,
    cancelUrl: `${site}/paypal/return?payment=${payment.id}&cancelled=1`,
  });
  // A late remote response cannot resurrect a checkout already released locally.
  const saved = await db.payPalPayment.updateMany({
    where: { id: payment.id, status: "created", paypalOrderId: null },
    data: { paypalOrderId: remote.id, approvalUrl: remote.approvalUrl },
  });
  if (!saved.count) {
    const existing = await db.payPalPayment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    if (existing.paypalOrderId !== remote.id || existing.status === "expired")
      throw Error("PAYPAL_CHECKOUT_EXPIRED");
  }
  if (payment.orderId)
    await db.order.updateMany({
      where: {
        id: payment.orderId,
        provider: "paypal",
        status: "pending_payment",
      },
      data: { paymentExternalId: remote.id, paymentUrl: remote.approvalUrl },
    });
  return { paymentId: payment.id, paymentUrl: remote.approvalUrl };
}

/** An unapproved PayPal order cannot charge by itself: only our capture API can
 * charge. Never release a claim after a capture was attempted or is uncertain. */
export async function expirePayPalHolds(
  beatId: string,
  db: PrismaClient = prisma,
) {
  await db.$transaction(async (tx) => {
    await lockBeatRow(tx, beatId);
    await releaseExpiredPayPalClaims(tx, beatId);
  });
}

export async function startPayPalBeatCheckout(
  orderId: string,
  buyerId: string,
  db: PrismaClient = prisma,
  api = paypalApi,
) {
  const initial = await db.order.findFirst({
    where: { id: orderId, buyerUserId: buyerId },
    select: { beatId: true },
  });
  if (!initial) throw Error("ORDER_NOT_FOUND");
  await expirePayPalHolds(initial.beatId, db);
  const payment = await db.$transaction(async (tx) => {
    await lockBeatRow(tx, initial.beatId);
    const order = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { contract: true, beat: true, paypalPayment: true },
    });
    if (
      order.buyerUserId !== buyerId ||
      order.provider !== "paypal" ||
      order.currency !== "USD" ||
      order.market !== "global"
    )
      throw Error("PROVIDER_NOT_SUPPORTED");
    if (order.status === "pending_payment" && order.paypalPayment)
      return order.paypalPayment;
    if (order.status !== "draft") throw Error("ORDER_NOT_DRAFT");
    await checkBeatForBuyer(tx, order.beatId, buyerId, false, orderId);
    if (
      !order.termsAcceptedAt ||
      !order.personalDataConsentAt ||
      !order.contract?.htmlSnapshot.startsWith("<!doctype html>")
    )
      throw Error("CHECKOUT_ACCEPTANCE_MISSING");
    if (
      order.finalPrice < 1 ||
      order.discountPercent !== 0 ||
      order.finalPrice !== order.basePrice ||
      order.finalPrice !== order.beat.priceUsd
    )
      throw Error("ORDER_PRICE_CHANGED");
    const delivery = await preparedBeatDelivery(tx, order.beatId);
    const id = randomUUID(),
      expiresAt = new Date(Date.now() + PAYPAL_HOLD_MS);
    const result = await tx.payPalPayment.create({
      data: {
        id,
        product: "beat",
        mode:
          process.env.PAYPAL_MODE?.trim() === "sandbox" ? "sandbox" : "live",
        orderId,
        email: order.buyerEmail,
        amountMinor: order.finalPrice * 100,
        currency: "USD",
        accessHash: accessHash(id),
        expiresAt,
      },
    });
    await tx.order.update({
      where: { id: orderId },
      data: {
        status: "pending_payment",
        paymentProvider: "paypal",
        expiresAt,
        ...delivery,
      },
    });
    return result;
  });
  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { beat: { select: { title: true } } },
  });
  const remote = await createRemote(payment, order.beat.title, db, api);
  return {
    kind: "paid" as const,
    orderId,
    status: "pending_payment" as const,
    ...remote,
  };
}

export async function createGuestPayPalCheckout(
  input: { product: "hpdg" | "tip"; email?: string; amountMinor?: number },
  db: PrismaClient = prisma,
  api = paypalApi,
) {
  const amount =
    input.product === "hpdg" ? HPDG_PAYPAL_AMOUNT_MINOR : input.amountMinor;
  if (!Number.isSafeInteger(amount) || amount! < 100 || amount! > 50000)
    throw Error("PAYPAL_INVALID_AMOUNT");
  if (input.product === "hpdg" && !input.email)
    throw Error("PAYPAL_EMAIL_REQUIRED");
  const id = randomUUID();
  const payment = await db.payPalPayment.create({
    data: {
      id,
      product: input.product,
      mode: process.env.PAYPAL_MODE?.trim() === "sandbox" ? "sandbox" : "live",
      email: input.email?.trim().toLowerCase() || null,
      amountMinor: amount!,
      currency: "EUR",
      accessHash: accessHash(id),
      expiresAt: new Date(Date.now() + PAYPAL_HOLD_MS),
    },
  });
  return createRemote(
    payment,
    input.product === "hpdg" ? "HPDG — license" : "HamloProd — optional tip",
    db,
    api,
  );
}

async function deliver(
  payment: PayPalPayment,
  db: PrismaClient,
  effects: typeof paypalEffects,
) {
  if (
    payment.status !== "completed" ||
    payment.refundedAt ||
    payment.mode === "sandbox"
  )
    return;
  if (payment.product === "beat" && payment.orderId) {
    await effects.issueLicense(payment.orderId);
    await effects.receipt(payment.orderId);
  }
  if (
    payment.product === "hpdg" &&
    !payment.emailedAt &&
    payment.email &&
    payment.licenseKeyId
  ) {
    const key = await db.hpdgLicenseKey.findUniqueOrThrow({
      where: { id: payment.licenseKeyId },
      select: { key: true, revokedAt: true },
    });
    if (key.revokedAt) return;
    await effects.keyEmail(payment.email, key.key, payment.id);
    const now = new Date();
    await db.$transaction([
      db.payPalPayment.update({
        where: { id: payment.id },
        data: { emailedAt: now },
      }),
      db.hpdgLicenseKey.update({
        where: { id: payment.licenseKeyId },
        data: { lastEmailedAt: now },
      }),
    ]);
  }
}

/** Both the authenticated browser return and verified webhooks enter here. A
 * browser redirect alone never proves a payment: read/capture on PayPal first. */
export async function processPayPalPayment(
  id: string,
  db: PrismaClient = prisma,
  api = paypalApi,
  effects = paypalEffects,
) {
  let payment = await db.payPalPayment.findUniqueOrThrow({ where: { id } });
  if (["expired", "refunded", "conflict"].includes(payment.status))
    return payment;
  if (payment.status === "completed") {
    await deliver(payment, db, effects);
    return payment;
  }
  if (!payment.paypalOrderId) return payment;
  const currentMode =
    process.env.PAYPAL_MODE?.trim() === "sandbox" ? "sandbox" : "live";
  if (payment.mode !== currentMode) throw Error("PAYPAL_ENVIRONMENT_MISMATCH");
  let remote = await api.retrieve(payment.paypalOrderId);
  // Validate ownership/price even before attempting a charge.
  confirmedCapture(remote, payment);
  if (remote.status === "APPROVED") {
    const claim = await db.$transaction(async (tx) => {
      if (payment.orderId) {
        const order = await tx.order.findUniqueOrThrow({
          where: { id: payment.orderId },
          select: { beatId: true },
        });
        await lockBeatRow(tx, order.beatId);
      }
      const current = await lockPayment(tx, id);
      if (
        ["completed", "refunded", "expired", "conflict"].includes(
          current.status,
        )
      )
        return false;
      if (current.status === "created" && current.expiresAt <= new Date()) {
        await tx.payPalPayment.update({
          where: { id },
          data: { status: "expired" },
        });
        if (current.orderId)
          await tx.order.updateMany({
            where: {
              id: current.orderId,
              provider: "paypal",
              status: "pending_payment",
            },
            data: { status: "failed" },
          });
        return false;
      }
      // This durable marker prevents any expiry/release while the network result
      // is uncertain. Retries use the same PayPal request id.
      if (current.orderId) {
        const order = await tx.order.findUniqueOrThrow({
          where: { id: current.orderId },
        });
        if (order.status !== "pending_payment" || order.provider !== "paypal")
          return false;
        await checkBeatForBuyer(
          tx,
          order.beatId,
          order.buyerUserId,
          true,
          order.id,
        );
      }
      await tx.payPalPayment.update({
        where: { id },
        data: { status: "capturing" },
      });
      return true;
    });
    if (!claim) return db.payPalPayment.findUniqueOrThrow({ where: { id } });
    try {
      await api.capture(payment.paypalOrderId, id);
    } catch {
      // A timeout may follow a successful capture. Read PayPal's authoritative
      // order below rather than guessing whether the charge succeeded.
    }
    remote = await api.retrieve(payment.paypalOrderId);
  }
  const capture = confirmedCapture(remote, payment);
  if (!capture) {
    const captures = remote.purchase_units?.[0].payments?.captures ?? [];
    const rejected =
      remote.status === "VOIDED" ||
      (remote.status === "COMPLETED" &&
        captures.length === 1 &&
        ["DECLINED", "FAILED"].includes(captures[0].status));
    if (rejected)
      await db.$transaction(async (tx) => {
        if (payment.orderId) {
          const order = await tx.order.findUniqueOrThrow({
            where: { id: payment.orderId },
            select: { beatId: true },
          });
          await lockBeatRow(tx, order.beatId);
        }
        const current = await lockPayment(tx, id);
        if (!["created", "capturing"].includes(current.status)) return;
        await tx.payPalPayment.update({
          where: { id },
          data: { status: "expired" },
        });
        if (current.orderId)
          await tx.order.updateMany({
            where: {
              id: current.orderId,
              provider: "paypal",
              status: "pending_payment",
            },
            data: { status: "failed" },
          });
      });
    return db.payPalPayment.findUniqueOrThrow({ where: { id } });
  }
  payment = await db.$transaction(async (tx) => {
    if (payment.orderId) {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: payment.orderId },
        select: { beatId: true },
      });
      await lockBeatRow(tx, order.beatId);
    }
    const current = await lockPayment(tx, id);
    if (["completed", "refunded", "conflict"].includes(current.status))
      return current;
    const paid = { captureId: capture.id, paidAt: new Date() };
    if (current.mode === "sandbox") {
      if (current.orderId) {
        await tx.order.updateMany({
          where: {
            id: current.orderId,
            provider: "paypal",
            status: "pending_payment",
          },
          data: { status: "failed" },
        });
        await systemMessage(
          tx,
          current.orderId,
          "Тест PayPal Sandbox успешно завершён. Настоящие деньги не получены; продажа, лицензия и поинты не оформлялись.",
        );
      }
      return tx.payPalPayment.update({
        where: { id },
        data: { ...paid, status: "completed" },
      });
    }

    if (current.product === "beat" && current.orderId) {
      const order = await tx.order.findUniqueOrThrow({
        where: { id: current.orderId },
      });
      if (
        order.status !== "pending_payment" ||
        order.provider !== "paypal" ||
        order.finalPrice * 100 !== current.amountMinor ||
        order.currency !== current.currency ||
        !(await lockBeatForExclusiveSale(
          tx,
          order.beatId,
          order.buyerUserId,
          order.id,
        ))
      ) {
        await systemMessage(
          tx,
          order.id,
          "Оплата PayPal получена, но выдача требует проверки продавцом. Не продавайте этот бит повторно.",
        );
        return tx.payPalPayment.update({
          where: { id },
          data: { ...paid, status: "conflict" },
        });
      }
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "paid",
          paidAt: paid.paidAt,
          rightsFormStatus: "not_started",
          paymentExternalId: current.paypalOrderId,
        },
      });
      await awardSalePoints(tx, order.id);
      await attachPaidBeatDelivery(tx, order.id);
    }
    let licenseKeyId: string | null = current.licenseKeyId,
      createdKey = current.createdKey;
    if (current.product === "hpdg" && current.email && !licenseKeyId) {
      // Serialise repeat PayPal purchases for the same email, including when no
      // license row exists yet (row locks alone cannot lock an absent row).
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`paypal-hpdg:${current.email}`}, 0))::text`;
      const active = await tx.hpdgLicenseKey.findFirst({
        where: { email: current.email, revokedAt: null },
        select: { id: true },
      });
      if (active) licenseKeyId = active.id;
      else {
        const key = generateLicenseKey();
        licenseKeyId = (
          await tx.hpdgLicenseKey.create({
            data: {
              key,
              keyHash: licenseKeyHash(key),
              email: current.email,
              source: "paypal",
            },
            select: { id: true },
          })
        ).id;
        createdKey = true;
      }
    }
    return tx.payPalPayment.update({
      where: { id },
      data: { ...paid, status: "completed", licenseKeyId, createdKey },
    });
  });
  await deliver(payment, db, effects);
  return payment;
}

export async function refundPayPalPayment(
  captureId: string,
  db: PrismaClient = prisma,
) {
  const payment = await db.payPalPayment.findUnique({ where: { captureId } });
  if (!payment) return;
  await db.$transaction(async (tx) => {
    const current = await lockPayment(tx, payment.id);
    await tx.payPalPayment.update({
      where: { id: current.id },
      data: { status: "refunded", refundedAt: new Date() },
    });
    if (current.orderId)
      await systemMessage(
        tx,
        current.orderId,
        "PayPal сообщил о возврате оплаты. Проверьте заказ; бит остаётся SOLD.",
      );
    if (current.licenseKeyId) {
      if (current.email)
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`paypal-hpdg:${current.email}`}, 0))::text`;
      const license = await tx.hpdgLicenseKey.findUniqueOrThrow({
        where: { id: current.licenseKeyId },
        select: { source: true },
      });
      const other = await tx.payPalPayment.count({
        where: {
          licenseKeyId: current.licenseKeyId,
          id: { not: current.id },
          status: "completed",
          refundedAt: null,
        },
      });
      const stripe = await tx.hpdgStripeCheckout.count({
        where: { licenseKeyId: current.licenseKeyId, refundedAt: null },
      });
      if (!other && !stripe && license.source === "paypal")
        await tx.hpdgLicenseKey.update({
          where: { id: current.licenseKeyId },
          data: { revokedAt: new Date(), revokedReason: "PayPal refund" },
        });
    }
  });
}
