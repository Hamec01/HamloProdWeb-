import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { redirect } from "next/navigation";
import {
  Coins,
  Headphones,
  Mail,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { LicenseProfileForm } from "@/components/auth/license-profile-form";
import { PurchaseSort } from "@/components/auth/purchase-sort";
import { PurchaseList } from "@/components/auth/purchase-list";
import styles from "@/components/auth/account.module.css";
import { prisma } from "@/lib/db/client";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { getAccountSummary } from "@/lib/account/summary";
import { getHpdgAccountAccess } from "@/lib/hpdg/account-access";
import { EmailVerificationControls } from "@/components/auth/email-verification-controls";
import { HpdgLicenseActions } from "@/components/auth/hpdg-license-actions";
import { getLocale } from "@/lib/i18n-server";

const paidStatuses = ["paid", "pending_free_checkout"];
type Query = {
  page?: string;
  grantsPage?: string;
  tab?: string;
  verification?: string;
  q?: string;
  sort?: string;
};
function pageNumber(value: string | undefined, total: number) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, total) : 1;
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const [locale, session, query] = await Promise.all([
    getLocale(),
    getPublicSessionState(),
    searchParams,
  ]);
  if (!session.isAuthenticated || !session.userId) {
    const params = new URLSearchParams();
    for (const key of ["tab", "q", "sort", "page", "grantsPage"] as const)
      if (query[key]) params.set(key, query[key]);
    redirect(
      `/auth?next=${encodeURIComponent(`/profile${params.size ? `?${params}` : ""}`)}`,
    );
  }
  const ru = locale === "ru",
    userId = session.userId;
  const tab = ["requests", "points", "details", "vst", "ratings"].includes(
    query.tab || "",
  )
    ? query.tab!
    : "purchases";

  if (tab === "details") {
    const profile = await prisma.buyerLicenseProfile.findUnique({
      where: { userId },
    });
    return (
      <>
        <header className={styles.heading}>
          <div>
            <h1 className={styles.title}>{ru ? "Мои данные" : "My details"}</h1>
            <p className={styles.description}>
              {ru
                ? "Сохраните данные для следующих покупок."
                : "Save your details for future purchases."}
            </p>
          </div>
        </header>
        <LicenseProfileForm
          locale={locale}
          initial={
            profile
              ? {
                  fullName: profile.fullName,
                  stageName: profile.stageName,
                  email: profile.email,
                  country: profile.country,
                  city: profile.city,
                  phone: profile.phone,
                }
              : {
                  fullName: "",
                  stageName: "",
                  email: session.email || "",
                  country: "",
                  city: "",
                  phone: "",
                }
          }
        />
      </>
    );
  }
  if (tab === "vst") {
    const access = await getHpdgAccountAccess(userId);
    return (
      <>
        <header className={styles.heading}>
          <div>
            <h1 className={styles.title}>
              {ru ? "Плагины и обновления" : "Plugins and updates"}
            </h1>
            <p className={styles.description}>
              {ru
                ? "Купленные плагины, ключи и актуальные установщики."
                : "Your plugins, license keys and the latest installers."}
            </p>
          </div>
        </header>
        <div className={styles.plugins}>
          <article className={styles.plugin}>
            <SlidersHorizontal size={28} aria-hidden="true" />
            <h2>HPDG 808</h2>
            <span className={styles.status}>
              {ru ? "Бесплатный плагин" : "Free plugin"}
            </span>
            <p>
              {ru
                ? "808-синтезатор. Актуальный установщик доступен на странице плагина."
                : "808 synthesizer. Get the latest installer on the plugin page."}
            </p>
            <Link
              className={`${styles.link} ${styles.primary}`}
              href={`/${locale}/vst/hpdg808#download`}
            >
              {ru ? "Скачать HPDG 808" : "Download HPDG 808"}
            </Link>
          </article>
          <article className={styles.plugin}>
            <SlidersHorizontal size={28} aria-hidden="true" />
            <h2>HPDG</h2>
            {"key" in access ? <>
              <span className={styles.status}>{access.status === "purchased" ? (ru ? "Приобретено" : "Purchased") : (ru ? "Доступ предоставлен" : "Access granted")}</span>
              <p>{ru ? "Твой ключ для плагина и актуальный установщик." : "Your plugin license key and the latest installer."}</p>
              <HpdgLicenseActions licenseKey={access.key} locale={locale} />
            </> : <>
              {access.status === "verify_email" ? <>
                <span className={styles.pending}>{ru ? "Подтверди почту" : "Confirm your email"}</span>
                <p>{ru ? "Подтверди email аккаунта, чтобы увидеть HPDG, купленный на эту почту. Если покупал на другой адрес, войди с ним." : "Confirm your account email to see HPDG purchased with this address. If you used a different address at checkout, sign in with it."}</p>
                <EmailVerificationControls locale={locale} initiallySent={query.verification === "sent"} />
              </> : <>
                <span className={styles.pending}>{ru ? "Не приобретено" : "Not purchased"}</span>
                <p>{ru ? "Покупка на эту почту не найдена. Если покупал на другой адрес, войди с ним или используй ключ из письма." : "No purchase found for this email. If you used a different address at checkout, sign in with it or use your emailed key."}</p>
                <Link className={`${styles.link} ${styles.primary}`} href={`/${locale}/vst/hpdg#support`}>{ru ? "Купить HPDG" : "Buy HPDG"}</Link>
              </>}
              <Link className={styles.link} href={`/hpdg/download?lang=${locale}`}>{ru ? "Скачать по ключу" : "Download with a key"}</Link>
            </>}
          </article>
        </div>
        <Link className={`${styles.link} mt-6`} href={`/${locale}/vst`}>
          {ru ? "Каталог плагинов" : "Plugin catalogue"}
        </Link>
      </>
    );
  }
  if (tab === "points") {
    const [balance, total] = await Promise.all([
      prisma.loyaltyPoint.findUnique({
        where: { userId },
        select: { points: true },
      }),
      prisma.loyaltyGrant.count({ where: { userId } }),
    ]);
    const points = balance?.points ?? 0,
      pages = Math.max(1, Math.ceil(total / 20)),
      page = pageNumber(query.grantsPage, pages);
    const grants = await prisma.loyaltyGrant.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * 20,
      take: 20,
    });
    return (
      <>
        <h1 className={styles.title}>{ru ? "Мои бонусы" : "My rewards"}</h1>
        <p className={styles.description}>
          {ru
            ? "25 поинтов за покупку бита. 100 поинтов можно обменять на бесплатный бит."
            : "Earn 25 points per beat purchase. Redeem 100 points for a free beat."}
        </p>
        <p className={styles.pointBalance}>
          {points}{" "}
          <span className="text-base text-stone-300">
            {ru ? "поинтов" : "points"}
          </span>
        </p>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label={
            ru ? "До бесплатного бита" : "Progress towards a free beat"
          }
          aria-valuenow={Math.min(100, points)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <span style={{ width: `${Math.min(100, points)}%` }} />
        </div>
        <p className={styles.description}>
          {points >= 100
            ? ru
              ? `Доступно бесплатных битов: ${Math.floor(points / 100)}`
              : `Free beats available: ${Math.floor(points / 100)}`
            : ru
              ? `Ещё ${100 - points} поинтов до бесплатного бита`
              : `${100 - points} more points for a free beat`}
        </p>
        <Link href="/beats" className={`${styles.link} ${styles.primary} mt-5`}>
          {ru ? "Выбрать бит" : "Choose a beat"}
        </Link>
        <section className={styles.panel}>
          <h2>{ru ? "Дополнительные начисления" : "Bonus awards"}</h2>
          {!grants.length ? (
            <p className={styles.description}>
              {ru
                ? "Дополнительных начислений пока нет."
                : "No bonus awards yet."}
            </p>
          ) : (
            grants.map((grant) => (
              <div
                key={grant.id}
                className="mt-5 border-t border-stone-700 pt-4"
              >
                <p className="text-sm text-amber-200">
                  +{grant.amount} ·{" "}
                  {new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", {
                    dateStyle: "medium",
                    timeZone: "Europe/Helsinki",
                  }).format(grant.createdAt)}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-stone-300">
                  {grant.reason}
                </p>
              </div>
            ))
          )}
          {pages > 1 ? (
            <nav
              className={styles.pagination}
              aria-label={ru ? "История начислений" : "Bonus history"}
            >
              {page > 1 ? (
                <Link
                  className={styles.link}
                  href={`?tab=points&grantsPage=${page - 1}`}
                >
                  {ru ? "Назад" : "Previous"}
                </Link>
              ) : null}
              <span>
                {page} / {pages}
              </span>
              {page < pages ? (
                <Link
                  className={styles.link}
                  href={`?tab=points&grantsPage=${page + 1}`}
                >
                  {ru ? "Далее" : "Next"}
                </Link>
              ) : null}
            </nav>
          ) : null}
        </section>
      </>
    );
  }
  if (tab === "ratings") {
    const ratings = await prisma.contentRating.findMany({
      where: { userId, contentType: "beat" },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const beats = await prisma.beat.findMany({
      where: { id: { in: ratings.map((r) => r.contentId) } },
      select: { id: true, title: true, slug: true },
    });
    const map = new Map(beats.map((b) => [b.id, b]));
    return (
      <>
        <h1 className={styles.title}>{ru ? "Мои оценки" : "My ratings"}</h1>
        <p className={styles.description}>
          {ru ? "Биты, которые вы оценили." : "Beats you have rated."}
        </p>
        {!ratings.length ? (
          <div className={styles.empty}>
            <p>
              {ru
                ? "Вы ещё не оценили ни одного бита."
                : "You have not rated any beats yet."}
            </p>
            <Link className={styles.link} href="/beats">
              {ru ? "Открыть каталог" : "Browse beats"}
            </Link>
          </div>
        ) : (
          ratings.map((r) => {
            const beat = map.get(r.contentId);
            return beat ? (
              <div
                key={r.id}
                className="mt-5 flex flex-wrap items-center justify-between gap-4 border-b border-stone-700 pb-4"
              >
                <Link href={`/beats/${beat.slug}`}>{beat.title}</Link>
                <span className="text-amber-200" aria-label={`${r.rating} / 5`}>
                  {"★".repeat(r.rating)}
                  {"☆".repeat(5 - r.rating)}
                </span>
              </div>
            ) : null;
          })
        )}
      </>
    );
  }

  const requests = tab === "requests",
    search = (query.q || "").trim().slice(0, 120),
    sort = query.sort === "oldest" ? "oldest" : "newest";
  const where: Prisma.OrderWhereInput = {
    buyerUserId: userId,
    status: requests
      ? { notIn: [...paidStatuses, "cancelled"] }
      : { in: paidStatuses },
    ...(search
      ? {
          beat: {
            OR: [
              { title: { contains: search, mode: "insensitive" } },
              { caseNumber: { contains: search, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };
  const [count, summary] = await Promise.all([
    prisma.order.count({ where }),
    getAccountSummary(userId),
  ]);
  const pages = Math.max(1, Math.ceil(count / 20)),
    page = pageNumber(query.page, pages);
  const orders = await prisma.order.findMany({
    where,
    include: {
      beat: true,
      messages: {
        where: { authorRole: "admin" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
    orderBy: [
      { createdAt: sort === "oldest" ? "asc" : "desc" },
      { id: sort === "oldest" ? "asc" : "desc" },
    ],
    skip: (page - 1) * 20,
    take: 20,
  });
  function href(next: number) {
    const params = new URLSearchParams({ tab, sort, page: String(next) });
    if (search) params.set("q", search);
    return `/profile?${params}`;
  }
  return (
    <>
      <header className={styles.heading}>
        <div>
          <h1 className={styles.title}>
            {requests
              ? ru
                ? "Заявки и оплата"
                : "Requests and payments"
              : ru
                ? "Мои покупки"
                : "My purchases"}
          </h1>
          <p className={styles.description}>
            {requests
              ? ru
                ? "Продолжите оформление, проверьте оплату или напишите HaM."
                : "Continue checkout, check payment or contact HaM."
              : ru
                ? "Ваши биты, файлы и лицензии — всё под рукой."
                : "Your beats, files and licenses, all in one place."}
          </p>
        </div>
        <Link href="/beats" className={`${styles.link} ${styles.catalogLink}`}>
          {ru ? "Каталог битов" : "Browse beats"}
        </Link>
      </header>
      <div className={styles.summary}>
        <Link href="/profile?tab=purchases">
          <Headphones size={16} aria-hidden="true" />
          {ru ? "Куплено" : "Purchased"}{" "}
          <strong>{summary?.purchases ?? 0}</strong>
        </Link>
        <Link href="/profile?tab=requests">
          {ru ? "Заявки" : "Requests"} <strong>{summary?.requests ?? 0}</strong>
        </Link>
        <Link href="/profile/messages">
          <Mail size={16} aria-hidden="true" />
          {summary?.unread
            ? `${ru ? "Сообщения" : "Messages"}: ${summary.unread}`
            : ru
              ? "Сообщения"
              : "Messages"}
        </Link>
        <Link href="/profile?tab=points">
          <Coins size={16} aria-hidden="true" />
          <strong>{summary?.points ?? 0}</strong> {ru ? "поинтов" : "points"}
        </Link>
      </div>
      <form
        action="/profile"
        method="get"
        role="search"
        className={styles.toolbar}
      >
        <input type="hidden" name="tab" value={tab} />
        <div className={styles.search}>
          <label className="sr-only" htmlFor="purchase-search">
            {ru ? "Поиск по названию или CASE" : "Search by title or CASE"}
          </label>
          <input
            key={search}
            id="purchase-search"
            name="q"
            type="search"
            maxLength={120}
            defaultValue={search}
            placeholder={ru ? "Найти бит" : "Find a beat"}
          />
          <button
            className={styles.link}
            type="submit"
            aria-label={ru ? "Найти покупку" : "Find purchase"}
          >
            <Search size={18} aria-hidden="true" />
          </button>
        </div>
        <div>
          <label className="sr-only" htmlFor="purchase-sort">
            {ru ? "Сортировка" : "Sort order"}
          </label>
          <PurchaseSort value={sort} locale={locale} />
        </div>
      </form>
      {search ? (
        <p className={styles.result}>
          {ru ? "Найдено" : "Results"}: {count} ·{" "}
          <Link href={`/profile?tab=${tab}`} className="underline">
            {ru ? "Сбросить поиск" : "Clear search"}
          </Link>
        </p>
      ) : null}
      {orders.length ? (
        <PurchaseList orders={orders} locale={locale} requests={requests} />
      ) : (
        <div className={styles.empty}>
          <Headphones size={32} aria-hidden="true" />
          <p>
            {search
              ? ru
                ? "По вашему запросу ничего не найдено. Попробуйте другое название."
                : "No matches. Try another title."
              : requests
                ? ru
                  ? "У вас пока нет заявок. Выберите бит в каталоге, чтобы начать покупку."
                  : "No requests yet. Choose a beat to start a purchase."
                : ru
                  ? "Здесь появятся купленные биты, файлы и лицензии. Найдите свой первый бит в каталоге."
                  : "Your purchased beats, files and licenses will appear here. Find your first beat in the catalogue."}
          </p>
          <Link
            className={`${styles.link} ${styles.primary}`}
            href={search ? `/profile?tab=${tab}` : "/beats"}
          >
            {search
              ? ru
                ? "Показать всё"
                : "Show all"
              : ru
                ? "Выбрать бит"
                : "Choose a beat"}
          </Link>
        </div>
      )}
      {pages > 1 ? (
        <nav
          className={styles.pagination}
          aria-label={ru ? "Страницы заказов" : "Order pages"}
        >
          {page > 1 ? (
            <Link className={styles.link} href={href(page - 1)}>
              {ru ? "Назад" : "Previous"}
            </Link>
          ) : null}
          <span>
            {page} / {pages}
          </span>
          {page < pages ? (
            <Link className={styles.link} href={href(page + 1)}>
              {ru ? "Далее" : "Next"}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
