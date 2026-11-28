import { getAdminSessionState } from "@/lib/auth/session";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { isPayPalReady } from "./config";

export function paypalAudienceAllowed(
  mode: string | undefined,
  admin: boolean,
) {
  return mode === "live" || (mode === "sandbox" && admin);
}

/** Sandbox is an owner-only connection test on the published site. It never
 * grants real entitlements. Both admin and buyer-session administrators qualify. */
export async function canUsePayPal() {
  if (!isPayPalReady()) return false;
  if (process.env.PAYPAL_MODE?.trim() === "live") return true;
  const [admin, buyer] = await Promise.all([
    getAdminSessionState(),
    getPublicSessionState(),
  ]);
  return paypalAudienceAllowed(
    process.env.PAYPAL_MODE?.trim(),
    Boolean(
      (admin.isAuthenticated && admin.role === "ADMIN") ||
        (buyer.isAuthenticated && buyer.role === "ADMIN"),
    ),
  );
}
