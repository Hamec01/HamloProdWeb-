"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  Coins,
  FileClock,
  Headphones,
  Mail,
  SlidersHorizontal,
  Star,
  UserRound,
} from "lucide-react";
import type { Locale } from "@/lib/i18n";
import styles from "./account.module.css";

export function ProfileNavigation({ locale }: { locale: Locale }) {
  const ru = locale === "ru",
    router = useRouter(),
    path = usePathname(),
    params = useSearchParams();
  const raw = params.get("tab");
  const current =
    path === "/profile/messages"
      ? "messages"
      : ["vst", "requests", "points", "details", "ratings"].includes(raw || "")
        ? raw!
        : "purchases";
  const items = [
    {
      key: "purchases",
      label: ru ? "Купленные биты" : "Purchased beats",
      icon: Headphones,
      href: "/profile?tab=purchases",
    },
    {
      key: "vst",
      label: ru ? "Плагины и обновления" : "Plugins and updates",
      icon: SlidersHorizontal,
      href: "/profile?tab=vst",
    },
    {
      key: "requests",
      label: ru ? "Заявки и оплата" : "Requests and payments",
      icon: FileClock,
      href: "/profile?tab=requests",
    },
    {
      key: "messages",
      label: ru ? "Сообщения" : "Messages",
      icon: Mail,
      href: "/profile/messages",
    },
    {
      key: "points",
      label: ru ? "Бонусы" : "Rewards",
      icon: Coins,
      href: "/profile?tab=points",
    },
    {
      key: "ratings",
      label: ru ? "Мои оценки" : "My ratings",
      icon: Star,
      href: "/profile?tab=ratings",
    },
    {
      key: "details",
      label: ru ? "Мои данные" : "My details",
      icon: UserRound,
      href: "/profile?tab=details",
    },
  ];
  return (
    <nav aria-label={ru ? "Разделы кабинета" : "Account sections"}>
      <div className={styles.navigation}>
        {items.map(({ key, href, label, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            className={styles.navLink}
            aria-current={current === key ? "page" : undefined}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </Link>
        ))}
      </div>
      <div className={styles.mobileNav}>
        <label className="sr-only" htmlFor="account-section">
          {ru ? "Раздел кабинета" : "Account section"}
        </label>
        <select
          id="account-section"
          value={current}
          onChange={(event) => {
            const item = items.find((item) => item.key === event.target.value);
            if (item) router.push(item.href);
          }}
        >
          {items.map((item) => (
            <option key={item.key} value={item.key}>
              {item.label}
            </option>
          ))}
        </select>
        <ChevronDown size={18} aria-hidden="true" />
      </div>
    </nav>
  );
}
