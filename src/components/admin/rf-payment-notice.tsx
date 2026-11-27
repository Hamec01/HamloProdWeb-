"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
export function RfPaymentNotice() {
  const path = usePathname();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (path === "/admin/login") return;
    const c = new AbortController();
    let running = false;
    async function refresh() {
      if (running || document.visibilityState !== "visible") return;
      running = true;
      try {
        const r = await fetch("/api/admin/licenses/ru-payment-status", {
          cache: "no-store",
          signal: c.signal,
        });
        if (r.ok) setCount((await r.json()).count);
      } catch {
        /* Keep the last count during a temporary connection failure. */
      } finally {
        running = false;
      }
    }
    void refresh();
    const t = setInterval(() => void refresh(), 15000);
    return () => {
      c.abort();
      clearInterval(t);
    };
  }, [path]);
  return count > 0 ? (
    <Link
      href="/admin/licenses"
      role="status"
      className="min-w-0 break-words border border-amber-700 bg-amber-950/30 px-4 py-3 text-sm text-amber-100"
    >
      Оплата РФ · на проверке: {count}
    </Link>
  ) : null;
}
