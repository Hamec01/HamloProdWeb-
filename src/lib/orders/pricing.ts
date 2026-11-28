import type { CurrencyCode, Market, PaymentProvider } from "@/lib/market";

type LegacyPriceShape = {
  amount_minor?: number | null;
  base_price?: number | null;
  final_price?: number | null;
  base_price_usd?: number | null;
  final_price_usd?: number | null;
  currency?: string | null;
  market?: string | null;
  provider?: string | null;
};

export function resolveOrderBasePrice(order: LegacyPriceShape) {
  return typeof order.amount_minor === "number" ? order.amount_minor / 100 : typeof order.base_price === "number" ? order.base_price : order.base_price_usd ?? 0;
}

export function resolveOrderFinalPrice(order: LegacyPriceShape) {
  return typeof order.amount_minor === "number" ? order.amount_minor / 100 : typeof order.final_price === "number" ? order.final_price : order.final_price_usd ?? resolveOrderBasePrice(order);
}

export function resolveOrderCurrency(order: LegacyPriceShape): CurrencyCode {
  const currency = order.currency?.trim().toUpperCase();
  return currency === "EUR" ? "EUR" : currency === "RUB" ? "RUB" : "USD";
}

export function resolveOrderMarket(order: LegacyPriceShape): Market {
  return order.market === "ru" ? "ru" : "global";
}

export function resolveOrderProvider(order: LegacyPriceShape): PaymentProvider | "internal" {
  if (order.provider === "lava" || order.provider === "internal" || order.provider === "stripe" || order.provider === "contact" || order.provider === "paypal") {
    return order.provider;
  }

  return "paypal";
}
