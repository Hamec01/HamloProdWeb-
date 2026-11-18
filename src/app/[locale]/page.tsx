import { LanguageGateway } from "@/components/landing/language-gateway";
import { SplitSectorLogo } from "@/components/landing/split-sector-logo";
import { normalizeLocale } from "@/lib/market";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SECTION_COOKIE, parseSection, sectionHome } from "@/lib/navigation/sections";

export default async function LocaleLandingPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ sections?: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  const [store, query] = await Promise.all([cookies(), searchParams]);
  const section = parseSection(store.get(SECTION_COOKIE)?.value);
  if (section && query.sections !== "1") redirect(sectionHome(section, locale));

  return (
    <>
      <LanguageGateway locale={locale} />

      <section className="space-y-8 pt-6 text-center sm:pt-10">
        <div className="space-y-3">
          <p className="text-xs uppercase tracking-[0.36em] text-[var(--color-paper-400)]">HamloProd</p>
          <h1 className="font-sans text-5xl uppercase tracking-[0.06em] text-[var(--color-paper-100)] sm:text-7xl">
            {locale === "ru" ? "Выберите раздел" : "Choose Your Sector"}
          </h1>
          <p className="mx-auto max-w-2xl text-sm leading-7 text-[var(--color-paper-200)]">
            {locale === "ru"
              ? "Биты для твоих релизов, VST для создания музыки и музыка HaM Hamilio."
              : "Beats for your releases, VST plugins for production and music by HaM Hamilio."}
          </p>
        </div>

        <SplitSectorLogo locale={locale} />
      </section>
    </>
  );
}
