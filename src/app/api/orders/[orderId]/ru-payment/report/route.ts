import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireBuyer } from "@/lib/auth/public-guard";
import { reportRuPayment } from "@/lib/payments/ru-link/service";
import { orderError } from "@/lib/orders/access";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const guard = await requireBuyer(request);
  if (!guard.ok) return guard.response;
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success)
    return NextResponse.json({ error: "Некорректный заказ" }, { status: 400 });
  try {
    const result = await reportRuPayment(orderId, guard.context.userId);
    revalidatePath("/admin/licenses");
    revalidatePath(`/orders/${orderId}`);
    revalidatePath("/beats");
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    return orderError(e);
  }
}
