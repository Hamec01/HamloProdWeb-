"use client";
import { createPortal } from "react-dom";
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type MouseEventHandler, type KeyboardEvent } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Coins, Grid2X2, Headphones, LogIn, LogOut, Menu, Music2, SlidersHorizontal, UserRound, X } from "lucide-react";
import { LanguageSwitcher } from "./language-switcher";
import { accountLinks } from "@/components/auth/account-links";
import type { PublicAccount } from "@/components/auth/use-public-account";
import { sectionHome, type SiteSection } from "@/lib/navigation/sections";
import type { Locale } from "@/lib/i18n";
import styles from "./mobile-navigation.module.css";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
const obstructionSelector = "[data-sticky-player], [data-checkout-actions]";

export function MobileNavigation({ locale, section, email, account, authUrl, onSignIn }: { locale: Locale; section: SiteSection | null; email: string | null; account: PublicAccount; authUrl: string; onSignIn: MouseEventHandler<HTMLAnchorElement> }) {
  const mounted = useSyncExternalStore(subscribe, clientReady, serverReady);
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [pane, setPane] = useState<"sections" | "account" | null>(null);
  const dock = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const sheetId = useId();
  const open = pane !== null;
  const ru = locale === "ru";
  const refreshAccount = account.refresh;
  const close = () => dialog.current?.close();
  function keepFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const root = event.currentTarget;
    const items = Array.from(root.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],[tabindex]:not([tabindex="-1"])')).filter((element) => element.getClientRects().length > 0);
    const first = items[0], last = items.at(-1);
    if (!first || !last) return;
    if (!root.contains(document.activeElement) || (event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }
  function show(next: "sections" | "account") {
    setPane(next);
    if (!dialog.current?.open) dialog.current?.showModal();
  }

  // Portalled controls live outside the header's backdrop-filter containing
  // block. Their clearance follows actual fixed panels, including expanded audio.
  useLayoutEffect(() => {
    if (!mounted) return;
    const observed = new Set<Element>();
    function position() {
      const element = dock.current;
      if (!element) return;
      if (window.innerWidth >= 768) { document.documentElement.style.setProperty("--mobile-bottom-clearance", "0px"); return; }
      let occupied = 0;
      document.querySelectorAll<HTMLElement>(obstructionSelector).forEach((panel) => {
        if (!observed.has(panel)) { resize.observe(panel, { box: "border-box" }); observed.add(panel); }
        const rect = panel.getBoundingClientRect();
        if (getComputedStyle(panel).position === "fixed" && rect.height > 0 && rect.width > 0 && rect.top < innerHeight && rect.bottom > 0) occupied = Math.max(occupied, innerHeight - rect.top);
      });
      element.style.bottom = `calc(${occupied}px + max(12px, env(safe-area-inset-bottom, 0px)))`;
      document.documentElement.style.setProperty("--mobile-bottom-clearance", `${innerHeight - element.getBoundingClientRect().top + 12}px`);
    }
    const resize = new ResizeObserver(position);
    const mutations = new MutationObserver((records) => {
      if (records.some((record) => [...record.addedNodes, ...record.removedNodes].some((node) => node instanceof Element && (node.matches(obstructionSelector) || node.querySelector(obstructionSelector))))) position();
    });
    if (dock.current) resize.observe(dock.current, { box: "border-box" });
    position();
    mutations.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", position);
    return () => { resize.disconnect(); mutations.disconnect(); window.removeEventListener("resize", position); document.documentElement.style.removeProperty("--mobile-bottom-clearance"); };
  }, [mounted, pathname]);

  useEffect(() => { dialog.current?.close(); }, [pathname, search]);
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    const previousRoot = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden"; document.documentElement.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; document.documentElement.style.overflow = previousRoot; };
  }, [open]);
  useEffect(() => {
    if (pane !== "account" || !email) return;
    const controller = new AbortController();
    void refreshAccount(controller.signal);
    return () => controller.abort();
  }, [pane, email, refreshAccount]);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 768px)");
    const resize = () => { if (desktop.matches) dialog.current?.close(); };
    desktop.addEventListener("change", resize);
    return () => desktop.removeEventListener("change", resize);
  }, []);

  if (!mounted) return null;
  const summary = account.summary;
  const name = summary?.displayName || email?.split("@")[0] || "";
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
  const sections = [
    { key: "beats" as const, label: ru ? "Биты" : "Beats", description: ru ? "Каталог и покупка битов" : "Browse and buy beats", icon: Headphones },
    { key: "vst" as const, label: "VST", description: ru ? "Плагины для создания музыки" : "Plugins for making music", icon: SlidersHorizontal },
    { key: "music" as const, label: ru ? "Музыка" : "Music", description: ru ? "Релизы HaM Hamilio" : "HaM Hamilio releases", icon: Music2 },
  ];
  return createPortal(<>
    <div data-mobile-navigation ref={dock} role="group" className={styles.dock} aria-label={ru ? "Мобильная навигация" : "Mobile navigation"}>
      <button data-mobile-menu type="button" className={styles.control} aria-haspopup="dialog" aria-controls={sheetId} aria-expanded={pane === "sections"} onClick={() => show("sections")}><Menu size={20} aria-hidden="true" />{ru ? "Меню" : "Menu"}</button>
      {email ? <button data-mobile-profile type="button" className={styles.control} aria-haspopup="dialog" aria-controls={sheetId} aria-expanded={pane === "account"} onClick={() => show("account")}><UserRound size={20} aria-hidden="true" />{ru ? "Профиль" : "Account"}{Boolean(summary?.unread) ? <span data-mobile-unread className={styles.badge} aria-label={ru ? `${summary!.unread} непрочитанных` : `${summary!.unread} unread`}>{summary!.unread}</span> : null}</button> : <Link data-mobile-sign-in className={styles.control} href={authUrl} onClick={onSignIn}><LogIn size={20} aria-hidden="true" />{ru ? "Войти" : "Sign in"}</Link>}
    </div>
    <dialog data-mobile-sheet id={sheetId} ref={dialog} className={styles.sheet} aria-labelledby={heading} onKeyDown={keepFocus} onCancel={(event) => { event.preventDefault(); close(); }} onClose={() => setPane(null)} onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); if (event.target === event.currentTarget && (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right)) close(); }}>
      <div className={styles.heading}><div className={styles.handle} aria-hidden="true" /><div className={styles.headingRow}><h2 id={heading}>{pane === "account" ? (ru ? "Мой кабинет" : "My account") : ru ? "Разделы сайта" : "Site sections"}</h2><button data-mobile-close type="button" className={styles.close} onClick={close} aria-label={ru ? "Закрыть меню" : "Close menu"}><X size={22} aria-hidden="true" /></button></div></div>
      <div className={styles.content}>
        {pane === "account" && email ? <>
          <div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{initials}</span><div className={styles.identityText}><p className={styles.name}>{name}</p><p className={styles.email}>{email}</p></div></div>
          {section === "beats" ? <div className={styles.points}><span className="inline-flex items-center gap-2"><Coins size={20} aria-hidden="true" /><strong>{account.loading && !summary ? "…" : summary?.points ?? "—"}</strong>{ru ? "поинтов" : "points"}</span><span className={styles.description}>{ru ? "100 поинтов = бесплатный бит" : "100 points = a free beat"}</span></div> : null}
          <nav aria-label={ru ? "Разделы кабинета" : "Account sections"} className={styles.links}>{accountLinks(locale, summary).map(({ href, label, icon: Icon, count }) => <Link key={href} href={href} onClick={close} className={styles.item}><Icon size={22} aria-hidden="true" /><span className={styles.itemLabel}>{label}</span>{typeof count === "number" ? <span className={styles.count}>{count}</span> : null}</Link>)}</nav>
          <button type="button" className={styles.item} disabled={account.loggingOut} onClick={async () => { if (await account.logout()) close(); }}><LogOut size={22} aria-hidden="true" />{account.loggingOut ? (ru ? "Выходим…" : "Signing out…") : ru ? "Выйти из аккаунта" : "Sign out"}</button>
          {account.error ? <p role="status" className={styles.error}>{account.error}</p> : null}
          <button type="button" className={styles.item} onClick={() => show("sections")}><Menu size={22} aria-hidden="true" />{ru ? "Открыть разделы сайта" : "Open site sections"}</button>
        </> : <>
          <nav aria-label={ru ? "Разделы сайта" : "Site sections"} className={styles.links}>{sections.map(({ key, label, description, icon: Icon }) => <Link data-mobile-section={key} key={key} href={sectionHome(key, locale)} onClick={close} aria-current={section === key ? "true" : undefined} className={styles.item}><Icon size={24} aria-hidden="true" /><span className={styles.itemLabel}>{label}<span className={styles.description}>{description}</span></span><ArrowRight size={18} aria-hidden="true" /></Link>)}<Link href={`/${locale}?sections=1`} className={styles.item} onClick={close}><Grid2X2 size={22} aria-hidden="true" />{ru ? "Все разделы" : "All sections"}</Link></nav>
          <LanguageSwitcher locale={locale} mobile onChange={close} />
          {email ? <button type="button" className={styles.item} onClick={() => show("account")}><UserRound size={22} aria-hidden="true" />{ru ? "Мой кабинет" : "My account"}{Boolean(summary?.unread) ? <span className={styles.count}>{summary!.unread}</span> : null}</button> : <Link className={styles.item} href={authUrl} onClick={(event) => { close(); onSignIn(event); }}><LogIn size={22} aria-hidden="true" />{ru ? "Войти / Зарегистрироваться" : "Sign in / Register"}</Link>}
        </>}
      </div>
    </dialog>
  </>, document.body);
}
