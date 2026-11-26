import { cookies } from "next/headers";
import { isAuthConfigured } from "@/lib/auth/config";
import { publicCookieName, publicCookieOptions } from "@/lib/auth/public-cookies";
import { isSameOriginRequest } from "@/lib/auth/origin";
import { clientInfo } from "@/lib/auth/request";
import { jsonNoStore } from "@/lib/auth/response";
import { signupBuyer } from "@/lib/auth/public-auth-service";
import { publicAuthPorts } from "@/lib/auth/public-ports";

import { requestEmailVerification } from "@/lib/auth/email-verification";
import { validatePublicSessionToken } from "@/lib/auth/public-session-store";
import { safeReturnPath, sectionForLocation } from "@/lib/navigation/sections";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isAuthConfigured()) {
    return jsonNoStore({ error: "Authentication is not configured." }, { status: 503 });
  }

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }

  const { ip, userAgent } = clientInfo(request);

  let result;
  try {
    result = await signupBuyer({
      ports: publicAuthPorts(),
      body,
      ip,
      userAgent,
      sameOrigin: isSameOriginRequest(request),
    });
  } catch (error) {
    console.error("[auth/signup] error", error instanceof Error ? error.message : error);
    return jsonNoStore({ error: "Could not create the account." }, { status: 500 });
  }

  if (result.setSession) {
    const store = await cookies();
    store.set(publicCookieName(), result.setSession.token, publicCookieOptions(result.setSession.expiresAt));
  }

  // Email delivery must never roll back a successfully created account/session.
  const fields = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const next = typeof fields.next === "string" ? safeReturnPath(fields.next) : null;
  if (result.body.created === true && result.setSession && next) {
    const destination = new URL(next, "https://hamloprod.org");
    if (sectionForLocation(destination.pathname, destination.search) === "vst") {
      try {
        const session = await validatePublicSessionToken(result.setSession.token);
        if (session) {
          const verification = await requestEmailVerification({ userId: session.userId, ip: ip ?? "unknown", locale: fields.locale === "ru" ? "ru" : "en" });
          result.body.verificationEmailSent = verification.status === "sent";
        }
      } catch { result.body.verificationEmailSent = false; }
    }
  }

  const response = jsonNoStore(result.body, { status: result.status });
  if (result.status === 429 && typeof result.body.retryAfterSeconds === "number") {
    response.headers.set("Retry-After", String(result.body.retryAfterSeconds));
  }
  return response;
}
