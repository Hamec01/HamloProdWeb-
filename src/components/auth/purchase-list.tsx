import Image from "next/image";
import Link from "next/link";
import {
  Check,
  Download,
  FileText,
  Headphones,
  MessageCircle,
} from "lucide-react";
import type { Prisma } from "@prisma/client";
import { formatMarketMoney } from "@/lib/market";
import { toOrderRow } from "@/lib/orders/order-row";
import {
  resolveOrderCurrency,
  resolveOrderFinalPrice,
} from "@/lib/orders/pricing";
import type { Locale } from "@/lib/i18n";
import { CancelRequestButton } from "./cancel-request-button";
import styles from "./account.module.css";

export type PurchaseOrder = Prisma.OrderGetPayload<{
  include: { beat: true; messages: { select: { createdAt: true } } };
}>;

export function PurchaseList({
  orders,
  locale,
  requests = false,
}: {
  orders: PurchaseOrder[];
  locale: Locale;
  requests?: boolean;
}) {
  const ru = locale === "ru";
  const date = new Intl.DateTimeFormat(ru ? "ru-RU" : "en-GB", {
    dateStyle: "short",
    timeZone: "Europe/Helsinki",
  });
  return (
    <div className={styles.list}>
      {orders.map((order) => {
        const paid = ["paid", "pending_free_checkout"].includes(order.status);
        const row = toOrderRow(order),
          price = resolveOrderFinalPrice(row);
        const unread = Boolean(
          order.messages[0] &&
            (!order.buyerLastReadAt ||
              order.messages[0].createdAt > order.buyerLastReadAt),
        );
        const file = paid
          ? order.deliveryArchiveKey
            ? `/api/orders/${order.id}/beat-file`
            : order.deliveryMp3Url
          : null;
        const status = paid
          ? ru
            ? "Куплено"
            : "Purchased"
          : order.status === "pending_payment"
            ? ru
              ? "Ожидает оплаты"
              : "Awaiting payment"
            : order.status === "cancelled"
              ? ru
                ? "Отменено"
                : "Cancelled"
              : order.status === "failed"
                ? ru
                  ? "Оплата не завершена"
                  : "Payment incomplete"
                : ru
                  ? "Заявка"
                  : "Request";
        const reserved =
          order.beat.reservationOrderId === order.id &&
          order.beat.reservationExpiresAt &&
          order.beat.reservationExpiresAt > new Date();
        return (
          <article
            key={order.id}
            className={styles.row}
            data-purchase-row
            data-order-id={order.id}
          >
            <Link
              href={`/beats/${order.beat.slug}`}
              className={styles.art}
              aria-label={order.beat.title}
            >
              {order.beat.coverKey ? (
                <Image
                  src={`/api/beats/${order.beat.id}/cover?v=${encodeURIComponent(order.beat.coverKey.split("/").at(-1) || "")}`}
                  alt=""
                  fill
                  sizes="64px"
                  quality={60}
                />
              ) : (
                <Headphones size={24} aria-hidden="true" />
              )}
            </Link>
            <div>
              <Link href={`/beats/${order.beat.slug}`} className={styles.name}>
                {order.beat.title}
              </Link>
              <div className={styles.meta}>
                <span
                  className={`${styles.status} ${paid ? styles.paidStatus : styles.pending}`}
                >
                  {paid ? <Check size={14} aria-hidden="true" /> : null}
                  {status}
                </span>
                <time
                  dateTime={(paid
                    ? (order.paidAt ?? order.createdAt)
                    : order.createdAt
                  ).toISOString()}
                >
                  {date.format(
                    paid ? (order.paidAt ?? order.createdAt) : order.createdAt,
                  )}
                </time>
                <span>
                  {price === 0
                    ? ru
                      ? "Бесплатно"
                      : "Free"
                    : formatMarketMoney(
                        price,
                        resolveOrderCurrency(row),
                        locale,
                      )}
                </span>
              </div>
              <div className={styles.secondary}>
                <span>
                  {order.licenseType === "exclusive"
                    ? ru
                      ? "Эксклюзивная лицензия"
                      : "Exclusive license"
                    : ru
                      ? "Базовая лицензия"
                      : "Basic license"}
                </span>
                <Link
                  href={`/orders/${order.id}`}
                  className={`${styles.messageLink} ${unread ? styles.unread : ""}`}
                  aria-label={
                    unread
                      ? ru
                        ? "Новое сообщение по заказу"
                        : "Unread order message"
                      : ru
                        ? "Переписка и заказ"
                        : "Messages and order"
                  }
                >
                  <MessageCircle size={14} aria-hidden="true" />
                  <span className={styles.messageLabel}>
                    {unread
                      ? ru
                        ? "Новое сообщение"
                        : "New message"
                      : ru
                        ? "Переписка и заказ"
                        : "Messages and order"}
                  </span>
                </Link>
              </div>
              {requests && reserved ? (
                <p className={styles.notice}>
                  {ru ? "Бронь до" : "Reserved until"}{" "}
                  {date.format(order.beat.reservationExpiresAt!)}
                </p>
              ) : null}
            </div>
            <div className={styles.actions}>
              {paid ? (
                <>
                  {file ? (
                    <a
                      href={file}
                      className={`${styles.link} ${styles.primary}`}
                      target={order.deliveryArchiveKey ? undefined : "_blank"}
                      rel={
                        order.deliveryArchiveKey
                          ? undefined
                          : "noopener noreferrer"
                      }
                    >
                      <Download size={16} aria-hidden="true" />
                      {ru ? "Скачать бит" : "Download beat"}
                    </a>
                  ) : (
                    <Link href={`/orders/${order.id}`} className={styles.link}>
                      {ru ? "Запросить файл" : "Request file"}
                    </Link>
                  )}
                  {order.licenseType === "exclusive" ? (
                    <a
                      href={`/api/contracts/${order.id}/download`}
                      className={styles.link}
                    >
                      <FileText size={16} aria-hidden="true" />
                      {ru ? "Лицензия PDF" : "License PDF"}
                    </a>
                  ) : null}
                  {order.deliveryArchiveKey && order.deliveryMp3Url ? (
                    <a
                      href={order.deliveryMp3Url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.link}
                    >
                      {ru ? "Другие файлы" : "More files"}
                    </a>
                  ) : null}
                </>
              ) : (
                <>
                  <Link
                    href={`/orders/${order.id}`}
                    className={`${styles.link} ${styles.primary}`}
                  >
                    {order.status === "pending_payment"
                      ? ru
                        ? "Перейти к оплате"
                        : "Continue payment"
                      : order.status === "draft"
                        ? ru
                          ? "Продолжить покупку"
                          : "Continue purchase"
                        : ru
                          ? "Открыть заявку"
                          : "View request"}
                  </Link>
                  {order.status === "draft" ||
                  order.status === "pending_payment" ? (
                    <CancelRequestButton orderId={order.id} locale={locale} />
                  ) : null}
                </>
              )}
            </div>
            {paid && !file ? (
              <p className={styles.notice}>
                {ru
                  ? "Файл пока недоступен. Напишите HaM в переписке по заказу."
                  : "The file is not available yet. Contact HaM in your order conversation."}
              </p>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
