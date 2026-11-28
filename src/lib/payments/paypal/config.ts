import { isPaidCheckoutEnabled, type EnvSource } from "@/lib/checkout/config";

export function paypalConfig(env: EnvSource = process.env) {
  const clientId = env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = env.PAYPAL_CLIENT_SECRET?.trim();
  const mode = env.PAYPAL_MODE?.trim();
  if (!clientId || !clientSecret || (mode !== "live" && mode !== "sandbox"))
    throw Error("PAYPAL_NOT_CONFIGURED");
  return {
    clientId,
    clientSecret,
    mode,
    baseUrl:
      mode === "live"
        ? "https://api-m.paypal.com"
        : "https://api-m.sandbox.paypal.com",
    webhookId: env.PAYPAL_WEBHOOK_ID?.trim(),
  };
}
export function isPayPalReady(env: EnvSource = process.env) {
  if (
    !isPaidCheckoutEnabled(env) ||
    env.PAYPAL_CHECKOUT_ENABLED?.trim() !== "true"
  )
    return false;
  try {
    return Boolean(paypalConfig(env).webhookId);
  } catch {
    return false;
  }
}
export const HPDG_PAYPAL_AMOUNT_MINOR = 999;
export const PAYPAL_HOLD_MS = 30 * 60 * 1000;
