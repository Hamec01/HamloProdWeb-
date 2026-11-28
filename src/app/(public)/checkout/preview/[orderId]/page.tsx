import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckoutActions, CheckoutSteps, checkoutPrimaryClass, checkoutSecondaryClass } from "@/components/checkout/checkout-layout";
import { ContractReview } from "@/components/checkout/contract-review";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { generateAndSaveContractSnapshot, getContractByOrderId, getOrderForPreview } from "@/lib/contracts/preview";
import { getLocale } from "@/lib/i18n-server";
import { formatMarketMoney } from "@/lib/market";
import { resolveOrderCurrency, resolveOrderFinalPrice } from "@/lib/orders/pricing";

export default async function ContractPreviewPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const [locale, session] = await Promise.all([getLocale(), getPublicSessionState()]);
  if (!session.isAuthenticated || !session.userId) redirect(`/auth?next=${encodeURIComponent(`/checkout/preview/${orderId}`)}`);
  let data: Awaited<ReturnType<typeof getOrderForPreview>>;
  let snapshotHtml: string;
  try {
    const [orderData, contract] = await Promise.all([getOrderForPreview(orderId), getContractByOrderId(orderId)]);
    data = orderData;
    snapshotHtml = contract?.html_snapshot?.trim() ?? "";
    if (!snapshotHtml || snapshotHtml === "<p>Contract draft placeholder.</p>") snapshotHtml = (await generateAndSaveContractSnapshot(orderId)).contract.html_snapshot;
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith("SELLER_CONFIG_MISSING") || error.message.startsWith("SELLER_SIGNATURE_MISSING"))) throw error;
    notFound();
  }
  const { order, beat } = data;
  const ru = locale === "ru";
  const paid = ["paid", "pending_free_checkout"].includes(order.status);
  const total = formatMarketMoney(resolveOrderFinalPrice(order), resolveOrderCurrency(order), locale);
  return <section className="mx-auto w-full max-w-3xl space-y-6">
    <CheckoutSteps current={2} locale={locale} />
    <div className="space-y-3">
      <p className="text-sm text-amber-200">{ru ? "Шаг 2 из 3" : "Step 2 of 3"}</p>
      <h1 className="text-3xl leading-tight text-stone-100 sm:text-4xl">{ru ? "Проверьте договор" : "Review your agreement"}</h1>
      <p className="text-base leading-7 text-stone-300">{ru ? "Проверьте имя, email и выбранный бит. Затем нажмите кнопку внизу, чтобы перейти к оплате." : "Check your name, email and selected beat, then use the button below to continue to payment."}</p>
    </div>
    <article className="space-y-4 rounded-xl border border-stone-600 bg-stone-950/70 p-4 sm:p-6">
      <h2 className="break-words text-2xl text-stone-100">{beat.title}</h2>
      <dl className="space-y-3 text-base leading-6">
        <div><dt className="text-sm text-stone-400">{ru ? "Покупатель" : "Buyer"}</dt><dd className="break-words text-stone-100">{order.buyer_full_name || order.buyer_name}</dd></div>
        <div><dt className="text-sm text-stone-400">Email</dt><dd className="break-all text-stone-100">{order.buyer_email}</dd></div>
        <div className="flex flex-wrap items-end justify-between gap-2 border-t border-stone-700 pt-4"><dt className="text-stone-200">{ru ? "Итого" : "Total"}</dt><dd className="text-3xl font-semibold text-amber-200">{total}</dd></div>
      </dl>
      <Link href={`/checkout/${beat.slug}?payment=${["stripe", "paypal"].includes(order.provider ?? "") ? order.provider : "contact"}`} className={checkoutSecondaryClass}>{ru ? "Исправить данные" : "Edit my details"}</Link>
    </article>
    <ContractReview html={snapshotHtml} locale={locale} />
    <CheckoutActions>
      <Link data-checkout-continue href={paid ? `/orders/${order.id}` : `/checkout/payment/${order.id}`} className={checkoutPrimaryClass}>{paid ? (ru ? "Открыть покупку и файлы" : "Open purchase and files") : ru ? "Продолжить к оплате" : "Continue to payment"}<span aria-hidden="true">→</span></Link>
      <p className="text-center text-xs leading-5 text-stone-300">{paid ? (ru ? "Покупка уже подтверждена." : "Your purchase is already confirmed.") : ru ? "На следующем шаге — оплата или бронь на 7 дней." : "Next: payment or a 7-day reservation."}</p>
    </CheckoutActions>
  </section>;
}
