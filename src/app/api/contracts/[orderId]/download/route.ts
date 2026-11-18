import { NextRequest, NextResponse } from "next/server";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { prisma } from "@/lib/db/client";
import { contractPdfDownload } from "@/lib/contracts/download";
import { z } from "zod";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const session = await getPublicSessionState();
  if (!session.isAuthenticated || !session.userId) return NextResponse.json({ error: "Login required." }, { status: 401 });
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) return NextResponse.json({ error: "Invalid order." }, { status: 400 });
  const order = await prisma.order.findFirst({ where: { id: orderId, buyerUserId: session.userId }, select: { status: true } });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (!["paid", "pending_free_checkout"].includes(order.status)) return NextResponse.json({ error: "Payment is not confirmed." }, { status: 409 });
  try {
    return await contractPdfDownload(orderId);
  } catch {
    return NextResponse.json({ error: "PDF пока недоступен. Повторите скачивание позже / Please retry the download later." }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } });
  }
}
