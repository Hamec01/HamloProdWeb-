import { prisma } from "@/lib/db/client";
import { normalizeBuyerEmail } from "@/lib/auth/email-verification";

type License = {
  source: string;
  stripePaymentId: string | null;
  revokedAt: Date | null;
  checkouts: { refundedAt: Date | null }[];
  paypalPayments?: { status: string; refundedAt: Date | null }[];
};

export function licenseAccessKind(license: License): "purchased" | "granted" | null {
  if (license.revokedAt) return null;
  if (license.paypalPayments?.some((payment) => payment.status === "completed" && !payment.refundedAt)) return "purchased";
  if (license.checkouts.some((checkout) => !checkout.refundedAt)) return "purchased";
  if (license.source === "manual") return "granted";
  if (["stripe", "stripe-csv"].includes(license.source) && license.stripePaymentId && license.checkouts.length === 0) return "purchased";
  return null;
}

export type HpdgAccountAccess =
  | { status: "verify_email" | "not_purchased" }
  | { status: "purchased" | "granted"; key: string };

/** Always read the account email from the DB; a profile contact email is not identity. */
export async function getHpdgAccountAccess(userId: string, db = prisma): Promise<HpdgAccountAccess> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } });
  if (!user.emailVerifiedAt) return { status: "verify_email" };
  const ids = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM hpdg_license_keys WHERE lower(btrim(email)) = ${normalizeBuyerEmail(user.email)} AND revoked_at IS NULL
  `;
  const licenses = await db.hpdgLicenseKey.findMany({
    where: { id: { in: ids.map(({ id }) => id) } },
    select: { key: true, source: true, stripePaymentId: true, revokedAt: true, checkouts: { select: { refundedAt: true } }, paypalPayments: { select: { status: true, refundedAt: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const eligible = licenses.map((license) => ({ license, kind: licenseAccessKind(license) }));
  const chosen = eligible.find(({ kind }) => kind === "purchased") ?? eligible.find(({ kind }) => kind === "granted");
  return chosen?.kind ? { status: chosen.kind, key: chosen.license.key } : { status: "not_purchased" };
}
