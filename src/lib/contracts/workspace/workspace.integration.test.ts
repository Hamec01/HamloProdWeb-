import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { prisma } from "@/lib/db/client";
import {
  blankContact,
  blankContractDraft,
  contractDraftSchema,
  decimalMinor,
  draftIssues,
} from "../workspace-schema";
import { activateDraft, loadDraft, renderDraft, saveDraft } from "./service";
import { importContacts } from "./contacts";
import { renderPdfFromHtml } from "../pdf-storage";
import { ContaboS3Storage } from "@/lib/storage/contabo-s3-storage";
import { sendOrderReceipt } from "../receipt-email";
import {
  resolveOrderFinalPrice,
  resolveOrderCurrency,
} from "@/lib/orders/pricing";
import { toOrderRow } from "@/lib/orders/order-row";
const enabled = process.env.WORKSPACE_INTEGRATION_TEST === "1";
test(
  "contract workspace: drafts, money, consent gates, final PDF, account points, retry races and no-email contacts",
  { skip: !enabled, timeout: 180000 },
  async (t) => {
    assert.equal(
      new URL(process.env.DATABASE_URL!).pathname,
      "/hamloprod_contract_workspace_test",
    );
    assert.equal(process.env.RESEND_API_KEY, "");
    const objects = new Map<string, Uint8Array>();
    const put = ContaboS3Storage.prototype.putObject,
      sign = ContaboS3Storage.prototype.createSignedDownloadUrl;
    ContaboS3Storage.prototype.putObject = async (input) => {
      objects.set(input.key, input.body as Uint8Array);
      return {
        key: input.key,
        visibility: input.visibility,
        contentType: input.contentType,
        contentLength: input.contentLength,
      };
    };
    ContaboS3Storage.prototype.createSignedDownloadUrl = async (input) => ({
      url: `https://fixture.invalid/${input.key}`,
      expiresAt: new Date(Date.now() + 900000).toISOString(),
    });
    const users: string[] = [],
      beats: string[] = [],
      drafts: string[] = [],
      contacts: string[] = [];
    t.after(async () => {
      ContaboS3Storage.prototype.putObject = put;
      ContaboS3Storage.prototype.createSignedDownloadUrl = sign;
      await prisma.adminContractDraft.deleteMany({
        where: { id: { in: drafts } },
      });
      await prisma.order.deleteMany({ where: { beatId: { in: beats } } });
      await prisma.beat.deleteMany({ where: { id: { in: beats } } });
      await prisma.buyerContact.deleteMany({ where: { id: { in: contacts } } });
      await prisma.user.deleteMany({ where: { id: { in: users } } });
      await prisma.$disconnect();
    });
    const actor = await prisma.user.create({
      data: { email: `admin-${randomUUID()}@example.invalid`, role: "ADMIN" },
    });
    users.push(actor.id);
    const account = await prisma.user.create({
      data: {
        email: `buyer-${randomUUID()}@example.invalid`,
        emailVerifiedAt: new Date(),
      },
    });
    users.push(account.id);
    const makeBeat = async (delivery = true) => {
      const id = randomUUID();
      const b = await prisma.beat.create({
        data: {
          slug: `workspace-${id}`,
          title: "Workspace <Beat>",
          caseNumber: `QA-${id}`,
          genre: "trap",
          status: "available",
          priceUsd: 20,
          priceRub: 2000,
          ...(delivery
            ? {
                delivery: {
                  create: {
                    url: "https://drive.google.com/file/d/fixture/view",
                  },
                },
              }
            : {}),
        },
      });
      beats.push(b.id);
      return b;
    };
    const initial = blankContractDraft();
    const first = await makeBeat();
    initial.beatId = first.id;
    initial.buyer = {
      ...blankContact,
      fullName: "Contact <script>alert(1)</script>",
      country: "UK",
      city: "Bedford",
      address: "Private address",
    };
    initial.amount = "20,25";
    initial.currency = "EUR";
    initial.paymentStatus = "PAID";
    initial.samplesStatus = "NONE_VERIFIED";
    initial.priorStatus = "NONE_VERIFIED";
    initial.contentIdStatus = "NOT_ENROLLED";
    initial.composerName = "Composer name";
    initial.composerShare = "25";
    initial.writerShare = "50";
    initial.otherWriters = "Guest writer";
    initial.otherShare = "25";
    initial.splitsAgreed = true;
    initial.termsConfirmed = true;
    initial.dataConsentConfirmed = true;
    initial.newSongTitle = "My new song";
    initial.newMasterIsrc = "NEW-MASTER-123";
    initial.originalIsrc = "OLD-MASTER-123";
    initial.originalIswc = "ISWC-123";
    initial.spotifyUrl = "https://open.spotify.com/track/fixture";
    initial.retainedConfirmed = true;
    initial.languageOrder = "ru_first";
    initial.proSociety = "PRO fixture";
    initial.publisher = "Publisher fixture";
    initial.comments = "Frozen special term";
    assert.equal(decimalMinor("0.01"), 1);
    assert.equal(decimalMinor("20,25"), 2025);
    assert.equal(decimalMinor("1.001"), null);
    assert.equal(decimalMinor("1e2"), null);
    assert.equal(draftIssues(initial).length, 0);
    assert.ok(draftIssues({ ...initial, splitsAgreed: false }).length);
    assert.ok(draftIssues({ ...initial, termsConfirmed: false }).length);
    assert.ok(draftIssues({ ...initial, contentIdStatus: "ENROLLED" }).length);
    assert.equal(
      contractDraftSchema.safeParse({ ...initial, passport: "x" }).success,
      false,
    );
    let draft = await saveDraft(actor.id, initial);
    drafts.push(draft.id);
    await assert.rejects(saveDraft(actor.id, initial, draft.id), /версию/);
    const rendered = await renderDraft(draft.id);
    for (const value of [
      "DRAFT",
      "Private address",
      "My new song",
      "NEW-MASTER-123",
      "OLD-MASTER-123",
      "ISWC-123",
      "PRO fixture",
      "Publisher fixture",
      "Guest writer (25%)",
      "Frozen special term",
      "20,25",
    ])
      assert.ok(rendered.includes(value), value);
    assert.ok(!rendered.includes("<script>alert"));
    assert.ok(
      rendered.indexOf('article lang="ru"') <
        rendered.indexOf('article lang="en"'),
    );
    assert.equal(await prisma.order.count({ where: { beatId: first.id } }), 0);
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: first.id } })).status,
      "available",
    );
    assert.equal(objects.size, 0);
    assert.equal(
      await prisma.beatPurchase.count({ where: { userId: account.id } }),
      0,
    );
    draft = await saveDraft(actor.id, initial, draft.id, draft.version);
    await assert.rejects(
      saveDraft(actor.id, initial, draft.id, draft.version - 1),
      /другой вкладке/,
    );
    const pdf = await renderPdfFromHtml(rendered);
    assert.equal(Buffer.from(pdf).subarray(0, 5).toString(), "%PDF-");
    await writeFile("/tmp/hamlo-workspace-draft.pdf", pdf);
    assert.ok(pdf.byteLength > 20000);
    const noEmail = await activateDraft(draft.id, draft.version, actor.id);
    assert.equal(noEmail.pdfReady, true);
    assert.equal(noEmail.emailStatus, "skipped");
    const frozen = await prisma.order.findUniqueOrThrow({
      where: { id: draft.id },
      include: { contract: true },
    });
    assert.equal(frozen.amountMinor, 2025);
    assert.equal(frozen.buyerEmail, "");
    assert.equal(resolveOrderFinalPrice(toOrderRow(frozen)), 20.25);
    assert.equal(resolveOrderCurrency(toOrderRow(frozen)), "EUR");
    assert.ok(!frozen.contract!.htmlSnapshot.includes("DRAFT"));
    assert.equal(
      frozen.deliveryMp3Url,
      "https://drive.google.com/file/d/fixture/view",
    );
    assert.equal(frozen.deliveryArchiveKey, null);
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: first.id } }))
        .availableForDownload,
      false,
    );
    assert.equal(
      (await activateDraft(draft.id, draft.version, actor.id)).duplicate,
      true,
    );
    await assert.rejects(
      saveDraft(actor.id, initial, draft.id, draft.version),
      /активирован/,
    );
    await prisma.beat.update({
      where: { id: first.id },
      data: { title: "Changed after sale" },
    });
    assert.equal(
      (
        await prisma.contract.findUniqueOrThrow({
          where: { orderId: draft.id },
        })
      ).htmlSnapshot,
      frozen.contract!.htmlSnapshot,
    );
    assert.equal(
      await prisma.orderReceiptEmail.count({ where: { orderId: draft.id } }),
      0,
    );
    const missing = await makeBeat(false);
    const missingDraft = await saveDraft(actor.id, {
      ...initial,
      beatId: missing.id,
    });
    drafts.push(missingDraft.id);
    await assert.rejects(
      activateDraft(missingDraft.id, 1, actor.id),
      /BEAT_DELIVERY_MISSING/,
    );
    assert.equal(
      (await prisma.beat.findUniqueOrThrow({ where: { id: missing.id } }))
        .status,
      "available",
    );
    const zipBeat = await makeBeat(false);
    await prisma.beat.update({
      where: { id: zipBeat.id },
      data: { archiveKey: "qa-fixture/not-an-actual-object.zip" },
    });
    const accountDraft = await saveDraft(actor.id, {
      ...initial,
      beatId: zipBeat.id,
      buyerUserId: account.id,
      buyer: { ...initial.buyer, email: account.email },
      amount: "0.01",
    });
    drafts.push(accountDraft.id);
    const activated = await Promise.all([
      activateDraft(accountDraft.id, 1, actor.id),
      activateDraft(accountDraft.id, 1, actor.id),
    ]);
    assert.equal(activated.filter((x) => x.duplicate).length, 1);
    assert.equal(
      (
        await prisma.loyaltyPoint.findUniqueOrThrow({
          where: { userId: account.id },
        })
      ).points,
      25,
    );
    assert.equal(
      await prisma.beatPurchase.count({ where: { userId: account.id } }),
      1,
    );
    const ledger = await prisma.beatPurchase.findFirstOrThrow({
      where: { orderId: accountDraft.id },
    });
    assert.equal(ledger.amountMinor, 1);
    assert.equal(ledger.currency, "EUR");
    assert.equal(
      (await prisma.order.findUniqueOrThrow({ where: { id: accountDraft.id } }))
        .deliveryArchiveKey,
      "qa-fixture/not-an-actual-object.zip",
    );
    const competing = await makeBeat();
    const a = await saveDraft(actor.id, { ...initial, beatId: competing.id }),
      b = await saveDraft(actor.id, { ...initial, beatId: competing.id });
    drafts.push(a.id, b.id);
    const race = await Promise.allSettled([
      activateDraft(a.id, 1, actor.id),
      activateDraft(b.id, 1, actor.id),
    ]);
    assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal(
      await prisma.order.count({
        where: { beatId: competing.id, status: "paid" },
      }),
      1,
    );
    const record = {
      importKey: `qa-${randomUUID()}`,
      data: {
        ...blankContact,
        fullName: "Standalone QA Contact",
        stageName: "Alias",
        country: "Россия",
      },
    };
    const before = await prisma.user.count();
    assert.deepEqual(await importContacts([record]), { added: 1, existing: 0 });
    const c = await prisma.buyerContact.findUniqueOrThrow({
      where: { importKey: record.importKey },
    });
    contacts.push(c.id);
    assert.equal(c.email, null);
    assert.equal(c.userId, null);
    await prisma.buyerContact.update({
      where: { id: c.id },
      data: { notes: "Keep admin edits" },
    });
    assert.deepEqual(await importContacts([record]), { added: 0, existing: 1 });
    assert.equal(await prisma.user.count(), before);
    assert.equal(
      (await prisma.buyerContact.findUniqueOrThrow({ where: { id: c.id } }))
        .notes,
      "Keep admin edits",
    );
    assert.equal((await sendOrderReceipt(frozen.id)).status, "skipped");
    assert.equal((await loadDraft(draft.id)).state, "activated");
    console.info(
      "PASS: real draft and final PDFs; local storage fixture; no real email or payments sent",
    );
  },
);
