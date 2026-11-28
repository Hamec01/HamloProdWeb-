"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
export function PayPalReturn({
  paymentId,
  locale,
  cancelled,
}: {
  paymentId: string;
  locale: "ru" | "en";
  cancelled: boolean;
}) {
  const ru = locale === "ru";
  const [result, setResult] = useState<{
    sandbox?: boolean;
    status: string;
    product?: string;
    orderId?: string | null;
  }>({ status: cancelled ? "cancelled" : "checking" });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const check = useCallback(
    async (signal?: AbortSignal) => {
      setBusy(true);
      setError("");
      try {
        const response = await fetch("/api/paypal/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId }),
          signal,
        });
        const data = await response.json();
        if (!response.ok) throw Error(data.error || "Payment check failed");
        if (!signal?.aborted) setResult(data);
      } catch (e) {
        if (!signal?.aborted)
          setError(e instanceof Error ? e.message : "Payment check failed");
      } finally {
        if (!signal?.aborted) setBusy(false);
      }
    },
    [paymentId],
  );
  useEffect(() => {
    if (cancelled) return;
    const controller = new AbortController();
    void check(controller.signal);
    return () => controller.abort();
  }, [check, cancelled]);
  const paid = result.status === "completed";
  const sandbox = result.sandbox === true;
  return (
    <div className="space-y-5">
      <h1 className="text-3xl">
        {paid && sandbox
          ? ru
            ? "Тест PayPal успешен"
            : "PayPal test successful"
          : paid
            ? ru
              ? "Оплата подтверждена"
              : "Payment confirmed"
            : cancelled
              ? ru
                ? "Вы вернулись из PayPal"
                : "You returned from PayPal"
              : ru
                ? "Проверка оплаты PayPal"
                : "Checking PayPal payment"}
      </h1>
      <p role="status" className="text-base leading-7 text-stone-200">
        {paid && sandbox
          ? ru
            ? "Тестовая оплата Sandbox подтверждена. Настоящие деньги не списаны. Продажа бита, PDF, ключи и поинты не выдавались."
            : "Sandbox test payment confirmed. No real money was charged. No beat sale, PDF, license key or points were issued."
          : paid
            ? result.product === "beat"
              ? ru
                ? "Бит куплен. Файл, PDF лицензии и поинты доступны в вашем кабинете."
                : "Your beat file, PDF license and points are available in your account."
              : result.product === "hpdg"
                ? ru
                  ? "Ключ HPDG отправлен на email, указанный перед оплатой. В кабинете с тем же подтверждённым email также доступно скачивание."
                  : "Your HPDG key has been sent to the email entered before payment. Downloads are also available in the account with that verified email."
                : ru
                  ? "Спасибо за поддержку!"
                  : "Thank you for your support!"
            : result.status === "expired"
              ? ru
                ? "Время оплаты истекло. Начните оформление заново; автоматическая выдача не выполнена."
                : "Checkout expired. Please start again; nothing has been delivered."
              : result.status === "conflict"
                ? ru
                  ? "Платёж требует проверки продавцом. Напишите нам по заказу."
                  : "Your payment needs the producer’s review. Please message us about your order."
                : ru
                  ? "Файлы выдаются после подтверждения оплаты PayPal. Если проверка ещё идёт, нажмите «Проверить снова»."
                  : "Files are released after PayPal confirms payment. If confirmation is pending, choose Check again."}
      </p>
      {error ? (
        <p role="alert" className="text-red-200">
          {error}
        </p>
      ) : null}
      {!paid ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void check()}
          className="min-h-11 border border-amber-700 px-5 py-3 disabled:opacity-50"
        >
          {busy
            ? ru
              ? "Проверяем…"
              : "Checking…"
            : ru
              ? "Проверить снова"
              : "Check again"}
        </button>
      ) : null}
      <div className="flex flex-wrap gap-4 underline">
        {result.orderId ? (
          <Link href={`/orders/${result.orderId}`}>
            {ru ? "Открыть заказ" : "Open order"}
          </Link>
        ) : null}
        <Link href="/profile">{ru ? "Мой кабинет" : "My account"}</Link>
        <Link href="/beats">{ru ? "К битам" : "Back to beats"}</Link>
        <Link href={`/${locale}/vst/hpdg`}>HPDG</Link>
      </div>
    </div>
  );
}
