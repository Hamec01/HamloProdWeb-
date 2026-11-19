import {
  Coins,
  FileClock,
  Headphones,
  Mail,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import type { AccountSummary } from "@/lib/account/summary";
import type { Locale } from "@/lib/i18n";
export function accountLinks(locale: Locale, summary: AccountSummary | null) {
  const ru = locale === "ru";
  return [
    {
      href: "/profile",
      label: ru ? "Мой кабинет" : "My account",
      icon: UserRound,
      count: null,
    },
    {
      href: "/profile?tab=purchases",
      label: ru ? "Мои биты" : "My beats",
      icon: Headphones,
      count: summary?.purchases,
    },
    {
      href: "/profile?tab=vst",
      label: ru ? "Плагины и обновления" : "Plugins and updates",
      icon: SlidersHorizontal,
      count: null,
    },
    {
      href: "/profile?tab=requests",
      label: ru ? "Заявки и оплата" : "Requests and payments",
      icon: FileClock,
      count: summary?.requests,
    },
    {
      href: "/profile/messages",
      label: ru ? "Сообщения" : "Messages",
      icon: Mail,
      count: summary?.unread,
    },
    {
      href: "/profile?tab=details",
      label: ru ? "Данные для лицензии" : "License details",
      icon: UserRound,
      count: null,
    },
    {
      href: "/profile?tab=points",
      label: ru ? "Мои поинты" : "My points",
      icon: Coins,
      count: summary?.points,
    },
  ];
}
