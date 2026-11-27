"use client";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
export function BeatRuPaymentForm({ beatId }: { beatId: string }) {
  const id = useId(),
    router = useRouter();
  const [url, setUrl] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    void fetch(`/api/admin/beats/${beatId}/ru-payment`, {
      signal: c.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        if (!r.ok) throw Error("Не удалось загрузить ссылку оплаты");
        setUrl((await r.json()).url);
        setLoading(false);
      })
      .catch((e) => {
        if (!c.signal.aborted) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => c.abort();
  }, [beatId]);
  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const r = await fetch(`/api/admin/beats/${beatId}/ru-payment`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setSaved(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить ссылку");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="case-panel space-y-4 p-5">
      <h2 className="text-2xl">Оплата РФ / ЮMoney</h2>
      <p className="text-sm leading-6 text-stone-300">
        Ссылка на оплату именно этого бита. Покупатель сначала заполнит данные
        для лицензии и примет договор, затем сможет открыть оплату. В админке
        появится отметка о переходе. После проверки денег в ЮMoney подтверди
        оплату вручную.
      </p>
      <label htmlFor={id} className="block text-sm">
        Ссылка для оплаты РФ
      </label>
      <input
        id={id}
        data-ru-payment-url
        type="url"
        maxLength={4000}
        placeholder="https://yoomoney.ru/…"
        value={url}
        disabled={loading || busy}
        onChange={(e) => {
          setUrl(e.target.value);
          setSaved(false);
        }}
        className="w-full min-w-0 border border-stone-600 bg-black/40 px-3 py-3 text-base"
      />
      <p className="text-xs leading-5 text-stone-400">
        Укажи ссылку с правильной суммой в рублях. Это ссылка на оплату, файл
        бита прикрепляется отдельно выше. Пустое поле отключает оплату по
        ссылке. Изменение ссылки не меняет уже открытые платежи: покупатель
        увидит просьбу связаться с тобой.
      </p>
      <button
        type="button"
        disabled={loading || busy}
        onClick={() => void save()}
        className="border border-amber-700 px-4 py-3 text-sm disabled:opacity-50"
      >
        {loading
          ? "Загрузка…"
          : busy
            ? "Сохраняем…"
            : "Сохранить ссылку оплаты РФ"}
      </button>
      {saved ? (
        <p role="status" className="text-sm text-amber-200">
          Ссылка оплаты сохранена.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </section>
  );
}
