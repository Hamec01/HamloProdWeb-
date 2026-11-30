import type { Prisma } from "@prisma/client";
import { lockBeatRow, systemMessage, type OrderActor } from "./reservations";

const CANCELLABLE_STATUSES = new Set(["draft", "pending_payment"]);

export async function cancelPurchaseRequest(
  tx: Prisma.TransactionClient,
  orderId: string,
  actor: OrderActor,
) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { paypalPayment: { select: { id: true, status: true } } },
  });
  if (!order || (actor.role !== "admin" && order.buyerUserId !== actor.userId)) {
    throw new Error("ORDER_NOT_FOUND");
  }

  if (order.status === "cancelled") {
    return { status: "cancelled" as const, alreadyCancelled: true };
  }

  if (!CANCELLABLE_STATUSES.has(order.status)) {
    throw new Error("ORDER_CANNOT_CANCEL");
  }

  if (order.paypalPayment) {
    const locked = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT status FROM paypal_payments WHERE id = ${order.paypalPayment.id}::uuid FOR UPDATE
    `;
    const paymentStatus = locked[0]?.status ?? order.paypalPayment.status;
    if (paymentStatus !== "created") {
      throw new Error("ORDER_PAYMENT_IN_PROGRESS");
    }
    await tx.payPalPayment.update({
      where: { id: order.paypalPayment.id },
      data: { status: "expired" },
    });
  }

  await lockBeatRow(tx, order.beatId);
  const beat = await tx.beat.findUniqueOrThrow({ where: { id: order.beatId } });

  if (beat.reservationOrderId === order.id) {
    await tx.beat.update({
      where: { id: beat.id },
      data: {
        status: beat.status === "reserved" ? "available" : beat.status,
        reservationOrderId: null,
        reservationBuyerId: null,
        reservationExpiresAt: null,
      },
    });
  }

  const updated = await tx.order.updateMany({
    where: { id: order.id, status: { in: ["draft", "pending_payment"] } },
    data: { status: "cancelled" },
  });
  if (updated.count === 0) {
    throw new Error("ORDER_CANNOT_CANCEL");
  }

  await systemMessage(
    tx,
    order.id,
    actor.role === "admin"
      ? "Заявка отменена."
      : "Покупатель отозвал заявку на покупку.",
  );

  return { status: "cancelled" as const, alreadyCancelled: false };
}
