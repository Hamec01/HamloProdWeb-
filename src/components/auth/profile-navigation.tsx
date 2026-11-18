import Link from "next/link";
import type { Locale } from "@/lib/i18n";
export function ProfileNavigation({ tab, locale }: { tab: string; locale: Locale }) {
  const ru = locale === "ru";
  const items = [["overview", ru ? "Обзор" : "Overview"], ["purchases", ru ? "Мои биты" : "My beats"], ["vst", ru ? "Мои VST" : "My VST"], ["requests", ru ? "Заявки и оплата" : "Requests and payments"], ["points", ru ? "Поинты за биты" : "Beat points"], ["details", ru ? "Данные для лицензии" : "License details"]];
  return <nav aria-label={ru ? "Разделы кабинета" : "Account sections"} className="flex flex-wrap gap-3">
    {items.map(([value, label]) => <Link key={value} href={value === "overview" ? "/profile" : `/profile?tab=${value}`} aria-current={tab === value ? "page" : undefined} className={`border px-4 py-3 text-sm ${tab === value ? "border-amber-500 bg-amber-950/30 text-amber-200" : "border-stone-600 text-stone-300 hover:border-amber-600"}`}>{label}</Link>)}
  </nav>;
}
