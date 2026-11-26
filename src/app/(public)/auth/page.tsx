import { PublicAuthForm } from "@/components/auth/public-auth-form";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { getLocale } from "@/lib/i18n-server";
import { cookies } from "next/headers";
import { SECTION_COOKIE, parseSection } from "@/lib/navigation/sections";

export default async function PublicAuthPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const [session, preferred, store, query] = await Promise.all([getPublicSessionState(), getLocale(), cookies(), searchParams]);

  const locale = query.lang === "ru" || query.lang === "en" ? query.lang : preferred;
  return <PublicAuthForm isAuthenticated={session.isAuthenticated} email={session.email} locale={locale} rememberedSection={parseSection(store.get(SECTION_COOKIE)?.value)} />;
}
