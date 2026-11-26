// Run only against isolated QA DB, local built server on :3491, and disabled mail.
import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
assert.equal(
  new URL(process.env.DATABASE_URL).pathname,
  "/hamloprod_contract_workspace_test",
);
assert.equal(process.env.RESEND_API_KEY, "");
const db = new PrismaClient(),
  base = "http://localhost:3491",
  tag = randomBytes(5).toString("hex");
const userIds = [],
  beatIds = [],
  contactIds = [],
  keys = new Set(),
  errors = [];
const out = "/tmp/hamlo-contract-workspace-browser";
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: await chromium.executablePath(),
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--disable-software-rasterizer",
    "--no-zygote",
  ],
  headless: true,
  protocolTimeout: 30000,
});
async function session(role, scope) {
  const user = await db.user.create({
    data: {
      email: `qa-workspace-${role.toLowerCase()}-${scope}-${tag}@example.invalid`,
      displayName: `QA ${role}`,
      role,
      emailVerifiedAt: new Date(),
    },
  });
  userIds.push(user.id);
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: {
      userId: user.id,
      scope,
      tokenHash: createHmac("sha256", process.env.SESSION_SECRET)
        .update(token)
        .digest("hex"),
      expiresAt: new Date(
        Date.now() + (scope === "admin" ? 7 * 3600000 : 29 * 86400000),
      ),
    },
  });
  return { user, token };
}
async function setupPage(token, scope = "admin") {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("pageerror", (e) => errors.push(e.message));
  await context.setCookie(
    {
      name: scope === "admin" ? "__Host-hp_admin_session" : "__Host-hp_session",
      value: token,
      url: base,
      secure: true,
      httpOnly: true,
      path: "/",
      sameSite: "Lax",
    },
    { name: "hp_locale", value: "ru", url: base },
  );
  page.on("domcontentloaded", () => {
    void page
      .addStyleTag({
        content:
          "*,*::before,*::after{animation:none!important;transition:none!important;filter:none!important;backdrop-filter:none!important}",
      })
      .catch(() => {});
  });
  return page;
}
async function control(page, label) {
  const h = await page.waitForFunction(
    (label) =>
      [...document.querySelectorAll("label")]
        .find((e) => e.textContent.trim().startsWith(label))
        ?.querySelector("input,select,textarea"),
    {},
    label,
  );
  return h.asElement();
}
async function fill(page, label, value) {
  const h = await control(page, label);
  await h.click({ clickCount: 3 });
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyA");
  await page.keyboard.up("Control");
  await h.type(value);
  await h.dispose();
}
async function select(page, label, value) {
  const h = await control(page, label);
  await h.select(value);
  await h.dispose();
}
async function check(page, label) {
  const h = await control(page, label);
  if (!(await h.evaluate((e) => e.checked))) await h.click();
  await h.dispose();
}
async function click(page, text, root = "body") {
  const h = await page.waitForFunction(
    (text, root) =>
      [...document.querySelector(root).querySelectorAll("button")].find(
        (e) => e.textContent.trim() === text && !e.disabled,
      ),
    {},
    text,
    root,
  );
  await h.asElement().click();
  await h.dispose();
}
async function api(page, path, method = "GET", body) {
  return page.evaluate(
    async (path, method, body) => {
      const r = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return {
        status: r.status,
        cache: r.headers.get("cache-control"),
        body: await r.json(),
      };
    },
    path,
    method,
    body,
  );
}
try {
  const admin = await session("ADMIN", "admin"),
    editor = await session("EDITOR", "admin"),
    buyer = await session("USER", "public");
  const page = await setupPage(admin.token);
  const id = randomBytes(7).toString("hex");
  const beat = await db.beat.create({
    data: {
      title: `Browser Contract ${tag}`,
      slug: `browser-contract-${id}`,
      caseNumber: `QA-${id}`,
      genre: "trap",
      status: "available",
      priceUsd: 20,
      priceRub: 2000,
    },
  });
  beatIds.push(beat.id);
  await page.goto(`${base}/admin/customers`, { waitUntil: "domcontentloaded" });
  await click(page, "+ Добавить покупателя");
  await fill(page, "Имя и фамилия *", `Browser Contact ${tag}`);
  await fill(page, "Псевдоним", "BrowserAlias");
  await fill(page, "Страна", "UK");
  await fill(page, "Город", "Bedford");
  await click(page, "Сохранить", "dialog[open]");
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  const contact = await db.buyerContact.findFirstOrThrow({
    where: { fullName: `Browser Contact ${tag}` },
  });
  contactIds.push(contact.id);
  assert.equal(contact.email, null);
  assert.equal(contact.userId, null);
  await page.goto(`${base}/admin/contracts/new`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForSelector('input[type="date"]');
  await page.waitForFunction(() =>
    [...document.querySelectorAll("input")].some((e) =>
      Object.keys(e).some((k) => k.startsWith("__reactProps$")),
    ),
  );
  await fill(page, "Поиск по названию или CASE", tag);
  await click(
    page,
    `${beat.caseNumber} — ${beat.title}available · $20 / 2000 ₽`,
  );
  await fill(page, "Покупатель из базы", tag);
  const party = await page.waitForFunction(
    (tag) =>
      [...document.querySelectorAll("button")].find(
        (e) =>
          e.textContent.includes(`Browser Contact ${tag}`) &&
          e.textContent.includes("Карточка покупателя"),
      ),
    {},
    tag,
  );
  await party.asElement().click();
  assert.equal(
    await (await control(page, "Имя и фамилия *")).evaluate((e) => e.value),
    `Browser Contact ${tag}`,
  );
  const delivery = await page.waitForSelector(
    "[data-beat-delivery-url]:not(:disabled)",
  );
  await delivery.type("https://drive.google.com/file/d/browser-fixture/view");
  await click(page, "Сохранить ссылку");
  await page.waitForFunction(() =>
    document.body.textContent.includes("Ссылка сохранена."),
  );
  await select(page, "Сэмплы", "NONE_VERIFIED");
  await select(page, "Предыдущие лицензии", "NONE_VERIFIED");
  await select(page, "Content ID /", "NOT_ENROLLED");
  await select(page, "Статус оплаты", "PAID");
  await fill(page, "Доля композитора", "0");
  await fill(page, "Доля автора текста", "100");
  await check(page, "Доли согласованы");
  await check(page, "Покупатель получил договор");
  await check(page, "Покупатель согласен на обработку");
  await fill(page, "Название новой песни", "Browser Song");
  await select(page, "Валюта ручной продажи", "EUR");
  await fill(page, "Сумма договора", "20,25");
  await click(page, "Сохранить черновик");
  await page.waitForFunction(() =>
    document.body.textContent.includes("Черновик сохранён."),
  );
  const draft = await db.adminContractDraft.findFirstOrThrow({
    where: { createdById: admin.user.id },
  });
  assert.equal(await db.order.count({ where: { id: draft.id } }), 0);
  assert.equal(
    (await db.beat.findUniqueOrThrow({ where: { id: beat.id } })).status,
    "available",
  );
  await click(page, "Предпросмотр");
  await page.waitForSelector("dialog[open] iframe");
  assert.ok(
    await page.$eval(
      "dialog[open] iframe",
      (e) => e.srcdoc.includes("DRAFT") && e.srcdoc.includes("Browser Song"),
    ),
  );
  await page.screenshot({ path: `${out}/preview.png` });
  await click(page, "Закрыть", "dialog[open]");
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 844 });
    await page.screenshot({ path: `${out}/width-${width}.png` });
    const overflow = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      elements: [...document.querySelectorAll("body *")]
        .filter((e) => e.getBoundingClientRect().right > innerWidth + 2)
        .slice(-15)
        .map((e) => ({
          tag: e.tagName,
          cl: e.className,
          right: e.getBoundingClientRect().right,
        })),
    }));
    if (overflow.scroll > overflow.width)
      console.log("OVERFLOW", JSON.stringify(overflow));
    assert.equal(overflow.scroll <= overflow.width, true);
    await page.screenshot({ path: `${out}/editor-${width}.png` });
  }
  await page.setViewport({ width: 1440, height: 1000 });
  await page.screenshot({ path: `${out}/editor-desktop.png`, fullPage: true });
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(
    await (await control(page, "Сумма договора")).evaluate((e) => e.value),
    "20,25",
  );
  await click(page, "Активировать продажу / SOLD");
  await click(page, "Оплата получена — оформить продажу", "dialog[open]");
  await page.waitForFunction(
    () => document.body.textContent.includes("Продажа оформлена."),
    { timeout: 120000 },
  );
  const order = await db.order.findUniqueOrThrow({
    where: { id: draft.id },
    include: { contract: true },
  });
  if (order.contractPdfKey) keys.add(order.contractPdfKey);
  assert.equal(order.amountMinor, 2025);
  assert.equal(order.buyerEmail, "");
  assert.equal(order.deliveryArchiveKey, null);
  assert.ok(order.contractPdfKey);
  assert.ok(!order.contract.htmlSnapshot.includes("DRAFT"));
  assert.equal(
    (await db.beat.findUniqueOrThrow({ where: { id: beat.id } })).status,
    "sold",
  );
  assert.equal(
    await db.orderReceiptEmail.count({ where: { orderId: order.id } }),
    0,
  );
  const download = await page.evaluate(async (id) => {
    const r = await fetch(`/api/admin/licenses/${id}/pdf`);
    return {
      status: r.status,
      head: new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5)),
    };
  }, order.id);
  assert.equal(download.status, 200);
  assert.equal(download.head, "%PDF-");
  const duplicate = await api(
    page,
    `/api/admin/contract-drafts/${draft.id}/activate`,
    "POST",
    { version: draft.version, confirmSale: true },
  );
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.body.duplicate, true);
  await page.goto(`${base}/admin/contracts`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    (tag) => document.body.textContent.includes(`Browser Contract ${tag}`),
    {},
    tag,
  );
  assert.ok(await page.$(`a[href="/admin/contracts/${draft.id}"]`));
  const second = await db.beat.create({
    data: {
      title: `Account ${tag}`,
      slug: `account-${id}`,
      caseNumber: `ACCOUNT-${id}`,
      genre: "trap",
      status: "available",
      priceUsd: 20,
      priceRub: 2000,
      delivery: {
        create: { url: "https://drive.google.com/file/d/account-fixture/view" },
      },
    },
  });
  beatIds.push(second.id);
  const payload = {
    ...draft.payload,
    beatId: second.id,
    contactId: null,
    buyerUserId: buyer.user.id,
    buyer: { ...draft.payload.buyer, email: buyer.user.email },
    amount: "0.01",
  };
  const saved = await api(page, "/api/admin/contract-drafts", "POST", payload);
  assert.equal(saved.status, 201);
  const activate = await api(
    page,
    `/api/admin/contract-drafts/${saved.body.id}/activate`,
    "POST",
    { version: 1, confirmSale: true },
  );
  assert.equal(activate.status, 200);
  assert.equal(activate.body.pdfReady, true);
  const secondOrder = await db.order.findUniqueOrThrow({
    where: { id: saved.body.id },
  });
  keys.add(secondOrder.contractPdfKey);
  assert.equal(
    (
      await db.loyaltyPoint.findUniqueOrThrow({
        where: { userId: buyer.user.id },
      })
    ).points,
    25,
  );
  const buyerPage = await setupPage(buyer.token, "public");
  await buyerPage.goto(`${base}/profile?tab=beats`, {
    waitUntil: "domcontentloaded",
  });
  await buyerPage.waitForFunction(
    (tag) => document.body.textContent.includes(`Account ${tag}`),
    {},
    tag,
  );
  assert.ok(await buyerPage.$(`a[href="/orders/${secondOrder.id}"]`));
  await buyerPage.goto(`${base}/orders/${secondOrder.id}`, {
    waitUntil: "domcontentloaded",
  });
  await buyerPage.waitForSelector(
    'a[href="https://drive.google.com/file/d/account-fixture/view"]',
  );
  assert.ok(
    await buyerPage.$(`a[href="/api/contracts/${secondOrder.id}/download"]`),
  );
  assert.match(await buyerPage.$eval("body", (e) => e.textContent), /0,01/);
  const own = await buyerPage.evaluate(async (id) => {
    const r = await fetch(`/api/contracts/${id}/download`);
    return {
      status: r.status,
      head: new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5)),
    };
  }, secondOrder.id);
  assert.equal(own.status, 200);
  assert.equal(own.head, "%PDF-");
  const foreign = await buyerPage.evaluate(
    async (id) => (await fetch(`/api/contracts/${id}/download`)).status,
    order.id,
  );
  assert.equal(foreign, 404);
  assert.equal(
    (await api(buyerPage, "/api/admin/contract-contacts")).status,
    401,
  );
  const staff = await setupPage(editor.token);
  await staff.goto(`${base}/admin/dashboard`, {
    waitUntil: "domcontentloaded",
  });
  assert.equal((await api(staff, "/api/admin/contract-contacts")).status, 403);
  assert.equal(
    (await api(staff, "/api/admin/contract-drafts", "POST", payload)).status,
    403,
  );
  const csrf = await fetch(`${base}/api/admin/contract-drafts`, {
    method: "POST",
    headers: {
      origin: "https://evil.invalid",
      Cookie: `__Host-hp_admin_session=${admin.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  assert.equal(csrf.status, 403);
  assert.equal(
    (await fetch(`${base}/api/admin/contract-contacts`)).status,
    401,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: contact CRUD, full form, link without ZIP, save/reopen, preview, 320/390/1440 widths, actual final PDF, manual sale without email, account delivery and 25 points, retries, ownership, admin roles and CSRF",
  );
} finally {
  await browser.close();
  const orders = await db.order.findMany({
    where: { beatId: { in: beatIds } },
    select: { contractPdfKey: true },
  });
  for (const o of orders) if (o.contractPdfKey) keys.add(o.contractPdfKey);
  const s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.S3_SECRET_KEY,
    },
    maxAttempts: 2,
  });
  for (const key of keys)
    if (key) {
      assert.ok(key.startsWith("contracts/"));
      await s3.send(
        new DeleteObjectCommand({
          Bucket: process.env.S3_BUCKET_PRIVATE,
          Key: key,
        }),
        { abortSignal: AbortSignal.timeout(15000) },
      );
    }
  s3.destroy();
  await db.adminContractDraft.deleteMany({
    where: { createdById: { in: userIds } },
  });
  await db.order.deleteMany({ where: { beatId: { in: beatIds } } });
  await db.beat.deleteMany({ where: { id: { in: beatIds } } });
  await db.buyerContact.deleteMany({ where: { id: { in: contactIds } } });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.$disconnect();
  console.log("PASS: fixture PDFs and QA database records cleaned up");
}
