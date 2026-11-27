import { RuPaymentButton } from "./ru-payment-button";
import Link from "next/link";
import { CheckoutActions, checkoutPrimaryClass } from "./checkout-layout";
import { BeatReservation } from "./beat-reservation";
import type { Locale } from "@/lib/i18n";

export function ManualPaymentPanel({ orderId, locale, reservationExpiresAt, reservationIsOurs, ruPaymentAvailable = false, reportedAt, openedAt }: { orderId: string; locale: Locale; reservationExpiresAt: string | null; reservationIsOurs: boolean; ruPaymentAvailable?: boolean; reportedAt?:string|null; openedAt?:string|null }) {
  const ru = locale === "ru";
  return <div className="space-y-5">
    <div className="space-y-3 rounded-xl border border-stone-600 bg-stone-950/70 p-5 text-base leading-7 text-stone-100">
      <h2 className="text-xl">{ru ? "Как оплатить" : "How to pay"}</h2>
      {ruPaymentAvailable ? <RuPaymentButton orderId={orderId} locale={locale} reportedAt={reportedAt} openedAt={openedAt} /> : <p>{ru ? "Откройте переписку по заказу. Продавец пришлёт реквизиты или ссылку на оплату." : "Open your order messages. The producer will send payment details or a payment link."}</p>}
      <p className="text-sm text-stone-300">{ru ? "Если вы уже договорились об оплате вне сайта, используйте согласованный способ. После подтверждения продавцом PDF и ссылка на бит появятся в кабинете и придут на почту." : "If you have already agreed on payment elsewhere, use that method. Once the producer confirms payment, your PDF and beat link will appear in your account and arrive by email."}</p>
    </div>
    <BeatReservation orderId={orderId} locale={locale} reservationExpiresAt={reservationExpiresAt} reservationIsOurs={reservationIsOurs} />
    <CheckoutActions>
      <Link href={`/orders/${orderId}#order-message`} className={checkoutPrimaryClass}>{ru ? "Открыть переписку для оплаты" : "Open messages to arrange payment"}</Link>
      <p className="text-center text-xs leading-5 text-stone-300">{ru ? "Заказ сохранён. Оплата пока не подтверждена." : "Your order is saved. Payment has not been confirmed yet."}</p>
    </CheckoutActions>
  </div>;
}
