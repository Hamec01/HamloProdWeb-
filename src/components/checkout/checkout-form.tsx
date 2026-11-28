"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckoutActions, checkoutPrimaryClass } from "./checkout-layout";
import type { LicenseProfileDetails } from "@/lib/account/license-profile";
import { checkoutFormSchema, type CheckoutFormValues } from "@/lib/validations/checkout";

type Props = {
  paymentMethod: "stripe" | "paypal" | "contact" | "ru_link";
  beatId: string;
  beatTitle: string;
  beatCaseNumber: string;
  basePriceUsd: number;
  discountPercent: number;
  finalPriceUsd: number;
  currency: "USD" | "RUB";
  availablePoints: number;
  prefillEmail: string;
  profileDetails?: LicenseProfileDetails;
  locale: "ru" | "en";
};

const copy = {
  ru: {
    orderSummary: "Заказ",
    base: "Базовая цена",
    discount: "Скидка (лояльность)",
    usePoints: "Обменять 100 поинтов на этот бит",
    pointsAvailable: "Доступно поинтов",
    pointsHint: "Будут списаны 100 поинтов. За бесплатный бит новые поинты не начисляются.",
    final: "Итого к оплате",
    personal: "Персональные данные",
    buyerName: "Полное имя / ФИО для лицензии",
    buyerStageName: "Псевдоним артиста (необязательно)",
    buyerEmail: "Email",
    buyerCountry: "Страна",
    buyerCity: "Город",
    buyerPhone: "Телефон (необязательно)",
    licenseType: "Тип лицензии",
    licenseExclusive: "Эксклюзивная — один покупатель",
    contractLang: "Язык договора",
    langRu: "Русский",
    langEn: "English",
    acceptLabel: "Я принимаю условия договора об эксклюзивной лицензии на один бит",
    personalDataLabel: "Я даю согласие на обработку персональных данных",
    submit: "Продолжить к договору",
    generatingPreview: "Формируем договор...",
    genericError: "Ошибка при создании договора. Попробуйте ещё раз.",
    free: "Бесплатно",
  },
  en: {
    orderSummary: "Order Summary",
    base: "Base price",
    discount: "Discount (loyalty)",
    usePoints: "Exchange 100 points for this beat",
    pointsAvailable: "Points available",
    pointsHint: "100 points will be deducted. Free beats do not earn points.",
    final: "Total due",
    personal: "Personal Details",
    buyerName: "Full Name for the License",
    buyerStageName: "Artist Name (optional)",
    buyerEmail: "Email",
    buyerCountry: "Country",
    buyerCity: "City",
    buyerPhone: "Phone (optional)",
    licenseType: "License Type",
    licenseExclusive: "One-time exclusive license",
    contractLang: "Contract Language",
    langRu: "Russian",
    langEn: "English",
    acceptLabel: "I accept the one-time exclusive beat license terms",
    personalDataLabel: "I consent to the processing of my personal data",
    submit: "Continue to agreement",
    generatingPreview: "Generating contract...",
    genericError: "Failed to create contract preview. Please try again.",
    free: "Free",
  },
};

function fieldClass(hasError: boolean) {
  return [
    "min-h-12 w-full scroll-mt-40 border px-3 py-3 text-base bg-[rgba(10,10,10,0.6)] text-[var(--color-paper-100)]",
    "placeholder:text-[var(--color-paper-400)] focus:outline-none focus:ring-1",
    hasError
      ? "border-red-500 focus:ring-red-500"
      : "border-[var(--color-line)] focus:ring-[var(--color-paper-400)]",
  ].join(" ");
}

function labelClass() {
  return "mb-2 block text-sm leading-6 text-stone-200";
}

function formatUsd(value: number, locale: "ru" | "en", currency: "USD" | "RUB") {
  return new Intl.NumberFormat(locale === "ru" ? "ru-RU" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export function CheckoutForm({
  paymentMethod,
  beatId,
  beatTitle,
  beatCaseNumber,
  basePriceUsd,
  discountPercent,
  finalPriceUsd,
  currency,
  availablePoints,
  prefillEmail,
  profileDetails,
  locale,
}: Props) {
  const t = copy[locale];
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: {
      payment_method: paymentMethod,
      beat_id: beatId,
      buyer_email: profileDetails?.email || prefillEmail,
      buyer_name: profileDetails?.fullName || "",
      buyer_stage_name: profileDetails?.stageName || "",
      buyer_country: profileDetails?.country || "",
      buyer_city: profileDetails?.city || "",
      buyer_phone: profileDetails?.phone || "",
      save_profile: true,
      license_type: "exclusive",
      contract_language: locale,
      use_loyalty_points: false,
    },
  });

  const useLoyaltyPoints = watch("use_loyalty_points");
  const appliedDiscountPercent = useMemo(() => {
    return useLoyaltyPoints ? discountPercent : 0;
  }, [discountPercent, useLoyaltyPoints]);
  const payableNow = useMemo(() => {
    return useLoyaltyPoints ? finalPriceUsd : basePriceUsd;
  }, [basePriceUsd, finalPriceUsd, useLoyaltyPoints]);

  const onSubmit = async (values: CheckoutFormValues) => {
    setServerError(null);

    try {
      const orderRes = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const orderPayload = (await orderRes.json().catch(() => null)) as { orderId?: string; error?: string } | null;
      if (!orderRes.ok || !orderPayload?.orderId) {
        setServerError(orderPayload?.error ?? t.genericError);
        return;
      }

      const previewRes = await fetch("/api/contracts/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: orderPayload.orderId }),
      });

      const previewPayload = (await previewRes.json().catch(() => null)) as { previewUrl?: string; error?: string } | null;
      if (!previewRes.ok || !previewPayload?.previewUrl) {
        setServerError(previewPayload?.error ?? t.genericError);
        return;
      }

      router.push(previewPayload.previewUrl);
      router.refresh();
    } catch {
      setServerError(t.genericError);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <p className="text-sm text-amber-200">{paymentMethod === "paypal" ? (locale === "ru" ? "Оплата через PayPal в USD. После подтверждения оплаты PDF, файл бита и 25 поинтов появятся в кабинете." : "Pay with PayPal in USD. Your PDF, beat file and 25 points appear in your account after payment confirmation.") : paymentMethod === "stripe" ? (locale === "ru" ? "Оплата картой через Stripe в USD. После оплаты PDF и ссылка на бит появятся в кабинете." : "Pay by card with Stripe in USD. Your PDF and beat download link appear in your account after payment.") : currency !== "RUB" ? (locale === "ru" ? "Оплата по договорённости с продавцом через сообщения на сайте." : "Arrange payment with the producer through site messages.") : (locale === "ru" ? "Оплата РФ в рублях. После проверки данных и договора вы сможете открыть ссылку оплаты. Продавец проверит поступление денег и выдаст бит с лицензией." : "For RUB payments, complete your details and review the agreement, then open the payment link. The producer checks the payment and releases your beat and license.")}</p>
      <input type="hidden" {...register("beat_id")} />
      <input type="hidden" {...register("payment_method")} />

      <section className="rounded-2xl border border-[var(--color-line)] bg-[rgba(15,13,10,0.75)] p-4 sm:p-6">
        <p className="text-xs uppercase tracking-[0.28em] text-[var(--color-paper-300)]">{t.orderSummary}</p>
        <p className="mt-3 break-words text-2xl uppercase tracking-[0.06em] text-[var(--color-paper-100)]">
          CASE #{beatCaseNumber} - {beatTitle}
        </p>
        <p className="mt-4 text-sm text-[var(--color-paper-200)]">{locale === "ru" ? "25 поинтов за оплаченную покупку. 100 поинтов можно обменять на один бесплатный бит." : "Earn 25 points per paid purchase. Exchange 100 points for one free beat."}</p>
        <div className="mt-4 space-y-2 text-sm text-[var(--color-paper-300)]">
          <div className="flex justify-between">
            <span className="uppercase tracking-[0.12em]">{t.base}</span>
            <span>{formatUsd(basePriceUsd, locale, currency)}</span>
          </div>
          {discountPercent > 0 ? (
            <div className="space-y-3 rounded border border-[var(--color-line)] bg-[rgba(0,0,0,0.18)] p-3">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  {...register("use_loyalty_points")}
                  className="mt-0.5 h-4 w-4 accent-[var(--color-paper-200)]"
                />
                <span className="text-sm leading-5 text-[var(--color-paper-200)]">{t.usePoints}</span>
              </label>
              <div className="flex justify-between text-xs uppercase tracking-[0.14em] text-[var(--color-paper-400)]">
                <span>{t.pointsAvailable}</span>
                <span>{availablePoints}</span>
              </div>
              <p className="text-xs text-[var(--color-paper-400)]">{t.pointsHint}</p>
            </div>
          ) : null}
          {appliedDiscountPercent > 0 && (
            <div className="flex justify-between text-amber-400">
              <span className="uppercase tracking-[0.12em]">{t.discount}</span>
              <span>-{appliedDiscountPercent}%</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[var(--color-line)] pt-2 text-[var(--color-paper-100)]">
            <span className="uppercase tracking-[0.12em]">{t.final}</span>
            <span className="font-semibold">{payableNow === 0 ? t.free : formatUsd(payableNow, locale, currency)}</span>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--color-line)] bg-[rgba(15,13,10,0.75)] p-4 sm:p-6">
        <p className="mb-4 text-xs uppercase tracking-[0.28em] text-[var(--color-paper-300)]">{t.personal}</p>
        <p className="mb-4 text-sm text-stone-300">{locale === "ru" ? "Имя и фамилия, email, страна и город нужны для PDF. Паспортные данные не запрашиваются." : "Your full name, email, country and city are used for the PDF. No passport details are requested."}</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="buyer-name" className={labelClass()}>{t.buyerName}</label>
            <input id="buyer-name" autoComplete="name" aria-invalid={Boolean(errors.buyer_name)} {...register("buyer_name")} className={fieldClass(!!errors.buyer_name)} placeholder="-" />
            {errors.buyer_name && <p className="mt-1 text-xs text-red-400">{errors.buyer_name.message}</p>}
          </div>

          <label>
            <span className={labelClass()}>{t.buyerStageName}</span>
            <input {...register("buyer_stage_name")} className={fieldClass(!!errors.buyer_stage_name)} maxLength={120} />
          </label>

          <div>
            <label htmlFor="buyer-email" className={labelClass()}>{t.buyerEmail}</label>
            <input id="buyer-email" autoComplete="email" aria-invalid={Boolean(errors.buyer_email)} {...register("buyer_email")} type="email" className={fieldClass(!!errors.buyer_email)} placeholder="-" />
            {errors.buyer_email && <p className="mt-1 text-xs text-red-400">{errors.buyer_email.message}</p>}
          </div>

          <div>
            <label htmlFor="buyer-country" className={labelClass()}>{t.buyerCountry}</label>
            <input id="buyer-country" autoComplete="country-name" aria-invalid={Boolean(errors.buyer_country)} {...register("buyer_country")} className={fieldClass(!!errors.buyer_country)} placeholder="-" />
            {errors.buyer_country && <p className="mt-1 text-xs text-red-400">{errors.buyer_country.message}</p>}
          </div>

          <div>
            <label htmlFor="buyer-city" className={labelClass()}>{t.buyerCity}</label>
            <input id="buyer-city" autoComplete="address-level2" aria-invalid={Boolean(errors.buyer_city)} {...register("buyer_city")} className={fieldClass(!!errors.buyer_city)} placeholder="-" />
            {errors.buyer_city && <p className="mt-1 text-xs text-red-400">{errors.buyer_city.message}</p>}
          </div>

          <div>
            <label htmlFor="buyer-phone" className={labelClass()}>{t.buyerPhone}</label>
            <input id="buyer-phone" autoComplete="tel" aria-invalid={Boolean(errors.buyer_phone)} {...register("buyer_phone")} type="tel" className={fieldClass(!!errors.buyer_phone)} placeholder="-" />
            {errors.buyer_phone && <p className="mt-1 text-xs text-red-400">{errors.buyer_phone.message}</p>}
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="license-type" className={labelClass()}>{t.licenseType}</label>
            <select id="license-type" {...register("license_type")} className={fieldClass(!!errors.license_type)}>
              <option value="exclusive">{t.licenseExclusive}</option>
            </select>
          </div>

          <div>
            <label htmlFor="contract-language" className={labelClass()}>{t.contractLang}</label>
            <select id="contract-language" {...register("contract_language")} className={fieldClass(!!errors.contract_language)}>
              <option value="ru">{t.langRu}</option>
              <option value="en">{t.langEn}</option>
            </select>
          </div>
        </div>
      </section>

      <label className="flex items-start gap-3 text-sm"><input type="checkbox" {...register("save_profile")} className="mt-1" /><span>{locale === "ru" ? "Сохранить эти данные в профиле для следующих покупок" : "Save these details to my profile for future purchases"}</span></label>

      <section className="space-y-3 rounded-2xl border border-[var(--color-line)] bg-[rgba(15,13,10,0.75)] p-4 sm:p-6">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            {...register("acceptance")}
            className="mt-0.5 h-4 w-4 accent-[var(--color-paper-200)]"
          />
          <span className="text-sm leading-5 text-[var(--color-paper-200)]">{t.acceptLabel}</span>
        </label>
        {errors.acceptance && <p className="text-xs text-red-400">{errors.acceptance.message}</p>}

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            {...register("personal_data")}
            className="mt-0.5 h-4 w-4 accent-[var(--color-paper-200)]"
          />
          <span className="text-sm leading-5 text-[var(--color-paper-200)]">{t.personalDataLabel}</span>
        </label>
        {errors.personal_data && <p className="text-xs text-red-400">{errors.personal_data.message}</p>}
      </section>

      {serverError && (
        <p role="alert" className="rounded border border-red-500/30 bg-red-900/20 px-4 py-2 text-sm text-red-400">{serverError}</p>
      )}

      {Object.keys(errors).length > 0 ? <p role="alert" className="text-base leading-7 text-red-300">{locale === "ru" ? "Проверьте отмеченные поля и согласия." : "Please check the highlighted fields and required consents."}</p> : null}
      <CheckoutActions>
        <button data-checkout-submit type="submit" disabled={isSubmitting} className={checkoutPrimaryClass}>
          {isSubmitting ? t.generatingPreview : t.submit}<span aria-hidden="true">→</span>
        </button>
        <p className="text-center text-xs leading-5 text-stone-300">{locale === "ru" ? "Сначала проверка договора, затем оплата. Деньги пока не списываются." : "Review the agreement first, then pay. No payment is taken yet."}</p>
      </CheckoutActions>
    </form>
  );
}
