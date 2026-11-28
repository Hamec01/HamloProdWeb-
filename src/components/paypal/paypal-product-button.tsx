"use client";
import { useId, useRef, useState } from "react";
export function PayPalProductButton({
  product,
  locale,
  className,
  sandbox = false,
}: {
  product: "hpdg" | "tip";
  locale: "ru" | "en";
  className?: string;
  sandbox?: boolean;
}) {
  const ru = locale === "ru",
    dialog = useRef<HTMLDialogElement>(null),
    heading = useId(),
    field = useId();
  const [email, setEmail] = useState(""),
    [amount, setAmount] = useState("3"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function pay(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/paypal/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          product === "hpdg"
            ? { product, email }
            : {
                product,
                amountMinor: Math.round(Number(amount.replace(",", ".")) * 100),
              },
        ),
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
  return (
    <>
      <button
        type="button"
        className={
          className ??
          "min-h-11 border border-amber-700 px-4 py-3 text-stone-100"
        }
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        {sandbox
          ? ru
            ? "PayPal · Sandbox (тест)"
            : "PayPal · Sandbox (test)"
          : product === "hpdg"
            ? ru
              ? "Купить через PayPal — 9,99 €"
              : "Buy with PayPal — €9.99"
            : ru
              ? "На чай через PayPal"
              : "Tip with PayPal"}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={heading}
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) dialog.current?.close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md overflow-y-auto border border-stone-600 bg-[#11100e] p-6 text-stone-100 backdrop:bg-black/80"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id={heading} className="text-xl">
            {product === "hpdg"
              ? "HPDG · PayPal"
              : ru
                ? "Поддержать HamloProd"
                : "Support HamloProd"}
          </h2>
          <button
            type="button"
            disabled={busy}
            aria-label={ru ? "Закрыть" : "Close"}
            onClick={() => dialog.current?.close()}
            className="h-11 w-11 border border-stone-700"
          >
            ×
          </button>
        </div>
        {sandbox ? (
          <p className="mt-4 border border-amber-600 p-3 text-sm">
            {ru
              ? "Тест PayPal Sandbox: деньги, покупка и выдача файлов не настоящие."
              : "PayPal Sandbox test: no real charge or product delivery."}
          </p>
        ) : null}
        <form onSubmit={(e) => void pay(e)} className="mt-5 space-y-4">
          <label htmlFor={field} className="block space-y-2">
            <span>
              {product === "hpdg"
                ? ru
                  ? "Email для получения ключа"
                  : "Email for your license key"
                : ru
                  ? "Сумма в EUR"
                  : "Amount in EUR"}
            </span>
            {product === "hpdg" ? (
              <input
                id={field}
                required
                type="email"
                autoComplete="email"
                maxLength={320}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 w-full border border-stone-600 bg-stone-950 p-3 text-stone-100"
              />
            ) : (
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
            )}
          </label>
          <p className="text-sm leading-6 text-stone-300">
            {sandbox
              ? ru
                ? "После тестовой оплаты появится подтверждение Sandbox. Ключи и файлы не выдаются."
                : "The test ends with a Sandbox confirmation. No keys or files are issued."
              : product === "hpdg"
                ? ru
                  ? "После подтверждения оплаты ключ придёт на этот email. Для доступа в кабинете используйте такой же email."
                  : "After payment confirmation your key is sent to this email. Use the same email for your account."
                : ru
                  ? "Чаевые добровольные и не влияют на бесплатное скачивание HPDG 808."
                  : "Tips are optional and do not affect free HPDG 808 downloads."}
          </p>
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
        </form>
      </dialog>
    </>
  );
}
