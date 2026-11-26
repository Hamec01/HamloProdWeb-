"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  blankContact,
  type ContactData,
} from "@/lib/contracts/workspace-schema";
import s from "./workspace.module.css";
type Contact = Omit<ContactData, "email"> & {
  id: string;
  email: string | null;
  userId: string | null;
};
export function CustomerManager() {
  const [q, setQ] = useState(""),
    [rows, setRows] = useState<Contact[]>([]),
    [refresh, setRefresh] = useState(0),
    [data, setData] = useState<ContactData>({ ...blankContact }),
    [id, setId] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const c = new AbortController();
    const t = setTimeout(() => {
      void fetch(`/api/admin/contract-contacts?q=${encodeURIComponent(q)}`, {
        signal: c.signal,
        cache: "no-store",
      })
        .then(async (r) => {
          if (!r.ok) throw Error("Не удалось загрузить покупателей");
          setRows((await r.json()).contacts);
        })
        .catch((e) => {
          if (!c.signal.aborted) setError(e.message);
        });
    }, 150);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q, refresh]);
  function edit(c?: Contact) {
    setId(c?.id || null);
    setData(
      Object.fromEntries(
        Object.keys(blankContact).map((k) => [
          k,
          c?.[k as keyof ContactData] || "",
        ]),
      ) as ContactData,
    );
    setError("");
    modal.current?.showModal();
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        `/api/admin/contract-contacts${id ? `/${id}` : ""}`,
        {
          method: id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      modal.current?.close();
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка сохранения");
    } finally {
      setBusy(false);
    }
  }
  async function archive() {
    if (!id) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/contract-contacts/${id}`, {
        method: "DELETE",
      });
      if (!r.ok) throw Error("Не удалось убрать карточку");
      modal.current?.close();
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.workspace}>
      <header className={s.header}>
        <div>
          <h1>Покупатели</h1>
          <p className={s.muted}>
            Карточки для ручных договоров. Регистрации и пароля для карточки не
            требуется.
          </p>
        </div>
        <nav className={s.toolbar}>
          <button className={s.primary} onClick={() => edit()}>
            + Добавить покупателя
          </button>
          <Link className={s.button} href="/admin/contracts/new">
            Новый договор
          </Link>
          <Link className={s.button} href="/admin/users">
            Аккаунты / переписка / поинты
          </Link>
        </nav>
      </header>
      <input
        aria-label="Поиск покупателей"
        className={s.search}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Имя, псевдоним, email или город…"
      />
      {error && !modal.current?.open ? (
        <p role="alert" className={s.error}>
          {error}
        </p>
      ) : null}
      <div className={`${s.list} mt-6`}>
        {rows.map((c) => (
          <article key={c.id} className={s.row}>
            <div>
              <p>
                {c.fullName} · {c.stageName}
              </p>
              <p className={s.muted}>
                {c.country}, {c.city} · {c.email || "Email не указан"}
              </p>
              {c.userId ? (
                <Link href={`/admin/users/${c.userId}`} className={s.muted}>
                  Привязан зарегистрированный аккаунт ↗
                </Link>
              ) : null}
            </div>
            <button onClick={() => edit(c)}>Открыть карточку</button>
          </article>
        ))}
      </div>
      <p className={s.muted}>
        Показано до 30 совпадений. Используй поиск, чтобы найти нужного
        покупателя.
      </p>
      <dialog ref={modal} className={s.dialog}>
        <h2>{id ? "Карточка покупателя" : "Новый покупатель"}</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={busy}>
            <div className={s.grid}>
              {(
                Object.entries({
                  fullName: "Имя и фамилия *",
                  stageName: "Псевдоним",
                  country: "Страна",
                  city: "Город",
                  address: "Полный адрес",
                  phone: "Телефон",
                  email: "Email (можно оставить пустым)",
                  notes: "Внутренние заметки",
                }) as [keyof ContactData, string][]
              ).map(([key, label]) => (
                <label className={s.field} key={key}>
                  {label}
                  {key === "notes" ? (
                    <textarea
                      value={data[key]}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [key]: e.target.value }))
                      }
                    />
                  ) : (
                    <input
                      required={key === "fullName"}
                      type={key === "email" ? "email" : "text"}
                      value={data[key]}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [key]: e.target.value }))
                      }
                    />
                  )}
                </label>
              ))}
            </div>
            <p className={`${s.muted} my-4`}>
              Email связывает карточку только с подтверждённым аккаунтом.
              Внутренние заметки не включаются в PDF.
            </p>
            {error ? (
              <p role="alert" className={s.error}>
                {error}
              </p>
            ) : null}
            <div className={s.toolbar}>
              <button type="button" onClick={() => modal.current?.close()}>
                Закрыть
              </button>
              {id ? (
                <button type="button" onClick={() => void archive()}>
                  Убрать из списка
                </button>
              ) : null}
              <button className={s.primary}>Сохранить</button>
            </div>
          </fieldset>
        </form>
      </dialog>
    </div>
  );
}
