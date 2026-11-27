import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { userAdminGuard, privateHeaders, userError } from "@/lib/users/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const guard = await userAdminGuard(request);
  if (!guard.ok) return guard.response;
  try {
    const count = await prisma.order.count({
      where: {
        provider: "contact",
        status: "draft",
        adminArchivedAt: null,
        ruPaymentAttempt: { isNot: null },
      },
    });
    return NextResponse.json({ count }, { headers: privateHeaders });
  } catch (e) {
    return userError(e);
  }
}
