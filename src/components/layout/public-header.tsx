import { cookies } from "next/headers";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { getLocale } from "@/lib/i18n-server";
import type { Locale } from "@/lib/i18n";
import { SECTION_COOKIE, parseSection } from "@/lib/navigation/sections";
import { SectionNavigation } from "./section-navigation";

export async function PublicHeader({ locale: requestedLocale }: { locale?: Locale } = {}) {
  const [session, locale, store] = await Promise.all([getPublicSessionState(), requestedLocale ? Promise.resolve(requestedLocale) : getLocale(), cookies()]);
  return <SectionNavigation key={session.email ?? "guest"} locale={locale} initialSection={parseSection(store.get(SECTION_COOKIE)?.value)} email={session.isAuthenticated ? session.email : null} />;
}
