"use client";

import { currentAuthHref } from "@/lib/navigation/sections";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StripeUnavailableReason } from "@/lib/checkout/stripe-availability";

export function BeatInquiryActions({
  beatId,
  beatSlug,
  isAuthenticated,
  locale,
  compact = false,
  stripeAvailable = false,
  paypalAvailable = false,
  paypalUnavailableReason,
  stripeUnavailableReason,
  priceUsd,
  priceRub,
}: {
  beatId: string;
  beatSlug: string;
  isAuthenticated: boolean;
  locale: "ru" | "en";
  compact?: boolean;
  stripeAvailable?: boolean;
  paypalAvailable?: boolean;
  paypalUnavailableReason?: StripeUnavailableReason | null;
  stripeUnavailableReason?: StripeUnavailableReason | null;
  priceUsd?: number;
  priceRub?: number;
}) {
  const router = useRouter();
  const chooser = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const manualAmount = priceRub;
  const manualPrice =
    manualAmount === undefined
      ? ""
      : new Intl.NumberFormat(locale === "ru" ? "ru-RU" : "en-US", {
          style: "currency",
          currency: "RUB",
          maximumFractionDigits: 0,
        }).format(manualAmount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [choosingProvider, setChoosingProvider] = useState(false);
  const ru = locale === "ru";
  const onlineAvailable = stripeAvailable || paypalAvailable;
  const usdPrice = priceUsd !== undefined && priceUsd > 0 ? `$${priceUsd}` : "";
  async function open(reserve: boolean) {
    chooser.current?.close();
    if (!isAuthenticated) {
      router.push(currentAuthHref());
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/beats/${beatId}/inquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reserve }),
      });
      const result = (await response.json()) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !result.url) {
        setError(result.error || "Не удалось создать заявку.");
        return;
      }
      router.push(result.url);
      router.refresh();
    } catch {
      setError(
        locale === "ru"
          ? "Не удалось связаться с сервером."
          : "Could not reach the server.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={compact ? "space-y-2" : "mt-5 space-y-3"}>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (!chooser.current?.open) chooser.current?.showModal();
          }}
          aria-haspopup="dialog"
          className="min-h-11 rounded-lg border border-amber-700 bg-amber-950/30 px-3 py-2 text-sm text-amber-100 disabled:opacity-50"
        >
          {locale === "ru" ? "Купить бит" : "Buy beat"}
        </button>
        {!compact ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void open(false)}
            className="min-h-11 border border-stone-600 px-4 py-2 text-sm text-stone-200 disabled:opacity-50"
          >
            {busy
              ? locale === "ru"
                ? "Открываем…"
                : "Opening…"
              : locale === "ru"
                ? "Написать продавцу"
                : "Message producer"}
          </button>
        ) : null}
        {!compact ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void open(true)}
            className="min-h-11 border border-stone-600 px-4 py-2 text-sm text-stone-200 disabled:opacity-50"
          >
            {locale === "ru" ? "Бронь на 7 дней" : "Reserve for 7 days"}
          </button>
        ) : null}
      </div>
      {!compact ? (
        <p className="text-xs leading-5 text-stone-300">
          {locale === "ru"
            ? "Нажмите «Купить бит», чтобы оплатить картой, через PayPal, в рублях или тенге, либо забронировать бит."
            : "Choose Buy beat to pay by card, with PayPal, in rubles or tenge, or to reserve the beat."}
        </p>
      ) : null}
      <dialog
        ref={chooser}
        aria-labelledby={headingId}
        onClose={() => setChoosingProvider(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) chooser.current?.close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg overflow-y-auto border border-stone-600 bg-[#11100e] p-0 text-stone-100 shadow-2xl backdrop:bg-black/80"
      >
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 id={headingId} className="text-2xl">
              {locale === "ru" ? "Как купить бит" : "Choose how to buy"}
            </h2>
            <button
              type="button"
              onClick={() => chooser.current?.close()}
              aria-label={
                locale === "ru"
                  ? "Закрыть выбор оплаты"
                  : "Close purchase options"
              }
              className="flex h-10 w-10 items-center justify-center border border-stone-600 text-xl"
            >
              ×
            </button>
          </div>
          <section className="space-y-3 border border-amber-900/70 p-4">
            <h3 className="text-lg">
              {ru ? "Картой или PayPal" : "Card or PayPal"}
              {usdPrice ? ` · ${usdPrice}` : ""}
            </h3>
            <p className="text-xs leading-5 text-stone-300">
              {ru
                ? "Оплата в USD. После оплаты PDF-договор, файл бита и 25 поинтов появятся в личном кабинете."
                : "Pay in USD. Your PDF agreement, beat file and 25 points appear in your account after payment."}
            </p>
            {!choosingProvider ? (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={!onlineAvailable}
                  onClick={() => setChoosingProvider(true)}
                  className={
                    onlineAvailable
                      ? "inline-flex min-h-11 items-center justify-center border border-amber-500 bg-amber-950/30 px-5 py-2 text-sm text-amber-100"
                      : "inline-flex min-h-11 cursor-not-allowed items-center justify-center border border-stone-600 bg-stone-900/60 px-5 py-2 text-sm text-stone-400"
                  }
                >
                  {ru ? "Купить" : "Buy"}
                  {usdPrice ? ` · ${usdPrice}` : ""}
                </button>
                {!onlineAvailable ? (
                  <p className="max-w-lg text-xs leading-5 text-stone-300" role="status">
                    {unavailableText(stripeUnavailableReason ?? paypalUnavailableReason, ru)}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-sm text-stone-200">
                  {ru ? "Выберите способ оплаты:" : "Choose a payment method:"}
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <ProviderLink
                    href={`/checkout/${encodeURIComponent(beatSlug)}?payment=stripe`}
                    available={stripeAvailable}
                    title={ru ? "Карта" : "Card"}
                    note={stripeAvailable ? "Stripe" : ru ? "Временно недоступна" : "Temporarily unavailable"}
                  />
                  <ProviderLink
                    href={`/checkout/${encodeURIComponent(beatSlug)}?payment=paypal`}
                    available={paypalAvailable}
                    title="PayPal"
                    note={paypalAvailable ? "" : ru ? "Временно недоступен" : "Temporarily unavailable"}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setChoosingProvider(false)}
                  className="min-h-11 text-xs text-stone-400 underline underline-offset-4"
                >
                  {ru ? "← Назад" : "← Back"}
                </button>
              </div>
            )}
          </section>
          <section className="space-y-3 border border-stone-700 p-4">
            <h3 className="text-lg">
              {ru
                ? "Рубли, белорусские рубли, тенге"
                : "Rubles, Belarusian rubles, tenge"}
            </h3>
            {manualPrice ? (
              <p className="text-sm text-stone-200">{manualPrice}</p>
            ) : null}
            <p className="text-xs leading-5 text-stone-300">
              {ru
                ? "Заполните данные для лицензии и проверьте договор, затем оплатите по ссылке. Когда продавец подтвердит оплату, PDF-договор, файл бита и 25 поинтов появятся в личном кабинете."
                : "Enter your license details and review the agreement, then pay via the payment link. Once the producer confirms payment, your PDF agreement, beat file and 25 points appear in your account."}
            </p>
            <Link
              href={`/checkout/${encodeURIComponent(beatSlug)}?payment=ru`}
              className="inline-flex min-h-11 items-center border border-amber-700 bg-amber-950/20 px-4 py-2 text-sm"
            >
              {ru ? "Купить через сайт" : "Buy through the site"}
            </Link>
          </section>
          <button
            type="button"
            disabled={busy}
            onClick={() => void open(true)}
            className="min-h-11 w-full border border-stone-600 px-4 py-3 text-sm disabled:opacity-50"
          >
            {locale === "ru" ? "Забронировать на 7 дней" : "Reserve for 7 days"}
          </button>
        </div>
      </dialog>
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ProviderLink({
  href,
  available,
  title,
  note,
}: {
  href: string;
  available: boolean;
  title: string;
  note: string;
}) {
  const style =
    "flex min-h-12 items-center justify-between gap-3 border px-4 py-3 text-sm";
  const inner = (
    <>
      <span>{title}</span>
      {note ? <span className="text-xs text-stone-400">{note}</span> : null}
    </>
  );
  return available ? (
    <Link
      href={href}
      className={`${style} border-amber-500 bg-amber-950/30 text-amber-100 hover:bg-amber-900/30`}
    >
      {inner}
    </Link>
  ) : (
    <span
      aria-disabled="true"
      className={`${style} cursor-not-allowed border-stone-700 bg-stone-900/60 text-stone-500`}
    >
      {inner}
    </span>
  );
}

function unavailableText(
  reason: StripeUnavailableReason | null | undefined,
  ru: boolean,
) {
  if (reason === "file")
    return ru
      ? "Файл бита для автоматической выдачи ещё готовится. Пока можно написать продавцу или забронировать бит."
      : "The beat file is being prepared for automatic delivery. You can message the producer or reserve the beat.";
  if (reason === "price")
    return ru
      ? "Цена в USD пока уточняется. Напишите продавцу."
      : "The USD price is being confirmed. Please message the producer.";
  return ru
    ? "Онлайн-оплата временно недоступна. Можно договориться с продавцом в переписке."
    : "Online payment is temporarily unavailable. You can arrange payment with the producer through messages.";
}
