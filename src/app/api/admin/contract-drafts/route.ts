import { NextResponse } from "next/server";
import { userAdminGuard } from "@/lib/users/http";
import { contractDraftSchema } from "@/lib/contracts/workspace-schema";
import { saveDraft } from "@/lib/contracts/workspace/service";
import {
  workspaceError,
  workspaceHeaders,
} from "@/lib/contracts/workspace/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const body = contractDraftSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success)
    return NextResponse.json(
      { error: body.error.issues[0]?.message || "Проверьте поля" },
      { status: 400 },
    );
  try {
    const draft = await saveDraft(guard.adminId, body.data);
    return NextResponse.json(
      { id: draft.id, version: draft.version },
      { status: 201, headers: workspaceHeaders },
    );
  } catch (error) {
    return workspaceError(error);
  }
}
