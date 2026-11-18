import { NextResponse } from "next/server";
import { requireAdminMutation } from "@/lib/auth/guard";
import { ensureOrderLicense } from "@/lib/contracts/issue";
import { prisma } from "@/lib/db/client";
import { userAdminGuard } from "@/lib/users/http";
import { contractPdfDownload } from "@/lib/contracts/download";
import { z } from "zod";

export const runtime = "nodejs";
export const maxDuration = 120;

function noStore(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export async function POST(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const guard = await requireAdminMutation(request);
  if (!guard.ok) return guard.response;
  if (guard.context.role !== "ADMIN") return noStore({ error: "Only an admin can access manual sale licenses." }, 403);

  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) return noStore({ error: "Invalid order." }, 400);
  const order = await prisma.order.findFirst({
    where: { id: orderId, licenseType: "exclusive", status: { in: ["paid", "pending_free_checkout"] } },
    select: {
      id: true,
      contractPdfKey: true,
      contract: { select: { htmlSnapshot: true } },
    },
  });
  if (!order) return noStore({ error: "Manual license sale not found." }, 404);

  try {
    await ensureOrderLicense(order.id);
    return noStore({ downloadUrl: `/api/admin/licenses/${order.id}/pdf` });
  } catch (error) {
    console.error("[admin:licenses] PDF retrieval failed", {
      orderId,
      error: error instanceof Error ? error.name : "unknown",
    });
    return noStore({ error: "Failed to prepare the license PDF." }, 500);
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const guard = await userAdminGuard(request);
  if (!guard.ok) return guard.response;
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) return noStore({ error: "Invalid order." }, 400);
  const order = await prisma.order.findFirst({ where: { id: orderId, licenseType: "exclusive", status: { in: ["paid", "pending_free_checkout"] } }, select: { id: true } });
  if (!order) return noStore({ error: "Оплаченная лицензия не найдена." }, 404);
  try { return await contractPdfDownload(order.id); }
  catch { return noStore({ error: "Не удалось скачать PDF. Повторите попытку позже." }, 503); }
}
