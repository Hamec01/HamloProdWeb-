import { NextResponse } from "next/server";
import { getPublicSessionState } from "@/lib/auth/public-session";
import { getAdminSessionState } from "@/lib/auth/session";
import { isSameOriginRequest } from "@/lib/auth/origin";
import type { OrderActor } from "./reservations";

export async function orderActor() : Promise<OrderActor | null> {
  const admin = await getAdminSessionState();
  if (admin.isAuthenticated && admin.userId && admin.role === "ADMIN") return { userId: admin.userId, role: "admin" };
  const buyer = await getPublicSessionState();
  return buyer.isAuthenticated && buyer.userId ? { userId: buyer.userId, role: "buyer" } : null;
}

export async function requireOrderActor(request: Request, mutation: boolean) {
  if (mutation && !isSameOriginRequest(request)) return { ok: false as const, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  try {
    const actor = await orderActor();
    if (!actor) return { ok: false as const, response: NextResponse.json({ error: "Login required." }, { status: 401 }) };
    return { ok: true as const, actor };
  } catch { return { ok: false as const, response: NextResponse.json({ error: "Authentication unavailable." }, { status: 503 }) }; }
}

export function orderError(error: unknown) {
  const reason = error instanceof Error ? error.message : "UNKNOWN";
  const messages: Record<string, string> = {
    RU_PAYMENT_REPORTED: "Вы уже сообщили об оплате. Дождитесь проверки продавца; повторно платить не нужно.",
    RU_PAYMENT_NOT_CONFIGURED: "Ссылка на оплату РФ пока не добавлена. Напишите продавцу в переписке заказа.",
    RU_PAYMENT_NOT_READY: "Оплата по ссылке РФ доступна для неоплаченного заказа в рублях. Для обмена поинтов используйте отдельную кнопку.",
    RU_PAYMENT_LINK_CHANGED: "Продавец изменил ссылку на оплату. Напишите ему в переписке перед оплатой.",
    MANUAL_PAYMENT_ALREADY_OPENED: "Вы уже открывали оплату этого заказа. Данные договора зафиксированы. Вернитесь в заказ или напишите продавцу.",
    ORDER_PRICE_CHANGED: "Цена бита изменилась. Обсудите оплату с продавцом до перевода денег.",
    BEAT_DELIVERY_MISSING: "Сначала прикрепите к биту ссылку или загрузите ZIP.",
    ORDER_NOT_FOUND: "Заявка не найдена.", BEAT_NOT_FOUND: "Бит не найден.",
    ORDER_CANNOT_CANCEL: "Эту заявку уже нельзя отозвать.",
    ORDER_PAYMENT_IN_PROGRESS: "Платёж уже обрабатывается. Дождитесь завершения проверки.",
    BEAT_RESERVED: "Бит уже забронирован другим покупателем.", BEAT_NOT_AVAILABLE: "Бит продан или недоступен.",
    BEAT_PAYMENT_PENDING: "По этому биту уже оформляется оплата.", ORDER_NOT_READY: "Сначала заполните данные для лицензии и примите условия.",
    INSUFFICIENT_POINTS: "Для бесплатного бита нужно 100 поинтов. Проверьте баланс.", NOT_A_POINTS_ORDER: "Сначала выберите обмен 100 поинтов при оформлении заявки.", BAD_CURSOR: "Неверная страница сообщений.",
  };
  return NextResponse.json({ error: messages[reason] || "Не удалось выполнить действие. Повторите попытку.", code: reason in messages ? reason : "REQUEST_FAILED" }, { status: reason === "ORDER_NOT_FOUND" || reason === "BEAT_NOT_FOUND" ? 404 : reason in messages ? 409 : 500, headers: { "Cache-Control": "no-store" } });
}
