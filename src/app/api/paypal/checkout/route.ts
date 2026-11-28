import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { isSameOriginRequest } from "@/lib/auth/origin";
import { clientIp } from "@/lib/auth/request";
import { getSessionSecret } from "@/lib/auth/config";
import { prisma } from "@/lib/db/client";
import { canUsePayPal } from "@/lib/payments/paypal/availability";
import { createGuestPayPalCheckout } from "@/lib/payments/paypal/service";
import {
  paypalAccessToken,
  paypalCookieName,
} from "@/lib/payments/paypal/access";
export const runtime = "nodejs";
const schema = z.discriminatedUnion("product", [
  z.object({
    product: z.literal("hpdg"),
    email: z.string().trim().email().max(320),
  }),
  z.object({
    product: z.literal("tip"),
    amountMinor: z.number().int().min(100).max(50000),
  }),
]);
export async function POST(request: Request) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!(await canUsePayPal()))
    return NextResponse.json(
      { error: "PayPal пока недоступен / PayPal is not available yet." },
      { status: 503 },
    );
  const text = await request.text();
  if (text.length > 2048)
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const parsed = schema.safeParse(
    (() => {
      try {
        return JSON.parse(text);
      } catch {
        return null;
      }
    })(),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "Проверьте email или сумму / Check your email or amount." },
      { status: 400 },
    );
  try {
    const key = createHmac("sha256", getSessionSecret())
      .update(`paypal-checkout:${clientIp(request)}`)
      .digest("hex");
    const rows = await prisma.$queryRaw<{ attempts: number }[]>`
      INSERT INTO auth_throttle (key_hash, attempts, window_started_at, updated_at) VALUES (${key}, 1, now(), now())
      ON CONFLICT (key_hash) DO UPDATE SET
      attempts = CASE WHEN auth_throttle.window_started_at < now() - interval '15 minutes' THEN 1 ELSE auth_throttle.attempts + 1 END,
      window_started_at = CASE WHEN auth_throttle.window_started_at < now() - interval '15 minutes' THEN now() ELSE auth_throttle.window_started_at END,
      updated_at = now() RETURNING attempts`;
    if ((rows[0]?.attempts ?? 99) > 20)
      return NextResponse.json(
        {
          error: "Слишком много попыток. Попробуйте позже / Please try later.",
        },
        { status: 429 },
      );
    const result = await createGuestPayPalCheckout(parsed.data);
    const response = NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
    response.cookies.set(
      paypalCookieName(result.paymentId),
      paypalAccessToken(result.paymentId),
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 86400,
      },
    );
    return response;
  } catch {
    return NextResponse.json(
      {
        error:
          "Не удалось открыть PayPal. Повторите попытку / Could not open PayPal. Please retry.",
      },
      { status: 502 },
    );
  }
}
