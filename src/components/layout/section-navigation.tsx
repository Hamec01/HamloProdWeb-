"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { LanguageSwitcher } from "./language-switcher";
import { PublicAuthStatus } from "@/components/auth/public-auth-status";
import { SECTION_COOKIE, authHref, currentAuthHref, parseSection, sectionForLocation, sectionHome, type SiteSection } from "@/lib/navigation/sections";
import type { Locale } from "@/lib/i18n";

const sectionEvent = "hp-section-change";
function subscribe(listener: () => void) {
  window.addEventListener(sectionEvent, listener);
  window.addEventListener("pageshow", listener);
  return () => { window.removeEventListener(sectionEvent, listener); window.removeEventListener("pageshow", listener); };
}
function rememberedSection() {
  return parseSection(document.cookie.split("; ").find((value) => value.startsWith(`${SECTION_COOKIE}=`))?.split("=")[1]);
}
export function SectionNavigation({ locale, initialSection, email }: { locale: Locale; initialSection: SiteSection | null; email: string | null }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const remembered = useSyncExternalStore(subscribe, rememberedSection, () => initialSection);
  const search = params.toString();
  const explicit = sectionForLocation(pathname, search);
  const chooser = /^\/(ru|en)?$/.test(pathname) && params.get("sections") === "1";
  const section = chooser ? null : explicit ?? remembered;
  const ru = locale === "ru";
  const labels = { beats: ru ? "Биты" : "Beats", vst: "VST", music: ru ? "Музыка" : "Music" };
  const allSections = `/${locale}?sections=1`;
  useEffect(() => {
    if (!explicit || rememberedSection() === explicit) return;
    document.cookie = `${SECTION_COOKIE}=${explicit}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new Event(sectionEvent));
  }, [explicit]);
  return <header className="sticky top-0 z-50 border-b border-[var(--color-line)] bg-[rgba(0,0,0,0.985)] backdrop-blur">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:px-6">
      <Link data-section-logo href={section ? sectionHome(section, locale) : allSections} aria-label={`HamloProd — ${section ? labels[section] : ru ? "Все разделы" : "All sections"}`} className="flex shrink-0 flex-col gap-1">
        <Image src="/logo.png" alt="HamloProd" width={160} height={48} priority className="h-7 w-auto max-w-20 object-contain sm:h-9 sm:max-w-32" />
        <span className="text-[9px] uppercase tracking-[0.2em] text-amber-200/80">{section ? labels[section] : ru ? "Все разделы" : "All sections"}</span>
      </Link>
      <nav aria-label={ru ? "Разделы сайта" : "Site sections"} className="order-3 grid w-full min-w-0 grid-cols-4 gap-1 text-center text-[10px] uppercase tracking-[0.1em] sm:order-none sm:ml-auto sm:flex sm:w-auto sm:gap-2 sm:text-xs">
        {(["beats", "vst", "music"] as const).map((key) => <Link key={key} data-section={key} href={sectionHome(key, locale)} aria-current={section === key ? "true" : undefined} className={`rounded border px-2 py-2.5 transition-colors ${section === key ? "border-amber-700 bg-amber-950/30 text-amber-200" : "border-transparent text-stone-300 hover:border-stone-600 hover:text-white"}`}>{labels[key]}</Link>)}
        <Link href={allSections} className="rounded border border-transparent px-1 py-2.5 text-stone-400 hover:text-white"><span className="sm:hidden">{ru ? "Разделы" : "Sections"}</span><span className="hidden sm:inline">{ru ? "Все разделы" : "All sections"}</span></Link>
      </nav>
      <div className="ml-auto flex items-center gap-2 sm:ml-3 sm:gap-4">
        <LanguageSwitcher locale={locale} />
        {email ? <PublicAuthStatus email={email} locale={locale} section={section} /> : <Link data-auth-link href={authHref(`${pathname}${search ? `?${search}` : ""}`, sectionHome(section ?? "beats", locale))} onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); router.push(currentAuthHref()); } }} className="border border-stone-600 px-3 py-2.5 text-[10px] uppercase tracking-wider text-stone-100 hover:border-amber-600 sm:text-xs">{ru ? "Войти" : "Sign in"}</Link>}
      </div>
    </div>
  </header>;
}
