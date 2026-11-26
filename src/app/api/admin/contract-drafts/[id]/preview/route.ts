import { NextResponse } from "next/server";
import { z } from "zod";
import { userAdminGuard } from "@/lib/users/http";
import { renderDraft } from "@/lib/contracts/workspace/service";
import { renderPdfFromHtml } from "@/lib/contracts/pdf-storage";
import {
  workspaceError,
  workspaceHeaders,
} from "@/lib/contracts/workspace/http";
export const runtime = "nodejs";
export const maxDuration = 120;
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await userAdminGuard(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Некорректный ID" }, { status: 400 });
  try {
    const html = await renderDraft(id);
    if (new URL(request.url).searchParams.get("format") === "pdf")
      return new Response(Buffer.from(await renderPdfFromHtml(html)), {
        headers: {
          ...workspaceHeaders,
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="HamloProd-${id}-DRAFT.pdf"`,
          "X-Content-Type-Options": "nosniff",
        },
      });
    return NextResponse.json({ html }, { headers: workspaceHeaders });
  } catch (error) {
    return workspaceError(error);
  }
}
