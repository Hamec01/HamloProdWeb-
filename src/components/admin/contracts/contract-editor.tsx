"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  blankContractDraft,
  contractDraftSchema,
  draftIssues,
  type ContractDraftData,
  type ContactData,
} from "@/lib/contracts/workspace-schema";
import { BeatDeliveryForm } from "@/components/admin/beat-delivery-form";
import { PartyPicker } from "./party-picker";
import { SignaturePad } from "./signature-pad";
import s from "./workspace.module.css";
export type WorkspaceBeat = {
  id: string;
  title: string;
  caseNumber: string;
  priceUsd: number;
  priceRub: number;
  status: string;
};
type Saved = { id: string; version: number };
type Initial = Saved & {
  payload: ContractDraftData;
  state: string;
  orderId: string | null;
};
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={s.section}>
      <h2>{title}</h2>
      <div className={s.grid}>{children}</div>
    </section>
  );
}
function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`${s.field} ${wide ? s.wide : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}
function Check({
  children,
  checked,
  onChange,
  disabled = false,
}: {
  children: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`${s.check} ${s.wide}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}
export function ContractEditor({
  beats,
  initial,
}: {
  beats: WorkspaceBeat[];
  initial?: Initial;
}) {
  const [data, setData] = useState<ContractDraftData>(
      () => initial?.payload || blankContractDraft(),
    ),
    [saved, setSaved] = useState<Saved | null>(initial || null),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [search, setSearch] = useState(""),
    [html, setHtml] = useState(""),
    [activated, setActivated] = useState(initial?.state === "activated"),
    [orderId, setOrderId] = useState(initial?.orderId || null);
  const confirm = useRef<HTMLDialogElement>(null),
    preview = useRef<HTMLDialogElement>(null);
  const beat = beats.find((b) => b.id === data.beatId),
    issues = draftIssues(data);
  useEffect(() => {
    if (!dirty) return;
    const listener = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const navigation = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href);
      if (url.origin === location.origin && url.pathname === location.pathname)
        return;
      if (
        !window.confirm(
          "Есть несохранённые изменения договора. Покинуть форму?",
        )
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", listener);
    document.addEventListener("click", navigation, true);
    return () => {
      window.removeEventListener("beforeunload", listener);
      document.removeEventListener("click", navigation, true);
    };
  }, [dirty]);
  function update<K extends keyof ContractDraftData>(
    key: K,
    value: ContractDraftData[K],
  ) {
    setData((d) => ({ ...d, [key]: value }));
    setDirty(true);
    setNotice("");
  }
  function party(key: keyof ContactData, value: string) {
    update("buyer", { ...data.buyer, [key]: value });
  }
  const input = (
    key: keyof ContractDraftData,
    label: string,
    type = "text",
  ) => (
    <Field label={label}>
      <input
        type={type}
        value={String(data[key])}
        onChange={(e) => update(key, e.target.value as never)}
      />
    </Field>
  );
  const check = (key: keyof ContractDraftData, label: string) => (
    <Check
      checked={Boolean(data[key])}
      onChange={(v) => update(key, v as never)}
    >
      {label}
    </Check>
  );
  const text = (key: keyof ContractDraftData, label: string) => (
    <Field label={label} wide>
      <textarea
        value={String(data[key])}
        onChange={(e) => update(key, e.target.value as never)}
      />
    </Field>
  );
  async function persist() {
    const parsed = contractDraftSchema.safeParse(data);
    if (!parsed.success)
      throw Error(parsed.error.issues[0]?.message || "Проверьте поля");
    const r = await fetch(
      saved
        ? `/api/admin/contract-drafts/${saved.id}`
        : "/api/admin/contract-drafts",
      {
        method: saved ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          saved
            ? { version: saved.version, payload: parsed.data }
            : parsed.data,
        ),
      },
    );
    const body = await r.json();
    if (!r.ok) throw Error(body.error);
    const next = { id: body.id, version: body.version };
    setSaved(next);
    setDirty(false);
    if (!saved)
      window.history.replaceState(null, "", `/admin/contracts/${next.id}`);
    return next;
  }
  async function action(mode: "save" | "preview" | "pdf" | "activate") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const current =
        mode === "activate" && !dirty && saved ? saved : await persist();
      if (mode === "save") {
        setNotice("Черновик сохранён. Продажа ещё не оформлена.");
        return;
      }
      if (mode === "activate") {
        const r = await fetch(
          `/api/admin/contract-drafts/${current.id}/activate`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              version: current.version,
              confirmSale: true,
            }),
          },
        );
        const result = await r.json();
        if (!r.ok) throw Error(result.error);
        setActivated(true);
        setOrderId(result.orderId);
        setDirty(false);
        confirm.current?.close();
        setNotice(
          result.pdfReady
            ? `Продажа оформлена. Бит SOLD, PDF и файл доступны в заказе.${result.emailStatus === "skipped" ? " Email не указан — письмо не отправлялось." : ""}`
            : "Продажа оформлена, бит SOLD. PDF пока не сформирован: повторите выдачу в истории договоров.",
        );
        return;
      }
      const r = await fetch(
        `/api/admin/contract-drafts/${current.id}/preview${mode === "pdf" ? "?format=pdf" : ""}`,
      );
      if (!r.ok) {
        const result = await r.json();
        throw Error(result.error);
      }
      if (mode === "pdf") {
        const url = URL.createObjectURL(await r.blob());
        const a = document.createElement("a");
        a.href = url;
        a.download = `HamloProd-${current.id}-DRAFT.pdf`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setNotice("Скачан PDF с отметкой ЧЕРНОВИК. Продажа не оформлена.");
      } else {
        setHtml((await r.json()).html);
        preview.current?.showModal();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить договор");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.workspace}>
      <header className={s.header}>
        <div>
          <p className={s.muted}>LICENSEMAKER / EXCLUSIVE SINGLE SALE</p>
          <h1>
            {activated
              ? "Оформленный договор"
              : "Новый договор эксклюзивной продажи"}
          </h1>
          <p className={s.muted}>
            {saved
              ? `HP-${saved.id.toUpperCase()} · Версия ${saved.version}`
              : "Черновик не сохранён"}
            {dirty ? " · Есть изменения" : ""}
          </p>
        </div>
        <nav className={s.toolbar}>
          <Link className={s.button} href="/admin/contracts">
            История договоров
          </Link>
          <Link className={s.button} href="/admin/customers">
            Покупатели
          </Link>
          <Link className={s.button} href="/admin/licenses">
            Продажи / сообщения
          </Link>
        </nav>
      </header>
      {notice ? (
        <p role="status" className={s.notice}>
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className={`${s.notice} ${s.error}`}>
          {error}
        </p>
      ) : null}
      {activated && orderId ? (
        <div className={s.notice}>
          Договор зафиксирован.{" "}
          <Link className={s.button} href={`/orders/${orderId}`}>
            Открыть заказ
          </Link>{" "}
          <a className={s.button} href={`/api/admin/licenses/${orderId}/pdf`}>
            Скачать итоговый PDF
          </a>
        </div>
      ) : null}
      <fieldset
        disabled={busy || activated}
        className={activated ? s.readonly : ""}
      >
        <Section title="1. Договор и продавец">
          {input("contractDate", "Дата договора", "date")}
          {input("signingCity", "Город подписания")}
          <Field label="Порядок языков">
            <select
              value={data.languageOrder}
              onChange={(e) =>
                update(
                  "languageOrder",
                  e.target.value as "en_first" | "ru_first",
                )
              }
            >
              <option value="en_first">English → Русский</option>
              <option value="ru_first">Русский → English</option>
            </select>
          </Field>
          <div className={s.muted}>
            Данные и подпись продавца фиксируются при первом сохранении.{" "}
            <Link
              href="/admin/contracts/seller"
              target="_blank"
              className="underline"
            >
              Настройки продавца ↗
            </Link>
          </div>
        </Section>
        <Section title="2. Выберите бит">
          <Field label="Поиск по названию или CASE" wide>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Начните вводить название…"
            />
          </Field>
          <div className={`${s.results} ${s.wide}`}>
            {beats
              .filter(
                (b) =>
                  (b.status === "available" || b.id === data.beatId) &&
                  `${b.title} ${b.caseNumber}`
                    .toLocaleLowerCase()
                    .includes(search.toLocaleLowerCase()),
              )
              .map((b) => (
                <button
                  type="button"
                  className={b.id === data.beatId ? s.selected : ""}
                  key={b.id}
                  onClick={() => {
                    setData((d) => ({
                      ...d,
                      beatId: b.id,
                      amount:
                        d.currency === "RUB"
                          ? String(b.priceRub)
                          : d.currency === "USD"
                            ? String(b.priceUsd)
                            : "",
                    }));
                    setDirty(true);
                  }}
                >
                  <span>
                    {b.caseNumber} — {b.title}
                  </span>
                  <small>
                    {b.status} · ${b.priceUsd} / {b.priceRub} ₽
                  </small>
                </button>
              ))}
          </div>
          <p className={`${s.wide} ${s.muted}`}>
            {beat
              ? `Выбран: ${beat.caseNumber} — ${beat.title}`
              : "Бит не выбран"}
          </p>
          {input("beatTitleEn", "Название бита на английском (необязательно)")}
          {input("deliveryFormats", "Передаваемые форматы")}
          <Field label="Срок передачи файлов, дней">
            <input
              type="number"
              min="0"
              max="365"
              value={data.deliveryDays}
              onChange={(e) => update("deliveryDays", Number(e.target.value))}
            />
          </Field>
        </Section>
        {data.beatId && !activated ? (
          <BeatDeliveryForm key={data.beatId} beatId={data.beatId} />
        ) : null}
        <Section title="3. Релизы и идентификаторы">
          <Field label="Тип продажи">
            <select
              value={data.licenseKind}
              onChange={(e) =>
                update(
                  "licenseKind",
                  e.target.value as "retained" | "unreleased",
                )
              }
            >
              <option value="retained">
                С сохранением исходного инструментального релиза
              </option>
              <option value="unreleased">Неизданный инструментал</option>
            </select>
          </Field>
          {input("originalIsrc", "ISRC инструментала")}
          {input("originalIswc", "ISWC композиции")}
          {input("youtubeUrl", "YouTube", "url")}
          {input("spotifyUrl", "Spotify", "url")}
          {input("appleMusicUrl", "Apple Music", "url")}
          {text("releases", "Существующие релизы и условия сохранения")}
          {check(
            "retainedConfirmed",
            "Условия сохранения исходных релизов согласованы с покупателем",
          )}
        </Section>
        <Section title="4. Проверка прав и Content ID">
          <Field label="Сэмплы">
            <select
              value={data.samplesStatus}
              onChange={(e) =>
                update(
                  "samplesStatus",
                  e.target.value as ContractDraftData["samplesStatus"],
                )
              }
            >
              <option value="UNKNOWN">Требуется проверка</option>
              <option value="NONE_VERIFIED">Проверено: ограничений нет</option>
              <option value="DISCLOSED">Есть раскрытые ограничения</option>
            </select>
          </Field>
          <Field label="Предыдущие лицензии">
            <select
              value={data.priorStatus}
              onChange={(e) =>
                update(
                  "priorStatus",
                  e.target.value as ContractDraftData["priorStatus"],
                )
              }
            >
              <option value="UNCHECKED">Не проверено</option>
              <option value="NONE_VERIFIED">
                Проверено: предыдущих лицензий нет
              </option>
              <option value="DISCLOSED">
                Ранее выдавались — указать условия
              </option>
            </select>
          </Field>
          {text("samplesDetails", "Сэмплы: подробности")}
          {text("priorDetails", "Предыдущие лицензии: подробности")}
          <Field label="Content ID / автоматические претензии">
            <select
              value={data.contentIdStatus}
              onChange={(e) =>
                update(
                  "contentIdStatus",
                  e.target.value as ContractDraftData["contentIdStatus"],
                )
              }
            >
              <option value="UNKNOWN">Не проверено</option>
              <option value="NOT_ENROLLED">Не зарегистрирован</option>
              <option value="ENROLLED">Зарегистрирован</option>
            </select>
          </Field>
          {input("contentIdDetails", "Условия Content ID")}
          {check(
            "contentIdAcknowledged",
            "Покупатель уведомлён о Content ID; условия урегулирования претензий согласованы",
          )}
        </Section>
        <Section title="5. Покупатель и новая песня">
          <PartyPicker
            onSelect={(buyer, contactId, buyerUserId) => {
              setData((d) => ({ ...d, buyer, contactId, buyerUserId }));
              setDirty(true);
            }}
          />
          {(
            Object.entries({
              fullName: "Имя и фамилия *",
              stageName: "Псевдоним артиста",
              country: "Страна *",
              city: "Город",
              address: "Адрес (необязательно)",
              email: "Email (необязательно)",
              phone: "Телефон (необязательно)",
            }) as [keyof ContactData, string][]
          ).map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                type={key === "email" ? "email" : "text"}
                value={data.buyer[key]}
                onChange={(e) => party(key, e.target.value)}
              />
            </Field>
          ))}
          <p className={`${s.muted} ${s.wide}`}>
            {data.buyerUserId
              ? "Привязан аккаунт: после покупки он получит бит, PDF и 25 поинтов."
              : "Аккаунт не выбран. По совпадению email автоматически привязывается только подтверждённый аккаунт."}{" "}
            <button
              type="button"
              onClick={() => {
                update("buyerUserId", null);
                update("contactId", null);
              }}
            >
              Снять выбор из базы
            </button>
          </p>
          {input("newSongTitle", "Название новой песни")}
          {input("newMasterIsrc", "Новый ISRC мастера")}
        </Section>
        <Section title="6. Стоимость и оплата">
          {input("amount", "Сумма договора, до 2 знаков после запятой")}
          <Field label="Валюта ручной продажи">
            <select
              value={data.currency}
              onChange={(e) => {
                const currency = e.target
                  .value as ContractDraftData["currency"];
                setData((d) => ({
                  ...d,
                  currency,
                  amount:
                    currency === "EUR"
                      ? ""
                      : beat
                        ? String(
                            currency === "USD" ? beat.priceUsd : beat.priceRub,
                          )
                        : d.amount,
                }));
                setDirty(true);
              }}
            >
              <option>RUB</option>
              <option>USD</option>
              <option>EUR</option>
            </select>
          </Field>
          {input("paymentMethod", "Способ оплаты")}
          <Field label="Статус оплаты">
            <select
              value={data.paymentStatus}
              onChange={(e) =>
                update(
                  "paymentStatus",
                  e.target.value as ContractDraftData["paymentStatus"],
                )
              }
            >
              <option value="UNPAID">Не оплачено</option>
              <option value="PARTIAL">Оплачено частично</option>
              <option value="PAID">Оплачено полностью — деньги получены</option>
            </select>
          </Field>
          {input("paymentReference", "ID платежа / примечание")}
          <p className={s.muted}>
            Выбирайте «Оплачено полностью» после проверки поступления денег. Это
            ручная продажа; списание через Stripe здесь не создаётся.
          </p>
        </Section>
        <Section title="7. Доли композиции — Schedule B">
          {input("composerName", "Композитор")}
          {input("composerShare", "Доля композитора, %")}
          {input("writerName", "Автор текста")}
          {input("writerShare", "Доля автора текста, %")}
          {input("otherWriters", "Другие соавторы")}
          {input("otherShare", "Суммарная доля других соавторов, %")}
          {input("proSociety", "Общество по сбору (PRO)")}
          {input("publisher", "Издатель / Publishing")}
          {check(
            "splitsAgreed",
            "Доли согласованы сторонами; общая сумма составляет 100%",
          )}
        </Section>
        <Section title="8. Подписи и согласие">
          {check(
            "includeSellerSignature",
            "Включить сохранённую подпись продавца",
          )}
          <SignaturePad
            value={data.buyerSignature}
            onChange={(v) => {
              update("buyerSignature", v);
              update("buyerSignatureReviewed", false);
            }}
          />
          <Check
            checked={data.buyerSignatureReviewed}
            disabled={!data.buyerSignature}
            onChange={(v) => update("buyerSignatureReviewed", v)}
          >
            Я проверил полученную подпись покупателя
          </Check>
          {check(
            "termsConfirmed",
            "Покупатель получил договор и подтвердил согласие с условиями. Я сохраняю подтверждение согласия.",
          )}
          {check(
            "dataConsentConfirmed",
            "Покупатель согласен на обработку данных для оформления договора",
          )}
          {text("comments", "Дополнительные условия, включаемые в PDF")}
        </Section>
      </fieldset>
      {!activated ? (
        <div className={`${s.toolbar} ${s.sticky}`}>
          <button disabled={busy} onClick={() => void action("save")}>
            Сохранить черновик
          </button>
          <button disabled={busy} onClick={() => void action("preview")}>
            Предпросмотр
          </button>
          <button disabled={busy} onClick={() => void action("pdf")}>
            Скачать черновик PDF
          </button>
          <button
            className={s.primary}
            disabled={busy}
            onClick={() => confirm.current?.showModal()}
          >
            {busy ? "Обработка…" : "Активировать продажу / SOLD"}
          </button>
        </div>
      ) : null}
      <dialog ref={preview} className={s.dialog}>
        <div className={s.header}>
          <h2>Предпросмотр черновика</h2>
          <button onClick={() => preview.current?.close()}>Закрыть</button>
        </div>
        <iframe
          title="Предпросмотр договора"
          className={s.preview}
          sandbox=""
          srcDoc={html}
        />
      </dialog>
      <dialog ref={confirm} className={s.dialog}>
        <h2>Подтвердить ручную продажу</h2>
        <p>
          {beat?.caseNumber} — {beat?.title}
        </p>
        <p>
          {data.buyer.fullName} · {data.buyer.email || "Без email"}
        </p>
        <p>
          {data.amount} {data.currency} · {data.paymentMethod}
        </p>
        <p className={s.notice}>
          После подтверждения бит станет SOLD. Данные и PDF зафиксируются.
          Привязанный аккаунт получит файл, PDF и 25 поинтов. Черновик больше
          нельзя будет изменить.
        </p>
        {issues.length ? (
          <ul className={s.error}>
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        ) : null}
        {error ? (
          <p role="alert" className={s.error}>
            {error}
          </p>
        ) : null}
        <div className={s.toolbar}>
          <button disabled={busy} onClick={() => confirm.current?.close()}>
            Вернуться к форме
          </button>
          <button
            className={s.primary}
            disabled={busy || issues.length > 0}
            onClick={() => void action("activate")}
          >
            Оплата получена — оформить продажу
          </button>
        </div>
      </dialog>
    </div>
  );
}
