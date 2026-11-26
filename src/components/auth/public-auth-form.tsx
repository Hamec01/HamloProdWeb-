"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { type Locale } from "@/lib/i18n";
import { authReturnPath, type SiteSection } from "@/lib/navigation/sections";

export function PublicAuthForm({
  isAuthenticated,
  email,
  locale,
  rememberedSection,
}: {
  isAuthenticated: boolean;
  email: string | null;
  locale: Locale;
  rememberedSection: SiteSection | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = authReturnPath(searchParams.get("next"), rememberedSection, locale);
  const [mode, setMode] = useState<"login" | "signup">(searchParams.get("mode") === "signup" ? "signup" : "login");
  const [formState, setFormState] = useState({ email: "", password: "" });
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const copy =
    locale === "ru"
      ? {
          heading: "Вход / Регистрация",
          note: "Один аккаунт для битов, VST и музыки. После входа ты вернёшься на исходную страницу.",
          alreadyIn: `Вход уже выполнен как ${email}.`,
          login: "Вход",
          signUp: "Регистрация",
          password: "Пароль",
          submitting: "Отправка",
          createAccount: "Создать аккаунт",
          authFailed: "Ошибка авторизации.",
          tooMany: "Слишком много попыток. Попробуй позже.",
          googleNote:
            "Вход через Google временно недоступен. Если ты регистрировался через Google — напиши в поддержку, доступ восстановят вручную.",
        }
      : {
          heading: "Sign in / Register",
          note: "One account for beats, VST and music. After signing in, you will return to your original page.",
          alreadyIn: `You are already signed in as ${email}.`,
          login: "Login",
          signUp: "Sign Up",
          password: "Password",
          submitting: "Submitting",
          createAccount: "Create Account",
          authFailed: "Auth failed.",
          tooMany: "Too many attempts. Try again later.",
          googleNote:
            "Google sign-in is temporarily unavailable. If you registered with Google, contact support to restore access manually.",
        };

  return (
    <section className="case-panel mx-auto w-full min-w-0 max-w-xl space-y-6 p-6">
      <div>
        <p className="text-xs uppercase tracking-[0.24em] text-[var(--color-paper-400)]">HamloProd</p>
        <h1 className="mt-2 break-words font-sans text-3xl uppercase tracking-[0.06em] sm:text-5xl">{copy.heading}</h1>
        <p className="mt-4 text-sm leading-7 text-[var(--color-paper-200)]">{copy.note}</p>
      </div>

      {isAuthenticated ? (
        <div className="border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] p-4 text-sm text-[var(--color-paper-200)]">
          {copy.alreadyIn}
          <Link href={nextPath} className="mt-4 block text-amber-200 underline">{locale === "ru" ? "Продолжить" : "Continue"}</Link>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            setIsSubmitting(true);
            setStatusMessage(null);

            try {
              const response = await fetch(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ email: formState.email, password: formState.password, next: nextPath, locale }),
              });

              if (response.ok) {
                const result = await response.json();
                const destination = new URL(nextPath, window.location.origin);
                if (destination.pathname === "/auth/verify-email" && /^#token=[a-f0-9]{64}$/.test(window.location.hash)) {
                  destination.hash = window.location.hash;
                }
                // Use a fresh document for the confirmation handoff. Client-router
                // refreshes can preserve/append the previous fragment during login.
                if (destination.pathname === "/auth/verify-email") {
                  window.location.assign(`${destination.pathname}${destination.search}${destination.hash}`);
                  return;
                }
                if (result.verificationEmailSent && destination.pathname === "/profile") destination.searchParams.set("verification", "sent");
                router.push(`${destination.pathname}${destination.search}${destination.hash}`);
                router.refresh();
                return;
              }

              const data = (await response.json().catch(() => null)) as { error?: string } | null;
              setStatusMessage(
                response.status === 429 ? copy.tooMany : data?.error ?? copy.authFailed,
              );
            } catch (error) {
              setStatusMessage(error instanceof Error ? error.message : copy.authFailed);
            } finally {
              setIsSubmitting(false);
            }
          }}
        >
          <div className="flex gap-2">
            <Button type="button" variant={mode === "login" ? "primary" : "ghost"} onClick={() => setMode("login")}>
              {copy.login}
            </Button>
            <Button type="button" variant={mode === "signup" ? "primary" : "ghost"} onClick={() => setMode("signup")}>
              {copy.signUp}
            </Button>
          </div>

          <label className="block space-y-2 text-sm uppercase tracking-[0.16em] text-[var(--color-paper-200)]">
            <span>Email</span>
            <input
              type="email"
              value={formState.email}
              onChange={(event) => setFormState((current) => ({ ...current, email: event.target.value }))}
              className="w-full border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] px-4 py-3"
              autoComplete="email"
              required
            />
          </label>

          <label className="block space-y-2 text-sm uppercase tracking-[0.16em] text-[var(--color-paper-200)]">
            <span>{copy.password}</span>
            <input
              type="password"
              value={formState.password}
              onChange={(event) => setFormState((current) => ({ ...current, password: event.target.value }))}
              className="w-full border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] px-4 py-3"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={mode === "signup" ? 8 : undefined}
              required
            />
          </label>

          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? copy.submitting : mode === "login" ? copy.login : copy.createAccount}
          </Button>

          <p className="text-xs leading-6 text-[var(--color-paper-400)]">{copy.googleNote}</p>

          {statusMessage ? (
            <div className="border border-[var(--color-line)] bg-[rgba(255,255,255,0.03)] p-4 text-sm text-[var(--color-paper-200)]">
              {statusMessage}
            </div>
          ) : null}
        </form>
      )}
    </section>
  );
}
