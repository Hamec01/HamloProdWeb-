import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PaymentCreatePanel } from "@/components/checkout/payment-create-panel";
import { BeatReservation } from "@/components/checkout/beat-reservation";
import { ManualPaymentPanel } from "@/components/checkout/manual-payment-panel";
import { CheckoutSteps, checkoutSecondaryClass } from "@/components/checkout/checkout-layout";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { getLocale } from "@/lib/i18n-server";
import { getOrderForPayment } from "@/lib/payments/create";
import { formatMarketMoney } from "@/lib/market";
import { resolveOrderCurrency, resolveOrderFinalPrice } from "@/lib/orders/pricing";

export default async function CheckoutPaymentPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const [locale, session] = await Promise.all([getLocale(), getPublicSessionState()]);
  if (!session.isAuthenticated) redirect(`/auth?next=${encodeURIComponent(`/checkout/payment/${orderId}`)}`);
  let paymentData: Awaited<ReturnType<typeof getOrderForPayment>>;
  try { paymentData = await getOrderForPayment(orderId); } catch { notFound(); }
  const { order, beat, contractSnapshotExists } = paymentData;
  if (["paid", "pending_free_checkout"].includes(order.status) || beat.sold) redirect(`/orders/${order.id}`);
  if (!contractSnapshotExists || !order.terms_accepted_at || !order.personal_data_consent_at) redirect(`/checkout/${beat.slug}?payment=${["stripe", "paypal"].includes(order.provider ?? "") ? order.provider : "contact"}`);
  const ru = locale === "ru";
  const finalPrice = resolveOrderFinalPrice(order);
  const total = formatMarketMoney(finalPrice, resolveOrderCurrency(order), locale);
  const free = finalPrice === 0 && order.discount_percent === 100;
  const manual = order.provider === "contact" && !free;
  return <section className="mx-auto w-full max-w-2xl space-y-6">
    <CheckoutSteps current={3} locale={locale} />
    <div className="space-y-3">
      <p className="text-sm text-amber-200">{ru ? "Шаг 3 из 3" : "Step 3 of 3"}</p>
      <h1 className="text-3xl leading-tight text-stone-100 sm:text-4xl">{free ? (ru ? "Получите бит за поинты" : "Redeem your beat") : manual ? (ru ? "Оплата через продавца" : "Pay through the producer") : order.provider === "paypal" ? "PayPal" : ru ? "Оплата картой" : "Pay by card"}</h1>
    </div>
    <article className="space-y-4 rounded-xl border border-stone-600 bg-stone-950/70 p-5">
      <h2 className="break-words text-2xl text-stone-100">{beat.title}</h2>
      <div className="flex flex-wrap items-end justify-between gap-3"><span className="text-base text-stone-300">{free ? (ru ? "Списать поинтов" : "Points to redeem") : ru ? "К оплате" : "Total due"}</span><strong className="text-3xl text-amber-200">{free ? "100" : total}</strong></div>
      <p className="break-all text-sm leading-6 text-stone-300">{ru ? "PDF и ссылка на бит придут на" : "Your PDF and beat link will be emailed to"} {order.buyer_email}</p>
      <Link href={`/checkout/preview/${order.id}`} className={checkoutSecondaryClass}>{ru ? "Ещё раз посмотреть договор" : "Review agreement again"}</Link>
    </article>
    {manual ? <ManualPaymentPanel orderId={orderId} locale={locale} reservationExpiresAt={beat.reservationExpiresAt} reservationIsOurs={beat.reservationIsOurs} ruPaymentAvailable={beat.ruPaymentAvailable} reportedAt={beat.ruPaymentReportedAt} openedAt={beat.ruPaymentOpenedAt} /> : <>{order.status === "draft" && !free ? <BeatReservation orderId={orderId} locale={locale} reservationExpiresAt={beat.reservationExpiresAt} reservationIsOurs={beat.reservationIsOurs} /> : null}<PaymentCreatePanel orderId={orderId} locale={locale} amountLabel={total} free={free} /></>}
  </section>;
}
