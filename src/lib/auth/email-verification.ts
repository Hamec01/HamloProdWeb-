import { createHash, createHmac, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { getSessionSecret } from "./config";
import { getMailConfig, sendEmail, type KeyEmail } from "@/lib/hpdg/key-email";

export const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
export const normalizeBuyerEmail = (email: string) => email.trim().toLowerCase();
export const verificationTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export const validVerificationToken = (token: unknown): token is string => typeof token === "string" && /^[a-f0-9]{64}$/.test(token);

export function buildVerificationEmail(token: string, locale: "ru" | "en"): KeyEmail {
  if (!validVerificationToken(token)) throw new Error("Invalid verification token");
  // A fragment keeps the secret out of HTTP request URLs, server logs and Referer.
  const url = `https://hamloprod.org/auth/verify-email?lang=${locale}#token=${token}`;
  const ru = locale === "ru";
  const subject = ru ? "Подтверди email для аккаунта HamloProd" : "Confirm your HamloProd account email";
  const message = ru
    ? "Подтверди почту, чтобы видеть купленный HPDG, свой ключ и скачивать обновления в кабинете. Ссылка действует 24 часа. Если ты не запрашивал письмо, проигнорируй его."
    : "Confirm your email to see your purchased HPDG, license key and downloads in your account. This link expires in 24 hours. If you did not request this email, ignore it.";
  return {
    subject,
    text: `${message}\n\n${url}\n\nHamloProd`,
    html: `<p>${message}</p><p><a href="${url}">${ru ? "Подтвердить почту" : "Confirm email"}</a></p><p>HamloProd</p>`,
  };
}

type Dependencies = {
  db?: typeof prisma;
  send?: (email: string, mail: KeyEmail, idempotencyKey: string) => Promise<void>;
};

export async function requestEmailVerification(
  input: { userId: string; ip: string; locale: "ru" | "en" },
  deps: Dependencies = {},
): Promise<{ status: "sent" | "already_verified" | "rate_limited"; retryAfterSeconds?: number }> {
  const db = deps.db ?? prisma;
  const ipHash = createHmac("sha256", getSessionSecret()).update(`verify-email:${input.ip}`).digest("hex");
  const token = randomBytes(32).toString("hex");
  const reserved = await db.$transaction(async (tx) => {
    // Serialize send reservations across both shared IPs and concurrent account requests.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ipHash}, 0))::text`;
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${input.userId}::uuid FOR UPDATE`;
    const user = await tx.user.findUniqueOrThrow({ where: { id: input.userId }, select: { email: true, emailVerifiedAt: true } });
    if (user.emailVerifiedAt) return { status: "already_verified" } as const;
    const now = new Date();
    const since = new Date(now.getTime() - HOUR_MS);
    const [recent, userCount, ipCount] = await Promise.all([
      tx.emailVerificationToken.findFirst({ where: { userId: input.userId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
      tx.emailVerificationToken.count({ where: { userId: input.userId, createdAt: { gt: since } } }),
      tx.emailVerificationToken.count({ where: { ipHash, createdAt: { gt: since } } }),
    ]);
    if (userCount >= 5 || ipCount >= 20) return { status: "rate_limited", retryAfterSeconds: 3600 } as const;
    const cooldown = recent ? Math.ceil((recent.createdAt.getTime() + 60000 - now.getTime()) / 1000) : 0;
    if (cooldown > 0) return { status: "rate_limited", retryAfterSeconds: cooldown } as const;
    await tx.emailVerificationToken.create({ data: {
      userId: input.userId, email: normalizeBuyerEmail(user.email), tokenHash: verificationTokenHash(token), ipHash,
      expiresAt: new Date(now.getTime() + VERIFICATION_TTL_MS),
    } });
    return { status: "reserved", email: user.email } as const;
  });
  if (reserved.status !== "reserved") return reserved;
  const mail = buildVerificationEmail(token, input.locale);
  const idempotencyKey = `verify-email-${verificationTokenHash(token)}`;
  if (deps.send) await deps.send(reserved.email, mail, idempotencyKey);
  else await sendEmail(reserved.email, mail, getMailConfig(), { idempotencyKey });
  return { status: "sent" };
}

export async function confirmEmailVerification(userId: string, token: unknown, db = prisma): Promise<boolean> {
  if (!validVerificationToken(token)) return false;
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
    const user = await tx.user.findUnique({ where: { id: userId }, select: { email: true } });
    if (!user) return false;
    const now = new Date();
    const consumed = await tx.emailVerificationToken.updateMany({
      where: { userId, tokenHash: verificationTokenHash(token), email: normalizeBuyerEmail(user.email), usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (consumed.count !== 1) return false;
    await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: now } });
    await tx.emailVerificationToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
    return true;
  });
}
