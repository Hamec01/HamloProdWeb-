import { NextResponse } from "next/server";
import { z } from "zod";
import { userAdminGuard } from "@/lib/users/http";
import { contractDraftSchema } from "@/lib/contracts/workspace-schema";
import { saveDraft } from "@/lib/contracts/workspace/service";
import {
  workspaceError,
  workspaceHeaders,
} from "@/lib/contracts/workspace/http";
export const runtime = "nodejs";
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const body = z
    .object({
      version: z.number().int().positive(),
      payload: contractDraftSchema,
    })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !body.success)
    return NextResponse.json(
      { error: "Некорректные поля или версия черновика" },
      { status: 400 },
    );
  try {
    const draft = await saveDraft(
      guard.adminId,
      body.data.payload,
      id,
      body.data.version,
    );
    return NextResponse.json(
      { id, version: draft.version },
      { headers: workspaceHeaders },
    );
  } catch (error) {
    return workspaceError(error);
  }
}
