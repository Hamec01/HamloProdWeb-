"use client";
import { useState } from "react";
import { checkoutSecondaryClass } from "./checkout-layout";
import type { Locale } from "@/lib/i18n";

export function BeatReservation({ orderId, locale, reservationExpiresAt, reservationIsOurs }: { orderId: string; locale: Locale; reservationExpiresAt: string | null; reservationIsOurs: boolean }) {
  const ru = locale === "ru";
  const [expiresAt, setExpiresAt] = useState(reservationIsOurs ? reservationExpiresAt : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function reserve() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/orders/${orderId}/reservation`, { method: "POST" });
      const result = await response.json() as { expiresAt?: string; error?: string };
      if (!response.ok || !result.expiresAt) throw Error(result.error || (ru ? "Не удалось забронировать бит." : "Could not reserve this beat."));
      setExpiresAt(result.expiresAt);
    } catch (error) { setError(error instanceof Error ? error.message : ru ? "Нет связи с сервером. Повторите попытку." : "Could not reach the server. Please retry."); }
    finally { setBusy(false); }
  }
  return (
    <section className="space-y-3 rounded-xl border border-stone-600 p-5">
      <h2 className="text-xl">{ru ? "Оплатите позже?" : "Paying later?"}</h2>
      <p className="text-sm leading-6 text-stone-300">{ru ? "Забронируйте бит на 7 дней: в это время другой покупатель не сможет его купить. Бронь бесплатная; это ещё не покупка." : "Reserve the beat for 7 days so another buyer cannot purchase it. The reservation is free and does not complete the purchase."}</p>
      {expiresAt ? <p data-reservation-confirmed role="status" className="rounded-lg border border-amber-600 bg-amber-950/40 p-4 text-base leading-7 text-amber-100">{ru ? "Бит забронирован за вами до" : "The beat is reserved for you until"} {new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Helsinki" }).format(new Date(expiresAt))} ({ru ? "Хельсинки" : "Helsinki"}).</p> : <button type="button" onClick={() => void reserve()} disabled={busy || Boolean(reservationExpiresAt && !reservationIsOurs)} className={checkoutSecondaryClass}>{busy ? (ru ? "Бронируем…" : "Reserving…") : ru ? "Оплачу позже — забронировать" : "Pay later — reserve this beat"}</button>}
      {reservationExpiresAt && !reservationIsOurs ? <p role="status" className="text-sm text-amber-200">{ru ? "Бит сейчас забронирован по другой заявке. Напишите продавцу." : "The beat is reserved for another request. Please message the producer."}</p> : null}
      {error ? <p role="alert" className="text-base text-red-300">{error}</p> : null}
    </section>
  );
}
