import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";
import { userAdminGuard } from "@/lib/users/http";
import { contactSchema } from "@/lib/contracts/workspace-schema";
import { saveContact } from "@/lib/contracts/workspace/contacts";
import {
  workspaceHeaders,
  workspaceError,
} from "@/lib/contracts/workspace/http";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const guard = await userAdminGuard(request);
  if (!guard.ok) return guard.response;
  const q = (new URL(request.url).searchParams.get("q") || "")
    .trim()
    .slice(0, 100)
    .replace(/[\\%_]/g, "\\$&");
  const [contacts, users] = await Promise.all([
    prisma.buyerContact.findMany({
      where: {
        archivedAt: null,
        ...(q
          ? {
              OR: [
                { fullName: { contains: q, mode: "insensitive" } },
                { stageName: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { city: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { fullName: "asc" },
      take: 30,
    }),
    q.length >= 2
      ? prisma.user.findMany({
          where: {
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { displayName: { contains: q, mode: "insensitive" } },
              {
                licenseProfile: {
                  fullName: { contains: q, mode: "insensitive" },
                },
              },
            ],
          },
          take: 15,
          select: {
            id: true,
            email: true,
            displayName: true,
            licenseProfile: true,
          },
        })
      : [],
  ]);
  return NextResponse.json({ contacts, users }, { headers: workspaceHeaders });
}
export async function POST(request: Request) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const input = contactSchema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return NextResponse.json(
      { error: input.error.issues[0]?.message || "Проверьте поля" },
      { status: 400 },
    );
  try {
    return NextResponse.json(await saveContact(input.data), {
      status: 201,
      headers: workspaceHeaders,
    });
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002")
      return NextResponse.json(
        { error: "Карточка с таким email уже существует" },
        { status: 409 },
      );
    return workspaceError(error);
  }
}
