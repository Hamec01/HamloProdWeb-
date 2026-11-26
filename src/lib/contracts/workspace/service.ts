import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/client";
import { getSellerIdentity } from "@/lib/contracts/seller";
import { licenseSellerSchema } from "@/lib/validations/license-seller";
import {
  contractDraftSchema,
  decimalMinor,
  draftIssues,
  type ContractDraftData,
} from "../workspace-schema";
import { renderExclusiveLicenseBilingual } from "../templates/exclusive-license-bilingual";
import { formatMarketMoney } from "@/lib/market";
import { preparedBeatDelivery } from "@/lib/delivery/beat-delivery";
import { lockBeatRow, systemMessage } from "@/lib/orders/reservations";
import { lockBeatForExclusiveSale } from "@/lib/orders/exclusive-sale";
import { awardSalePoints } from "@/lib/loyalty/award-sale";
import { ensureOrderLicense } from "../issue";
import { sendOrderReceipt } from "../receipt-email";

export class WorkspaceError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}
export async function loadDraft(id: string) {
  const draft = await prisma.adminContractDraft.findUnique({ where: { id } });
  if (!draft) throw new WorkspaceError("Черновик не найден", 404);
  return {
    ...draft,
    payload: contractDraftSchema.parse(draft.payload),
    sellerSnapshot: licenseSellerSchema.parse(draft.sellerSnapshot),
  };
}
function checkSignature(data: ContractDraftData) {
  if (!data.buyerSignature) return;
  const bytes = Buffer.from(data.buyerSignature.split(",")[1], "base64");
  const png = bytes
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (bytes.length > 500000 || !(png || jpeg))
    throw new WorkspaceError(
      "Выберите подпись PNG/JPEG размером до 500 КБ",
      400,
    );
}
export async function saveDraft(
  actorId: string,
  payload: ContractDraftData,
  id?: string,
  version?: number,
) {
  checkSignature(payload);
  if (
    payload.contactId &&
    !(await prisma.buyerContact.findUnique({
      where: { id: payload.contactId },
      select: { id: true },
    }))
  )
    throw new WorkspaceError("Карточка покупателя не найдена", 404);
  if (!id) {
    const sellerSnapshot = await getSellerIdentity();
    return prisma.adminContractDraft.create({
      data: {
        id: randomUUID(),
        createdById: actorId,
        contactId: payload.contactId,
        payload: payload as Prisma.InputJsonValue,
        sellerSnapshot: sellerSnapshot as Prisma.InputJsonValue,
      },
    });
  }
  if (!Number.isInteger(version) || !version || version < 1)
    throw new WorkspaceError("Укажите версию черновика", 400);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.adminContractDraft.updateMany({
      where: { id, version, state: "draft" },
      data: {
        payload: payload as Prisma.InputJsonValue,
        contactId: payload.contactId,
        version: { increment: 1 },
      },
    });
    if (!updated.count)
      throw new WorkspaceError(
        "Черновик изменён в другой вкладке или уже активирован. Обновите страницу.",
      );
    return tx.adminContractDraft.findUniqueOrThrow({ where: { id } });
  });
}
export async function renderDraft(id: string, watermark = true) {
  const draft = await loadDraft(id);
  const beat = draft.payload.beatId
    ? await prisma.beat.findUnique({ where: { id: draft.payload.beatId } })
    : null;
  const html = renderWorkspaceHtml(draft, beat);
  return watermark
    ? html
        .replace(
          "</style>",
          "body::before{content:'ЧЕРНОВИК / DRAFT';position:fixed;top:40%;left:5%;font-size:64pt;font-weight:bold;opacity:.12;transform:rotate(-30deg);pointer-events:none} .draft-banner{padding:14px;background:#eee;border:2px solid #555;text-align:center;font-weight:bold}</style>",
        )
        .replace(
          /(<main[^>]*>)/,
          '$1<div class="draft-banner">ЧЕРНОВИК — НЕ ПОДТВЕРЖДАЕТ ПРОДАЖУ / DRAFT</div>',
        )
    : html;
}
export function renderWorkspaceHtml(
  draft: Awaited<ReturnType<typeof loadDraft>>,
  beat: { title: string; caseNumber: string; id: string } | null,
) {
  const p = draft.payload,
    date = new Date(p.contractDate + "T12:00:00Z");
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== p.contractDate
  )
    throw new WorkspaceError("Проверьте дату договора", 400);
  const amount = decimalMinor(p.amount);
  return renderExclusiveLicenseBilingual({
    ...draft.sellerSnapshot,
    contract_number: `HP-${draft.id.toUpperCase()}`,
    date_ru: new Intl.DateTimeFormat("ru-RU", {
      dateStyle: "long",
      timeZone: "Europe/Berlin",
    }).format(date),
    date_en: new Intl.DateTimeFormat("en-US", {
      dateStyle: "long",
      timeZone: "Europe/Berlin",
    }).format(date),
    beat_title: beat?.title || "Бит не выбран / Beat not selected",
    beat_catalog_number: beat?.caseNumber || "—",
    canonical_beat_id: beat?.id || "—",
    price:
      amount === null
        ? "________________"
        : formatMarketMoney(amount / 100, p.currency, "ru"),
    currency: p.currency,
    buyer_full_name: p.buyer.fullName,
    buyer_city: p.buyer.city,
    buyer_country: p.buyer.country,
    buyer_email: p.buyer.email,
    buyer_phone: p.buyer.phone,
    buyer_stage_name: p.buyer.stageName,
    payment_method: p.paymentMethod,
    payment_reference: p.paymentReference,
    buyer_acceptance_at: p.termsConfirmed
      ? draft.updatedAt.toISOString()
      : null,
    mode: "partial",
    workspace: p,
  });
}

export async function activateDraft(
  id: string,
  version: number,
  actorId: string,
) {
  const outcome = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM admin_contract_drafts WHERE id=${id}::uuid FOR UPDATE`;
      const raw = await tx.adminContractDraft.findUnique({ where: { id } });
      if (!raw) throw new WorkspaceError("Черновик не найден", 404);
      if (raw.state === "activated" && raw.orderId)
        return { orderId: raw.orderId, duplicate: true };
      if (raw.version !== version)
        throw new WorkspaceError(
          "Черновик изменён. Обновите данные перед активацией.",
        );
      const payload = contractDraftSchema.parse(raw.payload),
        sellerSnapshot = licenseSellerSchema.parse(raw.sellerSnapshot);
      const issues = draftIssues(payload);
      if (issues.length) throw new WorkspaceError(issues.join(". "));
      await lockBeatRow(tx, payload.beatId!);
      const beat = await tx.beat.findUniqueOrThrow({
        where: { id: payload.beatId! },
      });
      if (
        beat.reservationOrderId &&
        (!beat.reservationExpiresAt || beat.reservationExpiresAt > new Date())
      )
        throw new WorkspaceError(
          "У бита есть заявка с бронью. Подтвердите её в разделе продаж, чтобы сохранить принятый договор.",
        );
      const delivery = await preparedBeatDelivery(tx, beat.id);
      const contact = payload.contactId
        ? await tx.buyerContact.findUnique({ where: { id: payload.contactId } })
        : null;
      const userId = payload.buyerUserId || contact?.userId;
      const user = userId
        ? await tx.user.findUnique({
            where: { id: userId },
            select: { id: true, email: true },
          })
        : payload.buyer.email
          ? await tx.user.findFirst({
              where: {
                email: payload.buyer.email.toLowerCase(),
                emailVerifiedAt: { not: null },
              },
              select: { id: true, email: true },
            })
          : null;
      if (userId && !user)
        throw new WorkspaceError("Выбранный аккаунт не найден");
      if (
        user &&
        payload.buyer.email &&
        user.email.toLowerCase() !== payload.buyer.email.toLowerCase()
      )
        throw new WorkspaceError(
          "Email договора не совпадает с выбранным аккаунтом",
        );
      if (user && !payload.buyer.email) payload.buyer.email = user.email;
      const amountMinor = decimalMinor(payload.amount)!;
      const html = renderWorkspaceHtml(
        { ...raw, payload, sellerSnapshot },
        beat,
      );
      if (!(await lockBeatForExclusiveSale(tx, beat.id, user?.id)))
        throw new WorkspaceError(
          "Бит уже продан, забронирован или ожидает оплаты",
        );
      const now = new Date();
      await tx.order.create({
        data: {
          id,
          beatId: beat.id,
          buyerUserId: user?.id,
          buyerEmail: payload.buyer.email,
          buyerName: payload.buyer.fullName,
          buyerFullName: payload.buyer.fullName,
          buyerStageName: payload.buyer.stageName,
          buyerCountry: payload.buyer.country,
          buyerCity: payload.buyer.city,
          buyerPhone: payload.buyer.phone,
          amountMinor,
          basePrice: Math.floor(amountMinor / 100),
          finalPrice: Math.floor(amountMinor / 100),
          basePriceUsd:
            payload.currency === "USD" ? Math.floor(amountMinor / 100) : 0,
          finalPriceUsd:
            payload.currency === "USD" ? Math.floor(amountMinor / 100) : 0,
          currency: payload.currency,
          market: payload.currency === "RUB" ? "ru" : "global",
          provider: "contact",
          paymentProvider: "contact",
          paymentExternalId: payload.paymentReference || `manual-${id}`,
          status: "paid",
          paidAt: now,
          termsAcceptedAt: now,
          personalDataConsentAt: now,
          licenseType: "exclusive",
          contractLanguage: payload.languageOrder === "ru_first" ? "ru" : "en",
          contractTemplateType: "workspace_bilingual",
          ...delivery,
          contract: {
            create: {
              beatId: beat.id,
              buyerEmail: payload.buyer.email,
              htmlSnapshot: html,
            },
          },
        },
      });
      await awardSalePoints(tx, id);
      await systemMessage(
        tx,
        id,
        "Продавец оформил и подтвердил ручную продажу. PDF и файл доступны в заказе.",
      );
      await tx.adminContractDraft.update({
        where: { id },
        data: {
          state: "activated",
          orderId: id,
          version: { increment: 1 },
          payload: payload as Prisma.InputJsonValue,
        },
      });
      // Administrative attestation is recorded as such, never as buyer online acceptance.
      await tx.orderMessage.create({
        data: {
          orderId: id,
          authorRole: "system",
          text: `Оформлено администратором ${actorId}; согласие покупателя подтверждено продавцом.`,
        },
      });
      return { orderId: id, duplicate: false };
    },
    { timeout: 15000 },
  );
  let pdfReady = false;
  try {
    await ensureOrderLicense(outcome.orderId);
    pdfReady = true;
  } catch {
    /* Paid sale remains recoverable through the issued-contract history. */
  }
  const email = pdfReady ? await sendOrderReceipt(outcome.orderId) : null;
  return { ...outcome, pdfReady, emailStatus: email?.status || null };
}
