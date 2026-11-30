type CachedStreamUrl = {
  url: string;
  expiresAtMs: number;
};

// Signed URLs from /api/tracks/[id]/stream live for 15 minutes (900s).
// Keep a safety margin so we never hand <audio> a URL that is about to expire.
const DEFAULT_TTL_MS = 12 * 60 * 1000;
const EXPIRY_SAFETY_BUFFER_MS = 60 * 1000;

const urlCache = new Map<string, CachedStreamUrl>();
const inflightRequests = new Map<string, Promise<string>>();

export function invalidateTrackStreamUrl(trackId: string): void {
  urlCache.delete(trackId);
}

export async function fetchTrackStreamUrl(
  trackId: string,
  options?: { forceRefresh?: boolean },
): Promise<string> {
  const forceRefresh = options?.forceRefresh ?? false;
  const now = Date.now();

  if (forceRefresh) {
    urlCache.delete(trackId);
  } else {
    const cached = urlCache.get(trackId);
    if (cached && cached.expiresAtMs > now) {
      return cached.url;
    }

    const inflight = inflightRequests.get(trackId);
    if (inflight) {
      return inflight;
    }
  }

  const request = (async () => {
    try {
      const response = await fetch(`/api/tracks/${trackId}/stream`, {
        cache: "no-store",
      });
      if (!response.ok) {
        return "";
      }

      const data = (await response.json()) as { url?: string; expiresAt?: string };
      const url = data.url ?? "";
      if (!url) {
        return "";
      }

      const parsedExpiry = data.expiresAt ? Date.parse(data.expiresAt) : Number.NaN;
      const expiresAtMs = Number.isFinite(parsedExpiry)
        ? parsedExpiry - EXPIRY_SAFETY_BUFFER_MS
        : Date.now() + DEFAULT_TTL_MS;

      if (expiresAtMs > Date.now()) {
        urlCache.set(trackId, { url, expiresAtMs });
      }

      return url;
    } catch {
      return "";
    } finally {
      inflightRequests.delete(trackId);
    }
  })();

  inflightRequests.set(trackId, request);
  return request;
}
