import { canUsePayPal } from "@/lib/payments/paypal/availability";
import { getBeatCheckoutProvider, isBeatStripeReady } from "@/lib/checkout/config";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { CheckoutSteps } from "@/components/checkout/checkout-layout";
import { prisma } from "@/lib/db/client";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { getLocale } from "@/lib/i18n-server";
import { getMarketContext } from "@/lib/market";
import { getDiscountPercent } from "@/lib/loyalty";
import { getBeatBySlug } from "@/services/content";

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ payment?: string }>;
}) {
  const { slug } = await params;
  const { payment } = await searchParams;
  const [locale, session] = await Promise.all([getLocale(), getPublicSessionState()]);

  console.info("[checkout] incoming request", {
    slug,
    locale,
    isAuthenticated: session.isAuthenticated,
    userId: session.userId ?? null,
  });

  if (!session.isAuthenticated || !session.userId) {
    redirect(`/auth?next=${encodeURIComponent(`/checkout/${slug}${payment === "stripe" || payment === "paypal" || payment === "contact" || payment === "ru" ? `?payment=${payment}` : ""}`)}`);
  }

  const beat = await getBeatBySlug(slug);

  if (!beat) {
    notFound();
  }

  if (beat.status === "sold" || beat.status === "private") {
    redirect(`/${locale}/beats/${slug}`);
  }

  let provider: "paypal" | "stripe" | "contact" = payment === "paypal" ? "paypal" : payment === "stripe" ? "stripe" : payment === "contact" ? "contact" : getBeatCheckoutProvider(locale);
  if (provider === "paypal" && !(await canUsePayPal())) redirect(`/beats/${slug}`);
  if (provider === "stripe" && !isBeatStripeReady()) redirect(`/beats/${slug}`);
  if (["stripe", "paypal"].includes(provider) && !await prisma.beat.findFirst({ where: { id: beat.id, OR: [{ archiveKey: { not: null } }, { delivery: { isNot: null } }] }, select: { id: true } })) {
    if (payment === "stripe" || payment === "paypal") redirect(`/beats/${slug}`);
    provider = "contact";
  }
  const market = getMarketContext(["stripe", "paypal"].includes(provider) ? "en" : payment === "ru" ? "ru" : locale);
  const basePrice = market.currency === "RUB" ? beat.priceRub ?? 2500 : beat.priceUsd;

  const [licenseProfile, loyalty, draft] = await Promise.all([prisma.buyerLicenseProfile.findUnique({ where: { userId: session.userId } }), prisma.loyaltyPoint.findUnique({
    where: { userId: session.userId },
    select: { points: true },
  }), prisma.order.findFirst({ where: { beatId: beat.id, buyerUserId: session.userId, status: "draft" }, orderBy: { createdAt: "desc" }, select: { buyerName: true, buyerFullName: true, buyerStageName: true, buyerEmail: true, buyerCountry: true, buyerCity: true, buyerPhone: true, id: true, ruPaymentAttempt: { select: { orderId: true } } } })
  ]);
  if (draft?.ruPaymentAttempt) redirect(`/orders/${draft.id}`);
  const points = loyalty?.points ?? 0;
  const discountPercent = getDiscountPercent(points);
  const finalPriceUsd = Math.max(0, Math.round((basePrice * (100 - discountPercent)) / 100));

  return (
    <section className="mx-auto w-full max-w-2xl space-y-6">
      {provider === "paypal" && process.env.PAYPAL_MODE?.trim() === "sandbox" ? <p className="border border-amber-600 p-4 text-sm">{locale === "ru" ? "Тест PayPal Sandbox для администратора. Настоящая продажа, PDF и поинты не оформляются." : "Administrator PayPal Sandbox test. No real sale, PDF or points are issued."}</p> : null}
      <CheckoutSteps current={1} locale={locale} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href={`/beats/${slug}`}
          className="inline-flex items-center gap-2 border border-[var(--color-line)] px-4 py-2 text-sm uppercase tracking-[0.18em] text-[var(--color-paper-200)] transition-colors hover:bg-[rgba(255,255,255,0.04)]"
        >
          <ArrowLeft size={14} />
          {locale === "ru" ? "Назад к биту" : "Back to Beat"}
        </Link>
      </div>

      <div className="space-y-3"><p className="text-sm text-amber-200">{locale === "ru" ? "Шаг 1 из 3" : "Step 1 of 3"}</p><h1 className="text-3xl leading-tight text-stone-100 sm:text-4xl">{locale === "ru" ? "Данные для лицензии" : "Your license details"}</h1><p className="text-base leading-7 text-stone-300">{locale === "ru" ? "Заполните данные. На следующем шаге можно прочитать договор и всё проверить до оплаты." : "Enter your details. On the next step you can read the agreement and review everything before paying."}</p></div>

      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <CheckoutForm
          paymentMethod={provider === "contact" && payment === "ru" ? "ru_link" : provider}
          beatId={beat.id}
          beatTitle={beat.title}
          beatCaseNumber={beat.caseNumber}
          basePriceUsd={basePrice}
          discountPercent={discountPercent}
          finalPriceUsd={finalPriceUsd}
          currency={market.currency}
          availablePoints={points}
          prefillEmail={session.email ?? ""}
          profileDetails={draft?.buyerName ? { fullName: draft.buyerFullName || draft.buyerName, stageName: draft.buyerStageName || "", email: draft.buyerEmail, country: draft.buyerCountry || "", city: draft.buyerCity || "", phone: draft.buyerPhone || "" } : licenseProfile ? { fullName: licenseProfile.fullName, stageName: licenseProfile.stageName, email: licenseProfile.email, country: licenseProfile.country, city: licenseProfile.city, phone: licenseProfile.phone } : undefined}
          locale={locale as "ru" | "en"}
        />
      </div>
    </section>
  );
}
