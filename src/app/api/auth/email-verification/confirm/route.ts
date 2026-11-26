import { getPublicSessionState } from "@/lib/auth/public-session";
import { isSameOriginRequest } from "@/lib/auth/origin";
import { jsonNoStore } from "@/lib/auth/response";
import { confirmEmailVerification } from "@/lib/auth/email-verification";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonNoStore({ error: "forbidden" }, { status: 403 });
  const session = await getPublicSessionState();
  if (!session.userId) return jsonNoStore({ error: "unauthenticated" }, { status: 401 });
  const body = await request.json().catch(() => null);
  try {
    const confirmed = await confirmEmailVerification(session.userId, body?.token);
    return jsonNoStore(confirmed ? { ok: true } : { error: "invalid_token" }, { status: confirmed ? 200 : 400 });
  } catch {
    return jsonNoStore({ error: "server_error" }, { status: 503 });
  }
}
