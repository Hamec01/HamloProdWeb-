"use client";

import { usePathname, useRouter } from "next/navigation";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n";

export function LanguageSwitcher({ locale, mobile = false, onChange }: { locale: Locale; mobile?: boolean; onChange?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();

  const setLocale = (nextLocale: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${nextLocale}; path=/; max-age=31536000; samesite=lax`;
    try {
      window.localStorage.setItem("hp_locale", nextLocale);
      window.localStorage.setItem("hp_locale_confirmed", "1");
    } catch {}

    onChange?.();
    const suffix = window.location.search + window.location.hash;
    if (pathname && /^\/(en|ru)(?=\/|$)/.test(pathname)) {
      router.push(pathname.replace(/^\/(en|ru)(?=\/|$)/, `/${nextLocale}`) + suffix);
      return;
    }

    if (pathname === "/") {
      router.push(`/${nextLocale}${suffix}`);
      return;
    }

    router.refresh();
  };

  return (
    <div role="group" aria-label={locale === "ru" ? "Язык сайта" : "Site language"} className={`inline-flex items-center gap-1 border border-[var(--color-line)] p-1 uppercase text-[var(--color-paper-200)] ${mobile ? "w-full rounded-xl text-base" : "text-[10px] tracking-[0.22em]"}`}>
      <button
        type="button"
        aria-pressed={locale === "ru"}
        onClick={() => setLocale("ru")}
        className={`${mobile ? "min-h-12 flex-1 rounded-lg px-4 py-3" : "px-2 py-1"} transition-colors ${locale === "ru" ? "bg-[rgba(255,255,255,0.14)] text-[var(--color-paper-100)]" : "hover:bg-[rgba(255,255,255,0.06)]"}`}
      >
        RU
      </button>
      <button
        type="button"
        aria-pressed={locale === "en"}
        onClick={() => setLocale("en")}
        className={`${mobile ? "min-h-12 flex-1 rounded-lg px-4 py-3" : "px-2 py-1"} transition-colors ${locale === "en" ? "bg-[rgba(255,255,255,0.14)] text-[var(--color-paper-100)]" : "hover:bg-[rgba(255,255,255,0.06)]"}`}
      >
        EN
      </button>
    </div>
  );
}
