import { getPublicSessionState } from "@/lib/auth/public-session";
import { isSameOriginRequest } from "@/lib/auth/origin";
import { clientIp } from "@/lib/auth/request";
import { jsonNoStore } from "@/lib/auth/response";
import { getHpdgAccountAccess } from "@/lib/hpdg/account-access";
import { handleDownloadRequest } from "@/lib/hpdg/download-service";
import { postgresDownloadPorts } from "@/lib/hpdg/postgres";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonNoStore({ error: "forbidden" }, { status: 403 });
  const session = await getPublicSessionState();
  if (!session.userId) return jsonNoStore({ error: "unauthenticated" }, { status: 401 });
  try {
    const access = await getHpdgAccountAccess(session.userId);
    if (!("key" in access)) return jsonNoStore({ error: access.status }, { status: 403 });
    const result = await handleDownloadRequest({ licenseKey: access.key }, {
      ip: clientIp(request), country: request.headers.get("x-vercel-ip-country")?.slice(0, 8) || null,
    }, postgresDownloadPorts);
    return jsonNoStore(result.body, { status: result.status });
  } catch {
    return jsonNoStore({ error: "server_error" }, { status: 503 });
  }
}
