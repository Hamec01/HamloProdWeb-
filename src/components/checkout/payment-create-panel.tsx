"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckoutActions, checkoutPrimaryClass } from "./checkout-layout";

type Props = { orderId: string; locale: "ru" | "en"; amountLabel: string; free: boolean };
type PaymentResponse = { payment_url?: string | null; paymentUrl?: string | null; kind?: "free" | "paid"; error?: string };

export function PaymentCreatePanel({ orderId, locale, amountLabel, free }: Props) {
  const ru = locale === "ru";
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");
  async function pay() {
    if (loading) return;
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/payments/create", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) });
      const result = await response.json().catch(() => null) as PaymentResponse | null;
      if (!response.ok) throw Error(result?.error || (ru ? "Не удалось открыть оплату. Повторите попытку или напишите продавцу." : "Could not open payment. Please retry or message the producer."));
      if (result?.kind === "free") { setCompleted(true); return; }
      const url = result?.payment_url ?? result?.paymentUrl;
      if (!url) throw Error(ru ? "Ссылка на оплату пока недоступна. Повторите попытку или напишите продавцу." : "The payment link is unavailable. Please retry or message the producer.");
      window.location.assign(url);
    } catch (error) { setError(error instanceof Error ? error.message : ru ? "Нет связи с сервером. Повторите попытку." : "Could not reach the server. Please retry."); }
    finally { setLoading(false); }
  }
  return <div className="space-y-4">
    <p className="text-base leading-7 text-stone-300">{completed ? (ru ? "Бит получен. Файл и PDF лицензии доступны в заказе." : "Your beat is ready. Find the file and PDF license in your order.") : free ? (ru ? "Нажмите кнопку ниже, чтобы обменять 100 поинтов на бит." : "Use the button below to exchange 100 points for this beat.") : ru ? "По кнопке ниже откроется защищённая страница оплаты. После подтверждения оплаты бит и лицензия появятся в кабинете." : "The button below opens the secure payment page. After payment, your beat and license will appear in your account."}</p>
    {error ? <div role="alert" className="space-y-3 rounded-xl border border-red-500/50 bg-red-950/30 p-4 text-base leading-7 text-red-100"><p>{error}</p><Link href={`/orders/${orderId}#order-message`} className="inline-block underline">{ru ? "Написать продавцу" : "Message the producer"}</Link></div> : null}
    <CheckoutActions>
      {completed ? <Link className={checkoutPrimaryClass} href={`/orders/${orderId}`}>{ru ? "Открыть файл и лицензию" : "Open file and license"}</Link> : <button data-payment-submit type="button" onClick={() => void pay()} disabled={loading} className={checkoutPrimaryClass}>{loading ? (ru ? "Открываем оплату…" : "Opening payment…") : free ? (ru ? "Получить бит за 100 поинтов" : "Get beat for 100 points") : `${ru ? "Оплатить" : "Pay"} ${amountLabel}`}</button>}
      <p className="text-center text-xs leading-5 text-stone-300">{free ? (ru ? "Без списания денег с карты." : "No card payment.") : ru ? "Данные карты вводятся на странице платёжного сервиса." : "Enter your card details on the payment provider’s page."}</p>
    </CheckoutActions>
  </div>;
}
