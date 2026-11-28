import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSameOriginRequest } from "@/lib/auth/origin";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { prisma } from "@/lib/db/client";
import {
  hasPayPalAccess,
  paypalCookieName,
} from "@/lib/payments/paypal/access";
import { processPayPalPayment } from "@/lib/payments/paypal/service";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = z
    .object({ paymentId: z.uuid() })
    .safeParse(await request.json().catch(() => null));
  if (!body.success)
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const payment = await prisma.payPalPayment.findUnique({
      where: { id: body.data.paymentId },
      include: { order: { select: { buyerUserId: true } } },
    });
    if (!payment)
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    let allowed = hasPayPalAccess(
      request.cookies.get(paypalCookieName(payment.id))?.value,
      payment.accessHash,
    );
    if (payment.order) {
      const session = await getPublicSessionState();
      allowed =
        session.isAuthenticated && session.userId === payment.order.buyerUserId;
    }
    if (!allowed)
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const result = await processPayPalPayment(payment.id);
    return NextResponse.json(
      {
        status: result.status,
        product: result.product,
        sandbox: result.mode === "sandbox",
        orderId: result.orderId,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Не удалось проверить оплату. Повторите проверку / Could not verify payment. Please retry.",
      },
      { status: 503 },
    );
  }
}
