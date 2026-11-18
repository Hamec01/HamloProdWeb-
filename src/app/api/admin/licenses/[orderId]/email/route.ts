import { NextResponse } from "next/server";
import { z } from "zod";
import { userAdminGuard, privateHeaders } from "@/lib/users/http";
import { sendOrderReceipt } from "@/lib/contracts/receipt-email";
export const runtime = "nodejs";
export const maxDuration = 120;
const schema = z.object({ requestId: z.uuid() }).strict();
export async function POST(request: Request, { params }: { params: Promise<{ orderId: string }> }) {
  const guard = await userAdminGuard(request, true);
  if (!guard.ok) return guard.response;
  const { orderId } = await params;
  const input = schema.safeParse(await request.json().catch(() => null));
  if (!z.uuid().safeParse(orderId).success || !input.success) return NextResponse.json({ error: "Некорректный запрос." }, { status: 400, headers: privateHeaders });
  const result = await sendOrderReceipt(orderId, input.data.requestId);
  if (result.status === "sent") return NextResponse.json({ status: "sent" }, { headers: privateHeaders });
  if (result.status === "pending") return NextResponse.json({ status: "pending", error: "Письмо уже отправляется. Проверьте статус чуть позже." }, { status: 202, headers: privateHeaders });
  const messages: Record<string, string> = {
    ORDER_NOT_PAID: "Письмо доступно только для оплаченной эксклюзивной лицензии.",
    MAIL_NOT_CONFIGURED: "Отправка почты пока не настроена.",
    MAIL_HTTP_403: "Почтовый сервис отклонил отправителя. Проверьте домен hello@hamloprod.org в Resend.",
    MAIL_HTTP_429: "Превышен лимит почтового сервиса. Повторите позже.",
    DELIVERY_REVIEW_REQUIRED: "Старая попытка требует проверки. Нажмите повторную отправку, чтобы создать новое письмо.",
  };
  return NextResponse.json({ status: "failed", errorCode: result.errorCode, error: messages[result.errorCode || ""] || "Не удалось отправить письмо. PDF и ссылка доступны для скачивания; попробуйте отправить письмо позже." }, { status: result.errorCode === "ORDER_NOT_PAID" ? 409 : 503, headers: privateHeaders });
}
