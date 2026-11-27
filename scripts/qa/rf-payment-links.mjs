// Built local server :3493; isolated DB only. No real gateway is contacted.
import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
assert.equal(
  new URL(process.env.DATABASE_URL).pathname,
  "/hamloprod_rf_payment_test",
);
assert.equal(process.env.RESEND_API_KEY, "");
const db = new PrismaClient(),
  base = "http://localhost:3493",
  tag = randomBytes(6).toString("hex"),
  out = "/tmp/hamlo-rf-browser";
mkdirSync(out, { recursive: true });
const users = [],
  beats = [],
  keys = new Set(),
  errors = [];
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
async function makeUser(role, scope) {
  const u = await db.user.create({
    data: {
      email: `rf-${role.toLowerCase()}-${tag}@example.invalid`,
      role,
      emailVerifiedAt: new Date(),
    },
  });
  users.push(u.id);
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: {
      userId: u.id,
      scope,
      tokenHash: createHmac("sha256", process.env.SESSION_SECRET.trim())
        .update(token)
        .digest("hex"),
      expiresAt: new Date(
        Date.now() + (scope === "admin" ? 7 * 3600000 : 29 * 86400000),
      ),
    },
  });
  return { ...u, token };
}
async function pageFor(u, scope = "public") {
  const c = await browser.createBrowserContext();
  await c.setCookie(
    {
      name: scope === "admin" ? "__Host-hp_admin_session" : "__Host-hp_session",
      value: u.token,
      url: base,
      secure: true,
      httpOnly: true,
      path: "/",
      sameSite: "Lax",
    },
    { name: "hp_locale", value: "ru", url: base },
  );
  const p = await c.newPage();
  await p.setViewport({ width: 1440, height: 1000 });
  p.on("pageerror", (e) => errors.push(e.message));
  await p.setRequestInterception(true);
  p.on("request", (r) => {
    if (r.url().startsWith("https://payments.example.invalid/"))
      void r.respond({
        status: 200,
        contentType: "text/html",
        body: "<h1>QA payment destination — no charge</h1>",
      });
    else void r.continue();
  });
  p.on("domcontentloaded", () => {
    void p
      .addStyleTag({
        content:
          "html,*{scroll-behavior:auto!important;animation:none!important;transition:none!important;filter:none!important;backdrop-filter:none!important}",
      })
      .catch(() => {});
  });
  return p;
}
async function click(p, text, root = "body") {
  const h = await p.waitForFunction(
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
async function api(p, path, body, method = "POST") {
  return p.evaluate(
    async (path, body, method) => {
      const r = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: r.status, body: await r.json() };
    },
    path,
    body,
    method,
  );
}
try {
  const admin = await makeUser("ADMIN", "admin"),
    buyer = await makeUser("USER", "public"),
    other = await makeUser("ARTIST", "public"),
    editor = await makeUser("EDITOR", "admin");
  await db.buyerLicenseProfile.create({
    data: {
      userId: buyer.id,
      fullName: "Profile Buyer",
      stageName: "RF Artist",
      email: buyer.email,
      country: "Россия",
      city: "Москва",
      phone: "",
    },
  });
  const beat = await db.beat.create({
    data: {
      title: `RF Browser ${tag}`,
      slug: `rf-browser-${tag}`,
      caseNumber: `RF-${tag}`,
      genre: "trap",
      status: "available",
      publishedAt: new Date(),
      priceUsd: 20,
      priceRub: 2000,
      delivery: {
        create: {
          url: "https://drive.google.com/file/d/rf-browser-fixture/view",
        },
      },
    },
  });
  beats.push(beat.id);
  const adminPage = await pageFor(admin, "admin");
  await adminPage.goto(base + "/admin/beats", {
    waitUntil: "domcontentloaded",
  });
  const edit = await adminPage.waitForFunction(
    (tag) =>
      [...document.querySelectorAll("tbody tr")]
        .find((r) => r.textContent.includes(tag))
        ?.querySelectorAll("button") &&
      [
        ...[...document.querySelectorAll("tbody tr")]
          .find((r) => r.textContent.includes(tag))
          .querySelectorAll("button"),
      ].find((b) => b.textContent.trim() === "Edit"),
    {},
    tag,
  );
  await edit.asElement().click();
  await adminPage.waitForSelector("[data-ru-payment-url]:not(:disabled)");
  await adminPage.type(
    "[data-ru-payment-url]",
    "https://payments.example.invalid/rf-" + tag,
  );
  await click(adminPage, "Сохранить ссылку оплаты РФ");
  await adminPage.waitForFunction(() =>
    document.body.textContent.includes("Ссылка оплаты сохранена."),
  );
  assert.equal(
    (
      await db.beatRuPaymentLink.findUniqueOrThrow({
        where: { beatId: beat.id },
      })
    ).url,
    "https://payments.example.invalid/rf-" + tag,
  );
  const page = await pageFor(buyer);
  await page.goto(`${base}/beats/${beat.slug}`, {
    waitUntil: "domcontentloaded",
  });
  await click(page, "Купить бит");
  await page.waitForSelector('dialog[open] a[href$="?payment=ru"]');
  await page.click('dialog[open] a[href$="?payment=ru"]');
  await page.waitForSelector('input[name="buyer_name"]');
  await page.waitForFunction(() =>
    Object.keys(document.querySelector('input[name="buyer_name"]')).some((k) =>
      k.startsWith("__reactProps$"),
    ),
  );
  assert.equal(
    await page.$eval('input[name="buyer_name"]', (e) => e.value),
    "Profile Buyer",
  );
  assert.equal(
    await page.$eval('input[name="buyer_city"]', (e) => e.value),
    "Москва",
  );
  await page.click('input[name="acceptance"]');
  await page.click('input[name="personal_data"]');
  const checkoutResponse = page.waitForResponse(
    (r) => r.url().endsWith("/api/checkout") && r.request().method() === "POST",
  );
  await page.click('form button[type="submit"]');
  const cr = await checkoutResponse;
  assert.equal(cr.status(), 201);
  const { orderId } = await cr.json();
  await page.waitForSelector("[data-checkout-continue]");
  const frozen = (await db.contract.findUniqueOrThrow({ where: { orderId } }))
    .htmlSnapshot;
  await page.click("[data-checkout-continue]");
  await page.waitForSelector("[data-ru-payment-open]");
  for (const width of [390, 320]) {
    await page.setViewport({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await page.setViewport({ width: 1440, height: 1000 });
  await page.screenshot({ path: out + "/payment-step.png" });
  const start = Date.now();
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.click("[data-ru-payment-open]"),
  ]);
  assert.ok(page.url().startsWith("https://payments.example.invalid/"));
  let o = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { ruPaymentAttempt: true },
  });
  assert.equal(o.status, "draft");
  assert.ok(o.ruPaymentAttempt);
  assert.equal(o.contractPdfKey, null);
  let held = await db.beat.findUniqueOrThrow({ where: { id: beat.id } });
  assert.equal(held.status, "reserved");
  assert.ok(held.reservationExpiresAt.getTime() >= start + 30 * 60000);
  assert.equal(await db.beatPurchase.count({ where: { orderId } }), 0);
  await page.goBack({waitUntil:"domcontentloaded"});
  await page.waitForSelector("[data-ru-payment-report]:not(:disabled)");
  await page.goto(`${base}/orders/${orderId}`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForFunction(() =>
    document.body.textContent.includes("Вы открыли оплату РФ"),
  );
  assert.equal(
    await page.$(
      'a[href="https://drive.google.com/file/d/rf-browser-fixture/view"]',
    ),
    null,
  );
  assert.equal(
    await page.evaluate(
      async (id) => (await fetch(`/api/contracts/${id}/download`)).status,
      orderId,
    ),
    409,
  );
  await page.waitForSelector("[data-ru-payment-report]");
  const reportStart = Date.now();
  await page.click("[data-ru-payment-report]");
  await page.waitForSelector("[data-ru-payment-reported]");
  assert.ok(
    (
      await db.beat.findUniqueOrThrow({ where: { id: beat.id } })
    ).reservationExpiresAt.getTime() >=
      reportStart + 24 * 3600000,
  );
  assert.equal(
    (await db.order.findUniqueOrThrow({ where: { id: orderId } })).status,
    "draft",
  );
  assert.equal(
    (await api(page, `/api/orders/${orderId}/ru-payment/report`)).status,
    200,
  );
  assert.equal(
    (await api(page, `/api/orders/${orderId}/ru-payment`)).status,
    409,
  );
  const payload = {
    payment_method: "ru_link",
    beat_id: beat.id,
    buyer_name: "Changed Buyer",
    buyer_stage_name: "RF Artist",
    buyer_email: buyer.email,
    buyer_country: "Россия",
    buyer_city: "Москва",
    buyer_phone: "",
    license_type: "exclusive",
    contract_language: "ru",
    acceptance: true,
    personal_data: true,
  };
  const rewrite = await api(page, "/api/checkout", payload);
  assert.equal(rewrite.status, 409);
  assert.equal(rewrite.body.code, "MANUAL_PAYMENT_ALREADY_OPENED");
  assert.equal(
    (await api(page, "/api/contracts/preview", { orderId })).status,
    200,
  );
  assert.equal(
    (await db.contract.findUniqueOrThrow({ where: { orderId } })).htmlSnapshot,
    frozen,
  );
  const otherPage = await pageFor(other);
  await otherPage.goto(base + "/profile", { waitUntil: "domcontentloaded" });
  assert.equal(
    (await api(otherPage, `/api/orders/${orderId}/ru-payment`)).status,
    404,
  );
  const csrf = await fetch(`${base}/api/orders/${orderId}/ru-payment`, {
    method: "POST",
    headers: {
      origin: "https://evil.invalid",
      Cookie: `__Host-hp_session=${buyer.token}`,
    },
  });
  assert.equal(csrf.status, 403);
  const staff = await pageFor(editor, "admin");
  await staff.goto(base + "/admin/dashboard", {
    waitUntil: "domcontentloaded",
  });
  assert.equal(
    (
      await api(
        staff,
        `/api/admin/beats/${beat.id}/ru-payment`,
        undefined,
        "GET",
      )
    ).status,
    403,
  );
  await adminPage.waitForFunction(
    () => document.body.textContent.includes("Оплата РФ · на проверке: 1"),
    { timeout: 25000 },
  );
  assert.equal(
    (
      await api(
        adminPage,
        "/api/admin/licenses/ru-payment-status",
        undefined,
        "GET",
      )
    ).body.count,
    1,
  );
  await adminPage.goto(base + "/admin/licenses", {
    waitUntil: "domcontentloaded",
  });
  await adminPage.waitForFunction(() =>
    document.body.textContent.includes("Покупатель сообщил: «Я оплатил»"),
  );
  const noConfirm = await api(
    adminPage,
    `/api/admin/licenses/${orderId}/confirm`,
    { paymentReceived: false },
  );
  assert.equal(noConfirm.status, 400);
  assert.equal(
    (await db.order.findUniqueOrThrow({ where: { id: orderId } })).status,
    "draft",
  );
  const form = await adminPage.waitForFunction(
    (id) =>
      [...document.querySelectorAll("form")].find((e) =>
        e.textContent.includes(id),
      ),
    {},
    orderId,
  );
  await form
    .asElement()
    .$('input[name="paymentReceived"]')
    .then((e) => e.click());
  const confirmedResponse = adminPage.waitForResponse(
    (r) =>
      r.url().endsWith(`/api/admin/licenses/${orderId}/confirm`) &&
      r.request().method() === "POST",
    { timeout: 120000 },
  );
  await form
    .asElement()
    .$('button[type="submit"]')
    .then((e) => e.click());
  const confirmed = await confirmedResponse;
  assert.equal(confirmed.status(), 200);
  assert.equal((await confirmed.json()).pdfReady, true);
  o = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  keys.add(o.contractPdfKey);
  assert.equal(o.status, "paid");
  assert.equal(o.buyerFullName, "Profile Buyer");
  assert.equal(o.currency, "RUB");
  assert.equal(o.finalPrice, 2000);
  assert.equal(
    (await db.beat.findUniqueOrThrow({ where: { id: beat.id } })).status,
    "sold",
  );
  assert.equal(
    (await db.loyaltyPoint.findUniqueOrThrow({ where: { userId: buyer.id } }))
      .points,
    25,
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(
    'a[href="https://drive.google.com/file/d/rf-browser-fixture/view"]',
  );
  const pdf = await page.evaluate(async (id) => {
    const r = await fetch(`/api/contracts/${id}/download`);
    return {
      status: r.status,
      head: new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5)),
    };
  }, orderId);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.head, "%PDF-");
  assert.equal(
    (
      await api(adminPage, `/api/admin/licenses/${orderId}/confirm`, {
        paymentReceived: true,
      })
    ).status,
    200,
  );
  assert.equal(
    (await db.loyaltyPoint.findUniqueOrThrow({ where: { userId: buyer.id } }))
      .points,
    25,
  );
  assert.equal(
    (await db.contract.findUniqueOrThrow({ where: { orderId } })).htmlSnapshot,
    frozen,
  );
  assert.equal(await db.orderReceiptEmail.count({ where: { orderId } }), 0);
  assert.equal(
    (
      await api(
        adminPage,
        "/api/admin/licenses/ru-payment-status",
        undefined,
        "GET",
      )
    ).body.count,
    0,
  );
  assert.equal(
    (
      await api(
        staff,
        "/api/admin/licenses/ru-payment-status",
        undefined,
        "GET",
      )
    ).status,
    403,
  );
  assert.equal(
    (await fetch(base + "/api/admin/licenses/ru-payment-status")).status,
    401,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: admin per-beat URL, profile-prefilled buyer data, review-before-payment, actual tracked external navigation fixture, 30-minute hold, notification, frozen agreement, role/ownership/CSRF gates, manual-only confirmation, real private PDF and file, 25 points once, 320/390 widths; no real payments or email",
  );
} finally {
  await browser.close();
  const orders = await db.order.findMany({
    where: { beatId: { in: beats } },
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
    if (key)
      await s3.send(
        new DeleteObjectCommand({
          Bucket: process.env.S3_BUCKET_PRIVATE,
          Key: key,
        }),
        { abortSignal: AbortSignal.timeout(15000) },
      );
  s3.destroy();
  await db.order.deleteMany({ where: { beatId: { in: beats } } });
  await db.beat.deleteMany({ where: { id: { in: beats } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.$disconnect();
  console.log("PASS: fixture PDF and isolated database records cleaned up");
}
