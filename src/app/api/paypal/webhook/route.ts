import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import {
  verifyPayPalWebhook,
  retrievePayPalCapture,
} from "@/lib/payments/paypal/api";
import {
  processPayPalPayment,
  refundPayPalPayment,
} from "@/lib/payments/paypal/service";
export const runtime = "nodejs";
export const maxDuration = 120;
const eventSchema = z.looseObject({
  id: z.string(),
  event_type: z.string(),
  resource: z.record(z.string(), z.unknown()),
});
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 256000)
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  let event: z.infer<typeof eventSchema>;
  try {
    event = eventSchema.parse(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }
  try {
    if (!(await verifyPayPalWebhook(request.headers, event)))
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    if (
      [
        "CHECKOUT.ORDER.APPROVED",
        "PAYMENT.CAPTURE.COMPLETED",
        "PAYMENT.CAPTURE.PENDING",
        "PAYMENT.CAPTURE.DENIED",
      ].includes(event.event_type)
    ) {
      const related = event.resource.supplementary_data as
        | { related_ids?: { order_id?: string } }
        | undefined;
      const externalId =
        event.event_type === "CHECKOUT.ORDER.APPROVED"
          ? event.resource.id
          : related?.related_ids?.order_id;
      if (typeof externalId !== "string")
        return NextResponse.json({ received: true, ignored: true });
      const payment = await prisma.payPalPayment.findUnique({
        where: { paypalOrderId: externalId },
        select: { id: true },
      });
      if (payment) {
        const result = await processPayPalPayment(payment.id);
        if (result.status === "conflict")
          console.error("[paypal] payment requires reconciliation", {
            paymentId: payment.id,
          });
      }
    } else if (
      ["PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED"].includes(
        event.event_type,
      )
    ) {
      const related = event.resource.supplementary_data as
        | { related_ids?: { capture_id?: string } }
        | undefined;
      const links = event.resource.links as
        | { rel: string; href: string }[]
        | undefined;
      const linkId = links
        ?.find((link) => link.rel === "up")
        ?.href.match(/\/v2\/payments\/captures\/([A-Z0-9]+)$/)?.[1];
      const captureId =
        related?.related_ids?.capture_id ||
        linkId ||
        (event.event_type === "PAYMENT.CAPTURE.REVERSED" &&
        typeof event.resource.id === "string"
          ? event.resource.id
          : null);
      if (captureId) {
        const capture = await retrievePayPalCapture(captureId);
        if (["REFUNDED", "REVERSED"].includes(capture.status))
          await refundPayPalPayment(captureId);
      }
    }
    return NextResponse.json({ received: true });
  } catch {
    console.error("[paypal] webhook processing incomplete", {
      eventId: event.id,
      type: event.event_type,
    });
    return NextResponse.json(
      { error: "Payment processing incomplete" },
      { status: 503 },
    );
  }
}
