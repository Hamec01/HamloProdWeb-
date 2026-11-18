"use client";
import { useRef, useState } from "react";
import { contractReviewDocument } from "@/lib/checkout/contract-document";
import type { Locale } from "@/lib/i18n";

export function ContractReview({ html, locale }: { html: string; locale: Locale }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [language, setLanguage] = useState<Locale>(locale);
  function showLanguage(next: Locale) {
    setLanguage(next);
    const doc = frame.current?.contentDocument;
    const target = next === "ru" ? doc?.querySelector<HTMLElement>('article[lang="ru"]') : null;
    doc?.defaultView?.scrollTo({ top: target ? target.offsetTop : 0, behavior: "instant" });
  }
  return <section className="space-y-3" aria-label={locale === "ru" ? "Текст договора" : "Agreement text"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl text-stone-100">{locale === "ru" ? "Текст договора" : "Agreement text"}</h2>
      <div className="flex gap-2" role="group" aria-label={locale === "ru" ? "Язык просмотра договора" : "Agreement language"}>
        {(["ru", "en"] as const).map((value) => <button key={value} type="button" aria-pressed={language === value} onClick={() => showLanguage(value)} className={`min-h-11 rounded-lg border px-3 py-2 text-sm ${language === value ? "border-amber-500 bg-amber-950/40 text-amber-100" : "border-stone-500 text-stone-200"}`}>{value === "ru" ? "Русский" : "English"}</button>)}
      </div>
    </div>
    <p className="text-sm leading-6 text-stone-300">{locale === "ru" ? "Листайте договор внутри белого окна. После оплаты этот же документ придёт на почту в PDF." : "Scroll inside the white panel to read the agreement. After payment, the same document is emailed as a PDF."}</p>
    <iframe ref={frame} title={locale === "ru" ? "Договор эксклюзивной лицензии" : "Exclusive license agreement"} sandbox="allow-same-origin" referrerPolicy="no-referrer" srcDoc={contractReviewDocument(html)} onLoad={() => showLanguage(language)} className="h-[min(65dvh,640px)] min-h-80 w-full rounded-xl border border-stone-500 bg-white" />
  </section>;
}
