import { Buffer } from "node:buffer";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { contractPdfDownload } from "./download";

export const RECEIPT_FROM = "HamloProd <hello@hamloprod.org>";
const site = "https://hamloprod.org";
const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

type ReceiptInput = { orderId: string; email: string; title: string; deliveryUrl: string | null; hasZip: boolean; language: string; pdf: Uint8Array };
export function buildReceiptEmail(input: ReceiptInput) {
  const ru = input.language !== "en";
  const orderUrl = `${site}/orders/${input.orderId}`;
  let fileUrl: string | null = null;
  try { const url = new URL(input.deliveryUrl || ""); if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) fileUrl = url.href; } catch {}
  const lines = [ru ? "Спасибо за покупку бита!" : "Thank you for your beat purchase!", "", input.title, "", ru ? "PDF лицензии прикреплён к письму. Сохрани его: документ можно открыть без входа на сайт." : "Your PDF license is attached. Save it: the document opens without signing in to the website."];
  if (fileUrl) lines.push("", `${ru ? "Файл бита" : "Beat file"}: ${fileUrl}`);
  if (input.hasZip) lines.push("", ru ? "ZIP бита доступен в оплаченном заказе после входа в аккаунт." : "The beat ZIP is available in your paid order after signing in.");
  lines.push("", `${ru ? "Заказ и переписка" : "Order and messages"}: ${orderUrl}`, "", ru ? "Вопросы? Напиши на hello@hamloprod.org." : "Questions? Write to hello@hamloprod.org.", "", "HamloProd");
  const text = lines.join("\n");
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#171717;line-height:1.6"><main style="max-width:600px;margin:auto;padding:24px"><h1>${ru ? "Твой бит и лицензия" : "Your beat and license"}</h1><h2>${escapeHtml(input.title)}</h2><p>${escapeHtml(lines[4])}</p>${fileUrl ? `<p><a href="${escapeHtml(fileUrl)}">${ru ? "Открыть файл бита" : "Open beat file"}</a></p>` : ""}${input.hasZip ? `<p>${ru ? "ZIP можно скачать в оплаченном заказе после входа в аккаунт." : "Download the ZIP from your paid order after signing in."}</p>` : ""}<p><a href="${orderUrl}">${ru ? "Заказ и переписка" : "Order and messages"}</a></p><p>hello@hamloprod.org<br>HamloProd</p></main></body></html>`;
  return { from: RECEIPT_FROM, to: [input.email], reply_to: "hello@hamloprod.org", subject: `${ru ? "Твой бит и лицензия" : "Your beat and license"} — ${input.title.replace(/[\r\n]/g, " ").slice(0, 180)}`, text, html, attachments: [{ filename: `HamloProd-${input.orderId}.pdf`, content: Buffer.from(input.pdf).toString("base64") }] };
}

export type ReceiptResult = { status: "sent" | "pending" | "failed" | "skipped"; errorCode?: string };
type ReceiptDeps = { db: typeof prisma; pdfDownload: typeof contractPdfDownload; fetchImpl: typeof fetch; apiKey: string | undefined };
const defaults = (): ReceiptDeps => ({ db: prisma, pdfDownload: contractPdfDownload, fetchImpl: fetch, apiKey: process.env.RESEND_API_KEY?.trim() });

/** Payment has already committed. An immutable payload and provider key make
 * webhook retries safe; explicit resends use a fresh administrator request ID. */
export async function sendOrderReceipt(orderId: string, requestKey = "automatic", deps: ReceiptDeps = defaults()): Promise<ReceiptResult> {
  const dedupeKey = `${requestKey}/${orderId}`;
  let jobId: string | null = null;
  try {
    const order = await deps.db.order.findUnique({ where: { id: orderId }, select: { status: true, licenseType: true, buyerEmail: true, contractLanguage: true, deliveryMp3Url: true, deliveryArchiveKey: true, beat: { select: { title: true } } } });
    if (!order || !["paid", "pending_free_checkout"].includes(order.status) || order.licenseType !== "exclusive") return { status: "failed", errorCode: "ORDER_NOT_PAID" };
    if (!order.buyerEmail?.trim()) return { status: "skipped", errorCode: "NO_EMAIL" };
    if (!deps.apiKey) return { status: "failed", errorCode: "MAIL_NOT_CONFIGURED" };
    let job = await deps.db.orderReceiptEmail.findUnique({ where: { dedupeKey } });
    if (!job) {
      const response = await deps.pdfDownload(orderId);
      const pdf = new Uint8Array(await response.arrayBuffer());
      if (Buffer.from(pdf.subarray(0, 5)).toString() !== "%PDF-" || pdf.byteLength > 15 * 1024 ** 2) throw Error("INVALID_PDF_ATTACHMENT");
      const payload = buildReceiptEmail({ orderId, email: order.buyerEmail, title: order.beat.title, language: order.contractLanguage, deliveryUrl: order.deliveryMp3Url, hasZip: Boolean(order.deliveryArchiveKey), pdf });
      job = await deps.db.orderReceiptEmail.upsert({ where: { dedupeKey }, create: { orderId, dedupeKey, payload: payload as Prisma.InputJsonValue }, update: {} });
    }
    jobId = job.id;
    if (job.status === "sent") return { status: "sent" };
    if (job.firstAttemptAt && Date.now() - job.firstAttemptAt.getTime() > 23 * 3600 * 1000) return { status: "failed", errorCode: "DELIVERY_REVIEW_REQUIRED" };
    const now = new Date();
    const claim = await deps.db.orderReceiptEmail.updateMany({ where: { id: job.id, OR: [{ status: { in: ["pending", "failed"] } }, { status: "sending", claimedAt: { lt: new Date(Date.now() - 120000) } }] }, data: { status: "sending", claimedAt: now, firstAttemptAt: job.firstAttemptAt ?? now, errorCode: "SENDING", attempts: { increment: 1 } } });
    if (!claim.count) return { status: "pending" };
    let response: Response;
    try {
      response = await deps.fetchImpl("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${deps.apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `beat-receipt/${job.id}` }, body: JSON.stringify(job.payload), signal: AbortSignal.timeout(20000) });
    } catch { throw Error("DELIVERY_UNCERTAIN"); }
    const result = await response.json().catch(() => null) as { id?: string } | null;
    if (!response.ok) throw Error(`MAIL_HTTP_${response.status}`);
    if (!result?.id) throw Error("DELIVERY_UNCERTAIN");
    await deps.db.orderReceiptEmail.update({ where: { id: job.id }, data: { status: "sent", sentAt: new Date(), providerId: result.id, errorCode: null } });
    return { status: "sent" };
  } catch (error) {
    const code = error instanceof Error && /^(?:MAIL_HTTP_\d+|DELIVERY_UNCERTAIN|INVALID_PDF_ATTACHMENT)$/.test(error.message) ? error.message : "RECEIPT_FAILED";
    if (jobId) await deps.db.orderReceiptEmail.updateMany({ where: { id: jobId, status: "sending" }, data: { status: "failed", errorCode: code } }).catch(() => {});
    console.warn("[receipt-email] delivery incomplete", { orderId, code });
    return { status: "failed", errorCode: code };
  }
}
