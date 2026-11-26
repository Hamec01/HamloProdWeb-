import { redirect } from "next/navigation";
import { requireAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
export async function workspaceAdmin() {
  const session = await requireAdminSession();
  if (session.role !== "ADMIN") redirect("/admin/dashboard");
  return session;
}
export async function workspaceBeats() {
  return prisma.beat.findMany({
    select: {
      id: true,
      title: true,
      caseNumber: true,
      priceUsd: true,
      priceRub: true,
      status: true,
    },
    orderBy: { createdAt: "desc" },
  });
}
