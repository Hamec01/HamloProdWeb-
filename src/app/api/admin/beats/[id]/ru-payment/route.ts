import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { userAdminGuard, privateHeaders, userError } from "@/lib/users/http";
import { ruPaymentLinkSchema } from "@/lib/payments/ru-link/schema";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, { params }: Context) {
  const guard = await userAdminGuard(request);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return NextResponse.json({ error: "Некорректный бит" }, { status: 400 });
  try {
    const beat = await prisma.beat.findUnique({
      where: { id },
      select: { ruPaymentLink: { select: { url: true } } },
    });
    if (!beat)
      return NextResponse.json({ error: "Бит не найден" }, { status: 404 });
    return NextResponse.json(
      { url: beat.ruPaymentLink?.url || "" },
      { headers: privateHeaders },
    );
  } catch (e) {
    return userError(e);
  }
}
export async function PUT(request: Request, { params }: Context) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const { id } = await params;
  const input = ruPaymentLinkSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!z.uuid().safeParse(id).success || !input.success)
    return NextResponse.json(
      {
        error: input.success
          ? "Некорректный бит"
          : input.error.issues[0]?.message,
      },
      { status: 400 },
    );
  try {
    const beat = await prisma.beat.findUnique({
      where: { id },
      select: { slug: true },
    });
    if (!beat)
      return NextResponse.json({ error: "Бит не найден" }, { status: 404 });
    if (input.data.url)
      await prisma.beatRuPaymentLink.upsert({
        where: { beatId: id },
        create: { beatId: id, url: input.data.url },
        update: { url: input.data.url },
      });
    else await prisma.beatRuPaymentLink.deleteMany({ where: { beatId: id } });
    revalidatePath("/admin/beats");
    revalidatePath("/admin/licenses");
    revalidatePath(`/beats/${beat.slug}`);
    return NextResponse.json({ saved: true }, { headers: privateHeaders });
  } catch (e) {
    return userError(e);
  }
}
