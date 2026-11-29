"use client";
import { useId, useRef, useState } from "react";

/** Single HPDG purchase entry: email first, then the payment provider.
 * Stripe uses the Payment Link with the email prefilled; PayPal uses our own checkout API. */
export function HpdgBuyButton({
  locale,
  label,
  stripeHref,
  paypal,
  className,
}: {
  locale: "ru" | "en";
  label: string;
  stripeHref: string;
  /** "live" | "sandbox" when PayPal is usable for this viewer, otherwise null. */
  paypal: "live" | "sandbox" | null;
  className?: string;
}) {
  const ru = locale === "ru",
    dialog = useRef<HTMLDialogElement>(null),
    form = useRef<HTMLFormElement>(null),
    heading = useId(),
    field = useId();
  const [email, setEmail] = useState(""),
    [busy, setBusy] = useState<"" | "stripe" | "paypal">(""),
    [error, setError] = useState("");

  function validEmail() {
    if (form.current?.reportValidity()) return email.trim();
    return null;
  }

  function payStripe() {
    const value = validEmail();
    if (!value || busy) return;
    setBusy("stripe");
    const url = new URL(stripeHref);
    url.searchParams.set("prefilled_email", value);
    if (ru) url.searchParams.set("locale", "ru");
    window.location.assign(url.toString());
  }

  async function payPayPal() {
    const value = validEmail();
    if (!value || busy) return;
    setBusy("paypal");
    setError("");
    try {
      const response = await fetch("/api/paypal/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product: "hpdg", email: value }),
      });
      const data = await response.json();
      if (!response.ok || !data.paymentUrl)
        throw Error(
          data.error ||
            (ru
              ? "PayPal недоступен. Повторите позже или оплатите картой."
              : "PayPal is unavailable. Please retry later or pay by card."),
        );
      window.location.assign(data.paymentUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "PayPal unavailable");
      setBusy("");
    }
  }

  const choice =
    "flex min-h-12 w-full items-center justify-between gap-3 border px-4 py-3 text-left disabled:opacity-50";

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setError("");
          setBusy("");
          dialog.current?.showModal();
        }}
      >
        {label}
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
            {ru ? "Купить HPDG · 9,99 €" : "Buy HPDG · €9.99"}
          </h2>
          <button
            type="button"
            disabled={Boolean(busy)}
            aria-label={ru ? "Закрыть" : "Close"}
            onClick={() => dialog.current?.close()}
            className="h-11 w-11 shrink-0 border border-stone-700"
          >
            ×
          </button>
        </div>
        <form
          ref={form}
          onSubmit={(e) => {
            e.preventDefault();
            payStripe();
          }}
          className="mt-5 space-y-4"
        >
          <label htmlFor={field} className="block space-y-2">
            <span className="text-sm">
              {ru ? "1. Email для ключа лицензии" : "1. Email for your license key"}
            </span>
            <input
              id={field}
              required
              type="email"
              autoComplete="email"
              maxLength={320}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="min-h-11 w-full border border-stone-600 bg-stone-950 p-3 text-stone-100"
            />
          </label>
          <div className="space-y-2">
            <p className="text-sm">
              {ru ? "2. Способ оплаты" : "2. Payment method"}
            </p>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className={`${choice} border-red-700 bg-red-950/40 hover:bg-red-900/40`}
            >
              <span>{ru ? "Банковская карта" : "Card"}</span>
              <span className="text-xs text-stone-300">
                {busy === "stripe" ? (ru ? "Открываем…" : "Opening…") : "Stripe"}
              </span>
            </button>
            {paypal ? (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void payPayPal()}
                className={`${choice} border-stone-600 hover:bg-stone-900`}
              >
                <span>
                  PayPal
                  {paypal === "sandbox" ? (ru ? " · Sandbox (тест)" : " · Sandbox (test)") : ""}
                </span>
                <span className="text-xs text-stone-300">
                  {busy === "paypal" ? (ru ? "Открываем…" : "Opening…") : ""}
                </span>
              </button>
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-red-200">
              {error}
            </p>
          ) : null}
          <p className="text-xs leading-5 text-stone-400">
            {ru
              ? "Ключ придёт на этот email. Если зарегистрируешься на сайте с тем же адресом и подтвердишь его, ключ и загрузки будут ещё и в личном кабинете."
              : "Your key is sent to this email. Sign up on the site with the same address and confirm it — your key and downloads will also appear in your account."}
          </p>
        </form>
      </dialog>
    </>
  );
}
