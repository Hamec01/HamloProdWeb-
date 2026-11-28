import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { getSessionSecret } from "@/lib/auth/config";
export const paypalCookieName = (id: string) =>
  `hp_paypal_${id.replaceAll("-", "")}`;
export const paypalAccessToken = (id: string) =>
  createHmac("sha256", getSessionSecret())
    .update(`paypal:access:${id}`)
    .digest("base64url");
export const paypalAccessHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export function hasPayPalAccess(token: string | undefined, expected: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(expected)) return false;
  return timingSafeEqual(
    Buffer.from(paypalAccessHash(token), "hex"),
    Buffer.from(expected, "hex"),
  );
}
