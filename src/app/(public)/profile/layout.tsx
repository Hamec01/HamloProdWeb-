import type { ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { getLocale } from "@/lib/i18n-server";
import { prisma } from "@/lib/db/client";
import { ProfileNavigation } from "@/components/auth/profile-navigation";
import styles from "@/components/auth/account.module.css";

export default async function ProfileLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [session, locale] = await Promise.all([
    getPublicSessionState(),
    getLocale(),
  ]);
  // Child pages preserve their exact authentication return destination.
  if (!session.userId) return children;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      displayName: true,
      email: true,
      loyalty: { select: { points: true } },
    },
  });
  if (!user) redirect("/auth?next=%2Fprofile");
  const ru = locale === "ru",
    points = user.loyalty?.points ?? 0;
  return (
    <div className={styles.shell} data-account-shell>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <p className={styles.eyebrow}>
            {ru ? "Личный кабинет" : "Your account"}
          </p>
          <p className={styles.identity}>{user.displayName || user.email}</p>
        </div>
        <ProfileNavigation locale={locale} />
        <Link className={styles.bonus} href="/profile?tab=points">
          <strong>
            {points} {ru ? "поинтов" : "points"}
          </strong>
          <div className={styles.progress}>
            <span style={{ width: `${Math.min(100, points)}%` }} />
          </div>
          <p>
            {points >= 100
              ? ru
                ? "Доступен бесплатный бит"
                : "A free beat is available"
              : ru
                ? `Ещё ${100 - points} до бесплатного бита`
                : `${100 - points} until a free beat`}
          </p>
        </Link>
      </aside>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
