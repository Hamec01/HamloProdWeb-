"use client";
import { useRef, useState } from "react";
export function ReceiptEmailButton({ orderId, initialStatus, initialSentAt }: { orderId: string; initialStatus?: string | null; initialSentAt?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(initialStatus);
  const [sentAt, setSentAt] = useState(initialSentAt);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  async function send() {
    if (busy) return;
    setBusy(true); setError("");
    requestId.current ??= crypto.randomUUID();
    try {
      const response = await fetch(`/api/admin/licenses/${orderId}/email`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: requestId.current }) });
      const result = await response.json() as { status?: string; error?: string; errorCode?: string };
      if (!response.ok || result.status !== "sent") {
        if (result.errorCode === "DELIVERY_REVIEW_REQUIRED") requestId.current = null;
        throw Error(result.error || "Письмо ещё не отправлено. Повторите попытку позже.");
      }
      setStatus("sent"); setSentAt(new Date().toISOString()); requestId.current = null;
    } catch (error) { setError(error instanceof Error ? error.message : "Не удалось связаться с сервером."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4 space-y-2 text-xs">
    <button type="button" disabled={busy} onClick={() => void send()} className="text-left text-amber-200 underline disabled:opacity-50">{busy ? "Отправляем письмо…" : status === "sent" ? "Отправить письмо повторно" : "Отправить PDF и ссылку на почту"}</button>
    {status === "sent" ? <p role="status" className="text-stone-300">Письмо отправлено{sentAt ? ` · ${new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" }).format(new Date(sentAt))}` : ""}</p> : status === "failed" ? <p className="text-amber-200">Письмо не отправлено</p> : null}
    {error ? <p role="alert" className="max-w-xs text-red-300">{error}</p> : null}
  </div>;
}
