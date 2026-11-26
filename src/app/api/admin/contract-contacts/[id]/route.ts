import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { userAdminGuard } from "@/lib/users/http";
import { contactSchema } from "@/lib/contracts/workspace-schema";
import { saveContact } from "@/lib/contracts/workspace/contacts";
import {
  workspaceHeaders,
  workspaceError,
} from "@/lib/contracts/workspace/http";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const input = contactSchema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !input.success)
    return NextResponse.json({ error: "Проверьте данные" }, { status: 400 });
  try {
    return NextResponse.json(await saveContact(input.data, id), {
      headers: workspaceHeaders,
    });
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002")
      return NextResponse.json(
        { error: "Email уже есть в другой карточке" },
        { status: 409 },
      );
    return workspaceError(error);
  }
}
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Неверный ID" }, { status: 400 });
  const result = await prisma.buyerContact.updateMany({
    where: { id },
    data: { archivedAt: new Date() },
  });
  return NextResponse.json(
    { archived: result.count === 1 },
    { headers: workspaceHeaders },
  );
}
