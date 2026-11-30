"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import styles from "./account.module.css";

export function CancelRequestButton({
  orderId,
  locale,
}: {
  orderId: string;
  locale: Locale;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ru = locale === "ru";

  async function handleCancel() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/${orderId}/cancel`, {
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) {
        setError(
          payload?.error ||
            (ru
              ? "Не удалось отозвать заявку."
              : "Could not cancel the request."),
        );
        setConfirming(false);
        return;
      }
      router.refresh();
    } catch {
      setError(
        ru ? "Не удалось связаться с сервером." : "Could not reach the server.",
      );
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  if (confirming) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`${styles.link} border-red-700/80 text-red-300 hover:bg-red-950/50`}
          disabled={busy}
          onClick={() => void handleCancel()}
        >
          {busy
            ? ru
              ? "Отзываем…"
              : "Cancelling…"
            : ru
              ? "Подтвердить отзыв"
              : "Confirm cancel"}
        </button>
        <button
          type="button"
          className={styles.link}
          disabled={busy}
          onClick={() => {
            setConfirming(false);
            setError("");
          }}
        >
          {ru ? "Оставить" : "Keep"}
        </button>
        {error ? (
          <p role="alert" className="w-full text-xs text-red-300">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`${styles.link} text-stone-300 hover:border-red-700/70 hover:text-red-200`}
        disabled={busy}
        onClick={() => {
          setError("");
          setConfirming(true);
        }}
      >
        <X size={15} aria-hidden="true" />
        {ru ? "Отозвать" : "Cancel request"}
      </button>
      {error ? (
        <p role="alert" className="w-full text-xs text-red-300">
          {error}
        </p>
      ) : null}
    </>
  );
}
