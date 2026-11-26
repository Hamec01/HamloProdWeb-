import { getPublicSessionState } from "@/lib/auth/public-session";
import { getLocale } from "@/lib/i18n-server";
import { ConfirmEmailForm } from "@/components/auth/confirm-email-form";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const [session, preferred, query] = await Promise.all([getPublicSessionState(), getLocale(), searchParams]);
  const locale = query.lang === "ru" || query.lang === "en" ? query.lang : preferred;
  return <ConfirmEmailForm authenticated={session.isAuthenticated} email={session.email} locale={locale} />;
}
