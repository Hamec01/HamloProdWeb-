import type { Locale } from "@/lib/i18n";

export const SECTION_COOKIE = "hp_section";
export type SiteSection = "beats" | "vst" | "music";
export function parseSection(value: string | null | undefined): SiteSection | null {
  return value === "beats" || value === "vst" || value === "music" ? value : null;
}
export function sectionHome(section: SiteSection, locale: Locale) {
  return section === "beats" ? "/beats" : `/${locale}/${section === "music" ? "ham" : "vst"}`;
}
/** Public same-origin destinations only: prevent external redirects and auth loops. */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (!value || value.length > 4000 || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(value)) return null;
  try {
    const url = new URL(value, "https://hamloprod.invalid");
    const path = decodeURIComponent(url.pathname);
    if (url.origin !== "https://hamloprod.invalid" || path.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(path)) return null;
    if (!/^\/(?:(?:ru|en)(?:\/(?:beats|vst|ham|artists|tracks)(?:\/|$)|$)|(?:beats|checkout|orders|profile|tracks|artists)(?:\/|$)|hpdg\/download(?:\/|$)|auth\/verify-email$|$)/.test(path)) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return null; }
}
export function sectionForLocation(pathname: string, search = ""): SiteSection | null {
  const path = pathname.replace(/^\/(ru|en)(?=\/|$)/, "");
  if (/^\/(beats|checkout|orders)(\/|$)/.test(path)) return "beats";
  if (path === "/auth/verify-email") return "vst";
  if (/^\/vst(\/|$)/.test(path) || /^\/hpdg\/download(\/|$)/.test(path)) return "vst";
  if (/^\/(ham|tracks|artists)(\/|$)/.test(path)) return "music";
  const query = new URLSearchParams(search);
  if (path === "/profile") {
    if (query.get("tab") === "vst") return "vst";
    if (["purchases", "requests", "points", "details"].includes(query.get("tab") || "")) return "beats";
  }
  if (path === "/auth") {
    const next = safeReturnPath(query.get("next"));
    if (next) { const url = new URL(next, "https://hamloprod.invalid"); return sectionForLocation(url.pathname, url.search); }
  }
  return null;
}
export function authReturnPath(next: string | null | undefined, remembered: SiteSection | null, locale: Locale) {
  return safeReturnPath(next) ?? sectionHome(remembered ?? "beats", locale);
}
export function authHref(path: string, fallback = "/beats") {
  return `/auth?next=${encodeURIComponent(safeReturnPath(path) ?? fallback)}`;
}
/** Click handlers preserve filters and anchors as well as the current page. */
export function currentAuthHref() {
  return authHref(`${window.location.pathname}${window.location.search}${window.location.hash}`);
}
