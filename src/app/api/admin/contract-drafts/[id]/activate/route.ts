import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userAdminGuard } from "@/lib/users/http";
import { activateDraft } from "@/lib/contracts/workspace/service";
import {
  workspaceError,
  workspaceHeaders,
} from "@/lib/contracts/workspace/http";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const input = z
    .object({
      version: z.number().int().positive(),
      confirmSale: z.literal(true),
    })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(id).success || !input.success)
    return NextResponse.json(
      { error: "Подтвердите активацию сохранённого договора" },
      { status: 400 },
    );
  try {
    const result = await activateDraft(id, input.data.version, guard.adminId);
    for (const path of [
      "/beats",
      "/profile",
      "/admin/contracts",
      "/admin/licenses",
      "/admin/beats",
    ])
      revalidatePath(path);
    return NextResponse.json(result, { headers: workspaceHeaders });
  } catch (error) {
    return workspaceError(error);
  }
}
