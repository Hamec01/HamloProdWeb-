import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { requireOrderActor, orderError } from "@/lib/orders/access";
import { cancelPurchaseRequest } from "@/lib/orders/cancel";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const guard = await requireOrderActor(request, true);
  if (!guard.ok) return guard.response;

  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) {
    return NextResponse.json({ error: "Invalid order." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction((tx) =>
      cancelPurchaseRequest(tx, orderId, guard.actor),
    );
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return orderError(error);
  }
}
