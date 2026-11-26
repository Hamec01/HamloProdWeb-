import { getPublicSessionState } from "@/lib/auth/public-session";
import { isSameOriginRequest } from "@/lib/auth/origin";
import { clientIp } from "@/lib/auth/request";
import { jsonNoStore } from "@/lib/auth/response";
import { requestEmailVerification } from "@/lib/auth/email-verification";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonNoStore({ error: "forbidden" }, { status: 403 });
  const session = await getPublicSessionState();
  if (!session.userId) return jsonNoStore({ error: "unauthenticated" }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    const result = await requestEmailVerification({ userId: session.userId, ip: clientIp(request), locale: body?.locale === "ru" ? "ru" : "en" });
    return jsonNoStore(result, { status: result.status === "rate_limited" ? 429 : 200,
      headers: result.retryAfterSeconds ? { "Retry-After": String(result.retryAfterSeconds) } : undefined });
  } catch {
    return jsonNoStore({ error: "email_unavailable" }, { status: 503 });
  }
}
