"use client";
import { useId, useRef, useState } from "react";

/** Single tip entry: choose card (Stripe link, amount picked on Stripe) or PayPal (amount here). */
export function TipButton({
  locale,
  stripeHref,
  paypal,
  className,
}: {
  locale: "ru" | "en";
  stripeHref: string | null;
  /** "live" | "sandbox" when PayPal is usable for this viewer, otherwise null. */
  paypal: "live" | "sandbox" | null;
  className?: string;
}) {
  const ru = locale === "ru",
    dialog = useRef<HTMLDialogElement>(null),
    heading = useId(),
    field = useId();
  const [paypalStep, setPaypalStep] = useState(false),
    [amount, setAmount] = useState("3"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  if (!stripeHref && !paypal) return null;

  async function payPayPal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/paypal/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product: "tip",
          amountMinor: Math.round(Number(amount.replace(",", ".")) * 100),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.paymentUrl)
        throw Error(
          data.error ||
            (ru
              ? "PayPal недоступен. Повторите позже."
              : "PayPal is unavailable. Please retry later."),
        );
      window.location.assign(data.paymentUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PayPal unavailable");
      setBusy(false);
    }
  }

  const choice =
    "flex min-h-12 w-full items-center justify-between gap-3 border px-4 py-3 text-left";

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setError("");
          setBusy(false);
          setPaypalStep(false);
          dialog.current?.showModal();
        }}
      >
        {ru ? "Оставить на чай" : "Leave a tip"}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={heading}
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) dialog.current?.close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto border border-stone-600 bg-[#111214] p-6 text-stone-100 backdrop:bg-black/80"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id={heading} className="text-xl">
            {ru ? "Оставить на чай" : "Leave a tip"}
          </h2>
          <button
            type="button"
            disabled={busy}
            aria-label={ru ? "Закрыть" : "Close"}
            onClick={() => dialog.current?.close()}
            className="h-11 w-11 shrink-0 border border-stone-700"
          >
            ×
          </button>
        </div>
        {!paypalStep ? (
          <div className="mt-5 space-y-2">
            <p className="text-sm">{ru ? "Способ оплаты" : "Payment method"}</p>
            {stripeHref ? (
              <a
                href={stripeHref}
                target="_blank"
                rel="noreferrer"
                onClick={() => dialog.current?.close()}
                className={`${choice} border-red-700 bg-red-950/40 hover:bg-red-900/40`}
              >
                <span>{ru ? "Карта" : "Card"}</span>
                <span className="text-xs text-stone-300">Stripe ↗</span>
              </a>
            ) : null}
            {paypal ? (
              <button
                type="button"
                onClick={() => setPaypalStep(true)}
                className={`${choice} border-stone-600 hover:bg-stone-900`}
              >
                <span>
                  PayPal
                  {paypal === "sandbox" ? (ru ? " · Sandbox (тест)" : " · Sandbox (test)") : ""}
                </span>
              </button>
            ) : null}
            <p className="pt-2 text-xs leading-5 text-stone-400">
              {ru
                ? "Чаевые добровольные. Скачивание HPDG 808 всегда бесплатное."
                : "Tips are optional. HPDG 808 downloads are always free."}
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void payPayPal(e)} className="mt-5 space-y-4">
            <label htmlFor={field} className="block space-y-2">
              <span className="text-sm">{ru ? "Сумма в EUR (1–500)" : "Amount in EUR (1–500)"}</span>
              <input
                id={field}
                required
                type="number"
                min="1"
                max="500"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="min-h-11 w-full border border-stone-600 bg-stone-950 p-3 text-stone-100"
              />
            </label>
            {paypal === "sandbox" ? (
              <p className="border border-amber-600 p-3 text-sm">
                {ru
                  ? "Тест PayPal Sandbox: настоящих денег не списывается."
                  : "PayPal Sandbox test: no real charge."}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-red-200">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 w-full border border-amber-700 bg-amber-950/30 px-4 py-3 disabled:opacity-50"
            >
              {busy
                ? ru
                  ? "Открываем PayPal…"
                  : "Opening PayPal…"
                : ru
                  ? "Перейти в PayPal"
                  : "Continue to PayPal"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setPaypalStep(false)}
              className="min-h-11 text-xs text-stone-400 underline underline-offset-4"
            >
              {ru ? "← Назад" : "← Back"}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}
