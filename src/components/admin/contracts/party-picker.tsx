"use client";
import { useEffect, useState } from "react";
import {
  blankContact,
  type ContactData,
} from "@/lib/contracts/workspace-schema";
import s from "./workspace.module.css";
export type PartyContact = ContactData & { id: string; userId: string | null };
type Account = {
  id: string;
  email: string;
  displayName: string | null;
  licenseProfile: null | {
    fullName: string;
    stageName: string | null;
    country: string;
    city: string | null;
    phone: string | null;
  };
};
export function PartyPicker({
  onSelect,
}: {
  onSelect: (
    buyer: ContactData,
    contactId: string | null,
    userId: string | null,
  ) => void;
}) {
  const [q, setQ] = useState(""),
    [contacts, setContacts] = useState<PartyContact[]>([]),
    [users, setUsers] = useState<Account[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    const t = setTimeout(() => {
      void fetch(`/api/admin/contract-contacts?q=${encodeURIComponent(q)}`, {
        signal: c.signal,
      })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const d = await r.json();
          setContacts(
            d.contacts.map((v: PartyContact) => ({
              ...v,
              email: v.email || "",
            })),
          );
          setUsers(d.users);
          setError("");
        })
        .catch(() => {
          if (!c.signal.aborted) setError("Не удалось найти покупателей");
        });
    }, 200);
    return () => {
      clearTimeout(t);
      c.abort();
    };
  }, [q]);
  return (
    <div className={s.wide}>
      <label className={s.field}>
        Покупатель из базы или зарегистрированный аккаунт
        <input
          placeholder="Имя, псевдоним, email или город"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <div className={s.results}>
        {contacts.map((c) => (
          <button
            type="button"
            key={c.id}
            onClick={() =>
              onSelect(
                Object.fromEntries(
                  Object.keys(blankContact).map((k) => [
                    k,
                    c[k as keyof ContactData] || "",
                  ]),
                ) as ContactData,
                c.id,
                c.userId,
              )
            }
          >
            <span>
              {c.fullName} · {c.stageName}
            </span>
            <small>{c.email || "Без email"} · Карточка покупателя</small>
          </button>
        ))}
        {users.map((u) => (
          <button
            type="button"
            key={u.id}
            onClick={() =>
              onSelect(
                {
                  ...blankContact,
                  fullName: u.licenseProfile?.fullName || "",
                  stageName: u.licenseProfile?.stageName || u.displayName || "",
                  email: u.email,
                  country: u.licenseProfile?.country || "",
                  city: u.licenseProfile?.city || "",
                  phone: u.licenseProfile?.phone || "",
                },
                null,
                u.id,
              )
            }
          >
            <span>{u.displayName || u.email}</span>
            <small>{u.email} · Аккаунт</small>
          </button>
        ))}
      </div>
      {error ? <p role="alert">{error}</p> : null}
      <p className={s.muted}>
        Выбор заполнит поля ниже. Можно оформить договор без аккаунта и email.
        Поинты получает только привязанный аккаунт.
      </p>
    </div>
  );
}
