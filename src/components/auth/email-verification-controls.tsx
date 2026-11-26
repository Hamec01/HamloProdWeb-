"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./account.module.css";

export function EmailVerificationControls({ locale, initiallySent = false }: { locale: "ru" | "en"; initiallySent?: boolean }) {
  const ru = locale === "ru";
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initiallySent ? (ru ? "Письмо отправлено. Проверь входящие и спам." : "Email sent. Check your inbox and spam folder.") : "");
  return <div>
    <button type="button" className={styles.link} disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        const response = await fetch("/api/auth/email-verification", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale }),
        });
        const result = await response.json();
        if (response.ok && result.status === "already_verified") { router.refresh(); return; }
        setMessage(response.ok
          ? (ru ? "Письмо отправлено. Проверь входящие и спам." : "Email sent. Check your inbox and spam folder.")
          : response.status === 429
            ? (ru ? `Повтори через ${result.retryAfterSeconds} сек.` : `Try again in ${result.retryAfterSeconds} seconds.`)
            : (ru ? "Не удалось отправить письмо. Попробуй позже." : "Could not send the email. Please try later."));
      } catch { setMessage(ru ? "Нет соединения. Попробуй ещё раз." : "Connection failed. Please try again."); }
      finally { setBusy(false); }
    }}>{busy ? (ru ? "Отправка…" : "Sending…") : (ru ? "Отправить подтверждение" : "Send confirmation email")}</button>
    <p role="status" aria-live="polite">{message}</p>
  </div>;
}
