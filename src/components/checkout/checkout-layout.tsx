import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import styles from "./checkout-layout.module.css";

export const checkoutPrimaryClass = `${styles.primary} flex min-h-13 w-full items-center justify-center gap-2 rounded-lg border border-[#f4c35d] bg-[#f4c35d] px-4 py-3 text-center text-base font-semibold leading-6 tracking-normal shadow-lg transition-colors hover:bg-[#ffda86] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300 disabled:cursor-wait disabled:opacity-60`;
export const checkoutSecondaryClass = "flex min-h-12 w-full items-center justify-center rounded-lg border border-stone-500 px-4 py-3 text-center text-base leading-6 text-stone-100 hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300";

export function CheckoutSteps({ current, locale }: { current: 1 | 2 | 3; locale: Locale }) {
  const labels = locale === "ru" ? ["Данные", "Договор", "Оплата"] : ["Details", "Agreement", "Payment"];
  return <nav aria-label={locale === "ru" ? "Шаги покупки" : "Purchase steps"} className="mx-auto w-full max-w-2xl">
    <ol className="grid grid-cols-3 gap-2 text-sm">{labels.map((label, index) => <li key={label} aria-current={index + 1 === current ? "step" : undefined} className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-3 ${index + 1 === current ? "border-amber-500 bg-amber-950/40 text-amber-100" : "border-stone-700 text-stone-300"}`}><span aria-hidden="true">{index + 1 < current ? "✓" : index + 1}</span>{label}</li>)}</ol>
  </nav>;
}

export function CheckoutActions({ children }: { children: ReactNode }) {
  return <>
    <div aria-hidden="true" className="h-28 sm:hidden" />
    <div data-checkout-actions className="fixed inset-x-0 bottom-0 z-40 border-t border-stone-600 bg-[#11100f] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl sm:static sm:rounded-xl sm:border sm:p-4">
      <div className="mx-auto w-full max-w-2xl space-y-2">{children}</div>
    </div>
  </>;
}
