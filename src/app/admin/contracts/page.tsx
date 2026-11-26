import Link from "next/link";
import { prisma } from "@/lib/db/client";
import { workspaceAdmin } from "@/lib/contracts/workspace/page-data";
import { contractDraftSchema } from "@/lib/contracts/workspace-schema";
import { formatMarketMoney } from "@/lib/market";
import s from "@/components/admin/contracts/workspace.module.css";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; drafts?: string }>;
}) {
  await workspaceAdmin();
  const params = await searchParams,
    q = (params.q || "").trim().slice(0, 100),
    page = Math.min(10000, Math.max(1, Math.floor(Number(params.page)) || 1)),
    draftPage = Math.min(
      10000,
      Math.max(1, Math.floor(Number(params.drafts)) || 1),
    );
  const literal = q.replace(/[\\%_]/g, "\\$&");
  const where = {
    licenseType: "exclusive",
    status: { in: ["paid", "pending_free_checkout"] },
    ...(q
      ? {
          OR: [
            {
              buyerFullName: {
                contains: literal,
                mode: "insensitive" as const,
              },
            },
            { buyerEmail: { contains: literal, mode: "insensitive" as const } },
            {
              beat: {
                title: { contains: literal, mode: "insensitive" as const },
              },
            },
          ],
        }
      : {}),
  };
  const [drafts, orders, count, draftCount] = await Promise.all([
    prisma.adminContractDraft.findMany({
      where: { state: "draft" },
      orderBy: { updatedAt: "desc" },
      skip: (draftPage - 1) * 25,
      take: 25,
    }),
    prisma.order.findMany({
      where,
      include: {
        beat: { select: { title: true, caseNumber: true } },
        adminDraft: { select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * 25,
      take: 25,
    }),
    prisma.order.count({ where }),
    prisma.adminContractDraft.count({ where: { state: "draft" } }),
  ]);
  return (
    <div className={s.workspace}>
      <header className={s.header}>
        <div>
          <h1>История договоров</h1>
          <p className={s.muted}>
            Черновики и выданные лицензии. Сохранённые PDF остаются неизменными.
          </p>
        </div>
        <nav className={s.toolbar}>
          <Link
            href="/admin/contracts/new"
            className={`${s.button} ${s.primary}`}
          >
            + Новый договор
          </Link>
          <Link href="/admin/customers" className={s.button}>
            Покупатели
          </Link>
          <Link href="/admin/licenses" className={s.button}>
            Продажи / сообщения / повторная отправка
          </Link>
        </nav>
      </header>
      <section className={s.section}>
        <h2>Сохранённые черновики</h2>
        <div className={s.list}>
          {drafts.map((d) => {
            const p = contractDraftSchema.parse(d.payload);
            return (
              <Link
                key={d.id}
                href={`/admin/contracts/${d.id}`}
                className={s.row}
              >
                <span>
                  {p.buyer.fullName || "Покупатель не указан"} ·{" "}
                  {p.amount || "—"} {p.currency}
                </span>
                <small>
                  HP-{d.id.toUpperCase()} ·{" "}
                  {d.updatedAt.toLocaleDateString("ru-RU", {
                    timeZone: "Europe/Berlin",
                  })}
                </small>
              </Link>
            );
          })}
          {!drafts.length ? (
            <p className={s.muted}>Черновиков пока нет.</p>
          ) : null}
        </div>
        <nav className={`${s.toolbar} mt-5`} aria-label="Страницы черновиков">
          {draftPage > 1 ? (
            <Link
              className={s.button}
              href={`?q=${encodeURIComponent(q)}&page=${page}&drafts=${draftPage - 1}`}
            >
              ← Предыдущие черновики
            </Link>
          ) : null}
          <span>
            {draftPage} / {Math.max(1, Math.ceil(draftCount / 25))}
          </span>
          {draftPage * 25 < draftCount ? (
            <Link
              className={s.button}
              href={`?q=${encodeURIComponent(q)}&page=${page}&drafts=${draftPage + 1}`}
            >
              Следующие черновики →
            </Link>
          ) : null}
        </nav>
      </section>
      <section className={s.section}>
        <h2>Выданные договоры</h2>
        <form className={s.toolbar}>
          <input
            className={s.search}
            name="q"
            defaultValue={q}
            placeholder="Поиск: бит, покупатель, email"
            aria-label="Поиск по выданным договорам"
          />
          <button>Найти</button>
        </form>
        <div className={`${s.list} mt-5`}>
          {orders.map((o) => (
            <article key={o.id} className={s.row}>
              <div>
                <p>
                  {o.beat.caseNumber} — {o.beat.title}
                </p>
                <p className={s.muted}>
                  {o.buyerFullName || o.buyerEmail || "Покупатель"} ·{" "}
                  {formatMarketMoney(
                    o.amountMinor === null ? o.finalPrice : o.amountMinor / 100,
                    o.currency === "EUR"
                      ? "EUR"
                      : o.currency === "RUB"
                        ? "RUB"
                        : "USD",
                    "ru",
                  )}
                </p>
                <p className={s.muted}>HP-{o.id.toUpperCase()}</p>
              </div>
              <div className={s.toolbar}>
                {o.adminDraft ? (
                  <Link
                    className={s.button}
                    href={`/admin/contracts/${o.adminDraft.id}`}
                  >
                    Договор
                  </Link>
                ) : null}
                <Link className={s.button} href={`/orders/${o.id}`}>
                  Заказ / переписка
                </Link>
                <a
                  className={s.button}
                  href={`/api/admin/licenses/${o.id}/pdf`}
                >
                  {o.contractPdfKey ? "Скачать PDF" : "Сформировать PDF"}
                </a>
              </div>
            </article>
          ))}
        </div>
        {!orders.length ? (
          <p>Выданных договоров по этому запросу нет.</p>
        ) : null}
        <div className={`${s.toolbar} mt-5`}>
          {page > 1 ? (
            <Link
              className={s.button}
              href={`?q=${encodeURIComponent(q)}&page=${page - 1}`}
            >
              ← Назад
            </Link>
          ) : null}
          <span>
            {page} / {Math.max(1, Math.ceil(count / 25))}
          </span>
          {page * 25 < count ? (
            <Link
              className={s.button}
              href={`?q=${encodeURIComponent(q)}&page=${page + 1}`}
            >
              Далее →
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
