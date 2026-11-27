"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
export function RuPaymentButton({
  orderId,
  locale,
  reportedAt,
  openedAt,
}: {
  orderId: string;
  locale: "ru" | "en";
  reportedAt?: string | null;
  openedAt?: string | null;
}) {
  const router = useRouter();
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [reported, setReported] = useState(false),
    [holdWarning, setHoldWarning] = useState(false);
  const ru = locale === "ru",
    hasReport = Boolean(reportedAt || reported);
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setBusy(false);
        router.refresh();
      }
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, [router]);
  async function open() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/orders/${orderId}/ru-payment`, {
        method: "POST",
      });
      const d = await r.json();
      if (!r.ok || !d.url) throw Error(d.error || "Не удалось открыть оплату");
      setOpened(true);
      setBusy(false);
      window.location.assign(d.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось открыть оплату");
      setBusy(false);
    }
  }
  async function report() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/orders/${orderId}/ru-payment/report`, {
        method: "POST",
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Не удалось сообщить об оплате");
      setReported(true);
      setHoldWarning(!d.holdExtended && !d.alreadyPaid);
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Не удалось сообщить об оплате",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      {hasReport ? (
        <p
          data-ru-payment-reported
          role="status"
          className="rounded-lg border border-amber-600 bg-amber-950/30 p-4 text-sm leading-6 text-amber-100"
        >
          {ru
            ? "Вы сообщили об оплате. Продавец проверит перевод и выдаст файл с PDF. Повторно платить не нужно."
            : "Payment reported. The producer will check the transfer and release your file and PDF. Do not pay again."}
        </p>
      ) : (
        <>
          <button
            data-ru-payment-open
            type="button"
            disabled={busy}
            onClick={() => void open()}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-lg border border-amber-600 bg-amber-950/40 px-5 py-3 text-base text-amber-100 disabled:opacity-50"
          >
            {busy
              ? ru
                ? "Обработка…"
                : "Processing…"
              : ru
                ? "Открыть оплату РФ / ЮMoney"
                : "Open Russia / RUB payment"}
          </button>
          <p className="text-sm leading-6 text-stone-300">
            {ru
              ? "При открытии оплаты бит будет забронирован за вами на 30 минут. Уже оформленная бронь на 7 дней сохранится. Открытие ссылки ещё не подтверждает покупку."
              : "Opening payment reserves the beat for 30 minutes and preserves an existing 7-day hold. Opening the link does not complete the purchase."}
          </p>
          <p className="text-xs leading-5 text-stone-400">
            {ru
              ? "После перевода вернитесь сюда и нажмите «Я оплатил»: бронь продлится до 24 часов для проверки продавцом. Если 30 минут истекли до оплаты, заново откройте оплату через сайт; не платите по старой вкладке."
              : "After paying, return here and choose ‘I paid’ to extend the hold for up to 24 hours for verification. If your 30 minutes expire before paying, reopen payment through this site; do not pay from an old tab."}
          </p>
          <p className="break-all text-xs text-stone-400">
            {ru
              ? "Номер заказа для комментария к переводу:"
              : "Order reference for your payment comment:"}{" "}
            {orderId}
          </p>
          {openedAt || opened ? (
            <button
              data-ru-payment-report
              type="button"
              disabled={busy}
              onClick={() => void report()}
              className="inline-flex min-h-12 items-center rounded-lg border border-amber-700 px-5 py-3 text-base disabled:opacity-50"
            >
              {ru
                ? "Я оплатил — отправить на проверку"
                : "I paid — request verification"}
            </button>
          ) : null}
        </>
      )}
      {holdWarning ? (
        <p role="alert" className="text-sm text-amber-200">
          {ru
            ? "Сообщение об оплате сохранено, но продлить бронь не удалось. Напишите продавцу: ему нужно проверить доступность бита и перевод."
            : "Your payment report is saved, but the hold could not be extended. Message the producer to check availability and your transfer."}
        </p>
      ) : null}
      <Link
        href={`/orders/${orderId}#order-message`}
        className="inline-block border border-stone-600 px-4 py-3 text-sm"
      >
        {ru ? "Переписка с продавцом" : "Message the producer"}
      </Link>
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}
