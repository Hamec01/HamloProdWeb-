import { prisma } from "@/lib/db/client";
import {
  checkBeatForBuyer,
  lockBeatRow,
  systemMessage,
} from "@/lib/orders/reservations";
import { preparedBeatDelivery } from "@/lib/delivery/beat-delivery";
import { refreshExpiredStripeHold } from "@/lib/payments/stripe-checkout";
import {
  ruPaymentLinkSchema,
  RU_PAYMENT_HOLD_MS,
  RU_REVIEW_HOLD_MS,
} from "./schema";

/** All ownership, agreement, inventory and price checks precede returning a URL.
 * A row records the buyer's request to open payment, never gateway success. */
export async function openRuPayment(orderId: string, buyerId: string) {
  const initial = await prisma.order.findFirst({
    where: { id: orderId, buyerUserId: buyerId },
    select: { beatId: true },
  });
  if (!initial) throw Error("ORDER_NOT_FOUND");
  await refreshExpiredStripeHold(initial.beatId);
  return prisma.$transaction(
    async (tx) => {
      await lockBeatRow(tx, initial.beatId);
      await tx.$queryRaw`SELECT id FROM orders WHERE id=${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findFirst({
        where: { id: orderId, buyerUserId: buyerId },
        include: { contract: true, ruPaymentAttempt: true },
      });
      if (!order) throw Error("ORDER_NOT_FOUND");
      if (
        order.status !== "draft" ||
        order.provider !== "contact" ||
        order.currency !== "RUB" ||
        order.licenseType !== "exclusive" ||
        order.finalPrice <= 0 ||
        order.discountPercent !== 0
      )
        throw Error("RU_PAYMENT_NOT_READY");
      if (
        !order.termsAcceptedAt ||
        !order.personalDataConsentAt ||
        !order.contract?.htmlSnapshot.startsWith("<!doctype html>") ||
        !order.buyerFullName?.trim() ||
        !order.buyerCountry?.trim() ||
        !order.buyerCity?.trim() ||
        !order.buyerEmail.trim()
      )
        throw Error("ORDER_NOT_READY");
      if (order.ruPaymentAttempt?.reportedPaidAt)
        throw Error("RU_PAYMENT_REPORTED");
      const beat = await checkBeatForBuyer(tx, order.beatId, buyerId);
      if (beat.reservationOrderId && beat.reservationOrderId !== orderId)
        throw Error("BEAT_RESERVED");
      const config = await tx.beatRuPaymentLink.findUnique({
        where: { beatId: beat.id },
      });
      if (!config?.url) throw Error("RU_PAYMENT_NOT_CONFIGURED");
      const parsed = ruPaymentLinkSchema.safeParse({ url: config.url });
      if (!parsed.success || !parsed.data.url)
        throw Error("RU_PAYMENT_NOT_CONFIGURED");
      if (order.ruPaymentAttempt && order.ruPaymentAttempt.url !== config.url)
        throw Error("RU_PAYMENT_LINK_CHANGED");
      if (
        order.basePrice !== beat.priceRub ||
        order.finalPrice !== beat.priceRub
      )
        throw Error("ORDER_PRICE_CHANGED");
      await preparedBeatDelivery(tx, beat.id);
      const now = new Date();
      let expiresAt = beat.reservationExpiresAt;
      // Reopening never extends an existing hold, including a 7-day reservation.
      if (!beat.reservationOrderId) {
        expiresAt = new Date(now.getTime() + RU_PAYMENT_HOLD_MS);
        await tx.beat.update({
          where: { id: beat.id },
          data: {
            status: "reserved",
            reservationOrderId: order.id,
            reservationBuyerId: buyerId,
            reservationExpiresAt: expiresAt,
          },
        });
      }
      if (!expiresAt) throw Error("BEAT_RESERVED");
      if (!order.ruPaymentAttempt) {
        await tx.ruPaymentAttempt.create({
          data: { orderId, url: config.url, openedAt: now, lastOpenedAt: now },
        });
        await systemMessage(
          tx,
          orderId,
          "Покупатель нажал кнопку перехода к оплате по ссылке РФ. Оплата ещё не подтверждена. Продавцу нужно проверить поступление денег в ЮMoney и вручную подтвердить заказ.",
        );
      } else {
        await tx.ruPaymentAttempt.update({
          where: { orderId },
          data: { lastOpenedAt: now, openCount: { increment: 1 } },
        });
      }
      await tx.order.update({
        where: { id: order.id },
        data: { adminArchivedAt: null, updatedAt: now },
      });
      return { url: config.url, expiresAt: expiresAt.toISOString(), orderId };
    },
    { timeout: 15000 },
  );
}

/** Self-report extends a review hold, not payment status or download access.
 * Late reports are still recorded even if another buyer now holds the beat. */
export async function reportRuPayment(orderId: string, buyerId: string) {
  const initial = await prisma.order.findFirst({
    where: { id: orderId, buyerUserId: buyerId },
    select: { beatId: true },
  });
  if (!initial) throw Error("ORDER_NOT_FOUND");
  return prisma.$transaction(
    async (tx) => {
      await lockBeatRow(tx, initial.beatId);
      await tx.$queryRaw`SELECT id FROM orders WHERE id=${orderId}::uuid FOR UPDATE`;
      const order = await tx.order.findFirst({
        where: { id: orderId, buyerUserId: buyerId },
        include: { ruPaymentAttempt: true },
      });
      if (!order) throw Error("ORDER_NOT_FOUND");
      if (
        order.provider !== "contact" ||
        order.currency !== "RUB" ||
        !order.ruPaymentAttempt
      )
        throw Error("RU_PAYMENT_NOT_READY");
      if (order.status === "paid")
        return { reported: true, alreadyPaid: true, holdExtended: false };
      if (
        order.status !== "draft" ||
        order.provider !== "contact" ||
        order.currency !== "RUB" ||
        !order.ruPaymentAttempt
      )
        throw Error("RU_PAYMENT_NOT_READY");
      if (order.ruPaymentAttempt.reportedPaidAt) {
        const held = await tx.beat.findUniqueOrThrow({
          where: { id: order.beatId },
          select: { reservationOrderId: true, reservationExpiresAt: true },
        });
        return {
          reported: true,
          alreadyPaid: false,
          holdExtended:
            held.reservationOrderId === orderId &&
            Boolean(
              held.reservationExpiresAt &&
              held.reservationExpiresAt > new Date(),
            ),
          expiresAt:
            held.reservationOrderId === orderId
              ? (held.reservationExpiresAt?.toISOString() ?? null)
              : null,
        };
      }
      let holdExtended = false;
      let expiresAt: string | null = null;
      try {
        const beat = await checkBeatForBuyer(tx, order.beatId, buyerId);
        if (!beat.reservationOrderId || beat.reservationOrderId === order.id) {
          const until = new Date(
            Math.max(
              Date.now() + RU_REVIEW_HOLD_MS,
              beat.reservationExpiresAt?.getTime() || 0,
            ),
          );
          await tx.beat.update({
            where: { id: beat.id },
            data: {
              status: "reserved",
              reservationOrderId: order.id,
              reservationBuyerId: buyerId,
              reservationExpiresAt: until,
            },
          });
          holdExtended = true;
          expiresAt = until.toISOString();
        }
      } catch (e) {
        if (
          !(e instanceof Error) ||
          ![
            "BEAT_NOT_AVAILABLE",
            "BEAT_RESERVED",
            "BEAT_PAYMENT_PENDING",
          ].includes(e.message)
        )
          throw e;
      }
      await tx.ruPaymentAttempt.update({
        where: { orderId },
        data: { reportedPaidAt: new Date() },
      });
      await tx.order.update({
        where: { id: orderId },
        data: { adminArchivedAt: null, updatedAt: new Date() },
      });
      await systemMessage(
        tx,
        orderId,
        "Покупатель сообщил: «Я оплатил». Это сообщение покупателя, деньги ещё не подтверждены. Продавцу нужно проверить перевод в ЮMoney и вручную подтвердить заказ." +
          (holdExtended
            ? " Бронь продлена на время проверки."
            : " Внимание: продлить бронь не удалось — проверьте доступность бита перед подтверждением."),
      );
      return { reported: true, alreadyPaid: false, holdExtended, expiresAt };
    },
    { timeout: 15000 },
  );
}
