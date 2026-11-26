"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EmailVerificationControls } from "./email-verification-controls";
import styles from "./account.module.css";

export function ConfirmEmailForm({ authenticated, email, locale }: { authenticated: boolean; email: string | null; locale: "ru" | "en" }) {
  const ru = locale === "ru";
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const candidate = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    setToken(/^[a-f0-9]{64}$/.test(candidate) ? candidate : "");
  }, []);
  const returnPath = `/auth/verify-email?lang=${locale}`;
  return <section className="case-panel mx-auto w-full min-w-0 max-w-xl break-words space-y-5 p-6">
    <h1 className="text-2xl">{ru ? "Подтверждение почты" : "Confirm your email"}</h1>
    {authenticated ? <>
      <p>{ru ? `Подтверди адрес ${email}, чтобы открыть свои покупки HPDG.` : `Confirm ${email} to access your HPDG purchases.`}</p>
      <button type="button" disabled={busy || !token} className={`${styles.link} ${styles.primary}`} onClick={async () => {
        setBusy(true); setError("");
        try {
          const response = await fetch("/api/auth/email-verification/confirm", {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
          });
          if (response.ok) {
            window.location.replace("/profile?tab=vst"); return;
          }
          setError(response.status === 400
            ? (ru ? "Ссылка недействительна, уже использована или истекла. Войди в аккаунт с почтой покупки или запроси новое письмо." : "This link is invalid, used or expired. Sign in with your purchase email or request a new email.")
            : (ru ? "Не удалось подтвердить почту. Попробуй ещё раз." : "Could not confirm your email. Please try again."));
        } catch { setError(ru ? "Нет соединения. Попробуй ещё раз." : "Connection failed. Please try again."); }
        finally { setBusy(false); }
      }}>{busy ? (ru ? "Подтверждение…" : "Confirming…") : (ru ? "Подтвердить почту" : "Confirm email")}</button>
      <p role="status">{error || (!token ? (ru ? "В ссылке нет кода подтверждения. Запроси новое письмо." : "The link has no confirmation code. Request a new email.") : "")}</p>
      <EmailVerificationControls locale={locale} />
    </> : <>
      <p>{ru ? "Войди в аккаунт с почтой, на которую пришло письмо, затем подтверди адрес." : "Sign in with the email that received this message, then confirm your address."}</p>
      <a className={styles.link} href={`/auth?next=${encodeURIComponent(returnPath)}#token=${encodeURIComponent(token)}`}>{ru ? "Войти" : "Sign in"}</a>
    </>}
    <Link className={styles.link} href="/profile?tab=vst">{ru ? "Мои плагины" : "My plugins"}</Link>
  </section>;
}
