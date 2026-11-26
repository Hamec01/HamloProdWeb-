"use client";

import { useState } from "react";
import styles from "./account.module.css";

export function HpdgLicenseActions({ licenseKey, locale }: { licenseKey: string; locale: "ru" | "en" }) {
  const ru = locale === "ru";
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <div className={styles.licenseActions}>
    <code className={styles.licenseKey}>{licenseKey}</code>
    <button type="button" className={styles.link} onClick={async () => {
      try { await navigator.clipboard.writeText(licenseKey); setMessage(ru ? "Ключ скопирован." : "Key copied."); }
      catch { setMessage(ru ? "Выдели и скопируй ключ вручную." : "Select and copy the key manually."); }
    }}>{ru ? "Скопировать ключ" : "Copy key"}</button>
    <button type="button" className={`${styles.link} ${styles.primary}`} disabled={busy} onClick={async () => {
      setBusy(true); setMessage("");
      try {
        const response = await fetch("/api/hpdg/account-download", { method: "POST" });
        const result = await response.json();
        if (response.ok && typeof result.url === "string") { window.location.assign(result.url); return; }
        setMessage(response.status === 429
          ? (ru ? "Лимит скачиваний исчерпан. Попробуй позже." : "Download limit reached. Please try later.")
          : response.status === 401
            ? (ru ? "Войди в аккаунт заново." : "Please sign in again.")
            : response.status === 403
              ? (ru ? "Доступ изменился. Обнови страницу или напиши в поддержку." : "Your access has changed. Refresh the page or contact support.")
              : (ru ? "Скачивание временно недоступно. Попробуй позже." : "Download is temporarily unavailable. Please try later."));
      } catch { setMessage(ru ? "Нет соединения. Попробуй ещё раз." : "Connection failed. Please try again."); }
      finally { setBusy(false); }
    }}>{busy ? (ru ? "Подготовка…" : "Preparing…") : (ru ? "Скачать HPDG" : "Download HPDG")}</button>
    <p role="status" aria-live="polite">{message}</p>
  </div>;
}
