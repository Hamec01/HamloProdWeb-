"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { AccountSummary } from "@/lib/account/summary";
import type { Locale } from "@/lib/i18n";
import { sectionHome, type SiteSection } from "@/lib/navigation/sections";

/** One summary poll shared by the desktop menu and the mobile account panel. */
export function usePublicAccount(email: string | null, locale: Locale, section: SiteSection | null) {
  const router = useRouter();
  const ru = locale === "ru";
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!email) return;
    try {
      const response = await fetch("/api/account/summary", { cache: "no-store", signal });
      if (!response.ok) throw Error("SUMMARY_UNAVAILABLE");
      const result = await response.json() as AccountSummary;
      if (!signal?.aborted) { setSummary(result); setError(""); }
    } catch { if (!signal?.aborted) setError(ru ? "Не удалось обновить данные. Откройте кабинет ещё раз." : "Could not refresh your account. Reopen it to retry."); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [email, ru]);
  useEffect(() => {
    if (!email) return;
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(controller.signal); }, 45000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [email, refresh]);
  async function logout() {
    if (loggingOut) return false;
    setLoggingOut(true); setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      if (!response.ok) throw Error("LOGOUT_FAILED");
      router.push(sectionHome(section ?? "beats", locale)); router.refresh();
      return true;
    } catch { setError(ru ? "Не удалось выйти. Повторите попытку." : "Could not sign out. Try again."); return false; }
    finally { setLoggingOut(false); }
  }
  return { summary, loading, error, loggingOut, refresh, logout };
}
export type PublicAccount = ReturnType<typeof usePublicAccount>;
