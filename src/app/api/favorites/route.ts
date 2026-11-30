import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { requireBuyer } from "@/lib/auth/public-guard";
import { toBeatRecord, toPublicBeat } from "@/lib/data/beat-mappers";
import { resolvePublicObjectUrl } from "@/lib/storage/public-url";
import { beatToPlayerTrack } from "@/lib/beats/to-player-track";

export const runtime = "nodejs";

const mutateSchema = z.object({ trackId: z.string().uuid(), isFavorite: z.boolean() });

export async function GET() {
  const session = await getPublicSessionState();
  if (!session.isAuthenticated || !session.userId) {
    return NextResponse.json({
      favorites: [],
      likedBeatIds: [],
      likedBeats: [],
      isAuthenticated: false,
    });
  }

  const [trackRows, beatRows] = await Promise.all([
    prisma.favorite.findMany({
      where: { userId: session.userId },
      select: { trackId: true },
    }),
    prisma.beatReaction.findMany({
      where: {
        userId: session.userId,
        reaction: "like",
        beat: {
          publishedAt: { not: null },
          status: { in: ["available", "reserved"] },
        },
      },
      include: { beat: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const likedBeats = beatRows.map((row) =>
    beatToPlayerTrack(toPublicBeat(toBeatRecord(row.beat), resolvePublicObjectUrl)),
  );

  return NextResponse.json({
    favorites: trackRows.map((r) => r.trackId),
    likedBeatIds: beatRows.map((r) => r.beatId),
    likedBeats,
    isAuthenticated: true,
  });
}

export async function POST(request: Request) {
  const guard = await requireBuyer(request);
  if (!guard.ok) return guard.response;

  const parsed = mutateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const { trackId, isFavorite } = parsed.data;

  if (isFavorite) {
    const track = await prisma.track.findUnique({ where: { id: trackId }, select: { id: true } });
    if (!track) return NextResponse.json({ error: "Track not found." }, { status: 404 });
    await prisma.favorite.upsert({
      where: { userId_trackId: { userId: guard.context.userId, trackId } },
      create: { userId: guard.context.userId, trackId },
      update: {},
    });
  } else {
    await prisma.favorite.deleteMany({ where: { userId: guard.context.userId, trackId } });
  }

  return NextResponse.json({ ok: true });
}
