// Built server :3495 with the isolated QA gateway preload; never use real PayPal.
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import puppeteer from "puppeteer-core";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
assert.equal(
  new URL(process.env.DATABASE_URL).pathname,
  "/hamloprod_rf_payment_test",
);
assert.equal(process.env.RESEND_API_KEY, "");
const db = new PrismaClient(),
  base = "http://localhost:3495",
  tag = randomBytes(6).toString("hex");
const users = [],
  beats = [],
  payments = [],
  keys = [],
  objects = [];
const browser = await puppeteer.launch({
  executablePath: "/tmp/hamlo-users-chromium-qa",
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
  ],
});
const errors = [];
async function pageFor(user) {
  const context = await browser.createBrowserContext();
  const cookies = [{ name: "hp_locale", value: "ru", url: base }];
  if (user) {
    const token = randomBytes(32).toString("base64url");
    await db.session.create({
      data: {
        userId: user.id,
        scope: "public",
        tokenHash: createHmac("sha256", process.env.SESSION_SECRET.trim())
          .update(token)
          .digest("hex"),
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    cookies.push({
      name: "__Host-hp_session",
      value: token,
      url: base,
      secure: true,
      httpOnly: true,
      path: "/",
      sameSite: "Lax",
    });
  }
  await context.setCookie(...cookies);
  const page = await context.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (/^https:\/\/www(?:\.sandbox)?\.paypal\.com\//.test(request.url()))
      void request.respond({
        status: 200,
        contentType: "text/html",
        body: "<h1>Isolated PayPal approval fixture</h1>",
      });
    else if (/^https:\/\/[^/]*paypal.com\//.test(request.url()))
      void request.abort();
    else void request.continue();
  });
  return page;
}
async function clickText(page, text, selector = "button") {
  const element = await page.evaluateHandle(
    (text, selector) =>
      [...document.querySelectorAll(selector)].find((el) =>
        el.textContent.trim().includes(text),
      ),
    text,
    selector,
  );
  assert.ok(element.asElement(), `Missing ${text}`);
  await element.asElement().click();
  await element.dispose();
}
async function returnAndConfirm(page, payment) {
  await page.goto(`${base}/paypal/return?payment=${payment.id}`, {
    waitUntil: "networkidle0",
  });
  await page.waitForFunction(
    () =>
      document.querySelector("h1")?.textContent.includes("Оплата подтверждена"),
    { timeout: 45000 },
  );
}
try {
  const guest = await pageFor();
  const email = `paypal-browser-${tag}@example.invalid`;
  await guest.goto(`${base}/ru/vst/hpdg`, { waitUntil: "networkidle0" });
  await clickText(guest, "Купить за");
  await guest.type('dialog[open] input[type="email"]', email);
  await Promise.all([
    guest.waitForNavigation({ waitUntil: "domcontentloaded" }),
    clickText(guest, "PayPal", "dialog[open] button"),
  ]);
  assert.ok(guest.url().startsWith("https://www.paypal.com/checkoutnow"));
  let hp = await db.payPalPayment.findFirstOrThrow({
    where: { email, product: "hpdg" },
  });
  payments.push(hp.id);
  await returnAndConfirm(guest, hp);
  hp = await db.payPalPayment.findUniqueOrThrow({ where: { id: hp.id } });
  keys.push(hp.licenseKeyId);
  assert.equal(hp.status, "completed");
  assert.equal(hp.amountMinor, 999);
  assert.ok(hp.emailedAt);
  const outsider = await pageFor();
  await outsider.goto(`${base}/paypal/return?payment=${hp.id}&cancelled=1`);
  const denied = await outsider.evaluate(
    async (paymentId) =>
      (
        await fetch("/api/paypal/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId }),
        })
      ).status,
    hp.id,
  );
  assert.equal(denied, 403);
  console.log(
    "PASS browser HPDG: guest email → PayPal redirect → captured payment → emailed key; foreign browser denied",
  );
  await guest.goto(`${base}/ru/vst/hpdg808`, { waitUntil: "networkidle0" });
  assert.ok(await guest.$('a[href*="support"]'));
  await clickText(guest, "Оставить на чай");
  await clickText(guest, "PayPal", "dialog[open] button");
  await Promise.all([
    guest.waitForNavigation({ waitUntil: "domcontentloaded" }),
    clickText(guest, "Перейти в PayPal", "dialog[open] button"),
  ]);
  const tip = await db.payPalPayment.findFirstOrThrow({
    where: { product: "tip" },
    orderBy: { createdAt: "desc" },
  });
  payments.push(tip.id);
  await returnAndConfirm(guest, tip);
  assert.equal(
    (await db.payPalPayment.findUniqueOrThrow({ where: { id: tip.id } }))
      .licenseKeyId,
    null,
  );
  console.log("PASS browser optional PayPal tip; HPDG808 download stays free");
  const buyer = await db.user.create({
    data: {
      email: `paypal-beat-${tag}@example.invalid`,
      emailVerifiedAt: new Date(),
    },
  });
  users.push(buyer.id);
  await db.buyerLicenseProfile.create({
    data: {
      userId: buyer.id,
      fullName: "PayPal Test Buyer",
      stageName: "QA",
      email: buyer.email,
      country: "Finland",
      city: "Helsinki",
      phone: "",
    },
  });
  const beat = await db.beat.create({
    data: {
      slug: `paypal-browser-${tag}`,
      caseNumber: `PP-${tag}`,
      title: "PayPal browser fixture",
      priceUsd: 20,
      priceRub: 2000,
      status: "available",
      publishedAt: new Date(),
      delivery: {
        create: {
          url: "https://drive.google.com/file/d/paypal-browser-fixture/view",
        },
      },
    },
  });
  beats.push(beat.id);
  const page = await pageFor(buyer);
  await page.goto(`${base}/beats/${beat.slug}`, { waitUntil: "networkidle0" });
  await clickText(page, "Купить бит");
  assert.ok(
    await page.$eval("dialog[open]", (el) =>
      el.textContent.includes("Картой или PayPal"),
    ),
  );
  assert.ok(await page.$('dialog[open] a[href$="payment=ru"]'));
  await clickText(page, "Купить ·", "dialog[open] button");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.click('dialog[open] a[href$="payment=paypal"]'),
  ]);
  assert.equal(
    await page.$eval("#buyer-name", (e) => e.value),
    "PayPal Test Buyer",
  );
  assert.equal(
    await page.$eval('input[name="payment_method"]', (e) => e.value),
    "paypal",
  );
  await page.click('input[name="acceptance"]');
  await page.click('input[name="personal_data"]');
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.click('form button[type="submit"]'),
  ]);
  assert.ok(page.url().includes("/checkout/preview/"));
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.click("[data-checkout-continue]"),
  ]);
  assert.ok((await page.$eval("h1", (e) => e.textContent)).includes("PayPal"));
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.click("[data-payment-submit]"),
  ]);
  const order = await db.order.findFirstOrThrow({
    where: { beatId: beat.id, buyerUserId: buyer.id },
  });
  const payment = await db.payPalPayment.findUniqueOrThrow({
    where: { orderId: order.id },
  });
  payments.push(payment.id);
  assert.equal(order.status, "pending_payment");
  assert.equal(
    order.deliveryMp3Url,
    "https://drive.google.com/file/d/paypal-browser-fixture/view",
  );
  await returnAndConfirm(page, payment);
  const paid = await db.order.findUniqueOrThrow({ where: { id: order.id } });
  objects.push(paid.contractPdfKey);
  assert.equal(paid.status, "paid");
  assert.ok(paid.contractPdfKey?.endsWith(".pdf"));
  assert.equal(
    (await db.beat.findUniqueOrThrow({ where: { id: beat.id } })).status,
    "sold",
  );
  assert.equal(
    (await db.loyaltyPoint.findUniqueOrThrow({ where: { userId: buyer.id } }))
      .points,
    25,
  );
  await page.goto(`${base}/orders/${order.id}`, { waitUntil: "networkidle0" });
  assert.ok(
    (await page.content()).includes(
      "drive.google.com/file/d/paypal-browser-fixture",
    ),
  );
  await page.screenshot({
    path: "/tmp/hamlo-paypal-paid-desktop.png",
    fullPage: true,
  });
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`${base}/profile?tab=purchases`, {
    waitUntil: "networkidle0",
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.screenshot({
    path: "/tmp/hamlo-paypal-account-mobile.png",
    fullPage: true,
  });
  const badWebhook = await page.evaluate(
    async () =>
      (
        await fetch("/api/paypal/webhook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: "qa",
            event_type: "PAYMENT.CAPTURE.COMPLETED",
            resource: {},
          }),
        })
      ).status,
  );
  assert.equal(badWebhook, 401);
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log(
    "PASS browser beat: Russian provider choice → saved profile → consent → agreement → PayPal → actual private PDF/link → SOLD and 25 points → account/mobile; unsigned webhook denied",
  );
} finally {
  await browser.close();
  const orders = await db.order.findMany({
    where: { beatId: { in: beats } },
    select: { contractPdfKey: true },
  });
  for (const order of orders)
    if (order.contractPdfKey) objects.push(order.contractPdfKey);
  const s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.S3_SECRET_KEY,
    },
    maxAttempts: 1,
  });
  for (const key of new Set(objects.filter(Boolean)))
    await s3.send(
      new DeleteObjectCommand({
        Bucket: process.env.S3_BUCKET_PRIVATE,
        Key: key,
      }),
      { abortSignal: AbortSignal.timeout(10000) },
    );
  s3.destroy();
  await db.payPalPayment.deleteMany({
    where: {
      OR: [{ id: { in: payments } }, { order: { beatId: { in: beats } } }],
    },
  });
  await db.order.deleteMany({ where: { beatId: { in: beats } } });
  await db.beat.deleteMany({ where: { id: { in: beats } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.hpdgLicenseKey.deleteMany({
    where: { id: { in: keys.filter(Boolean) } },
  });
  await db.$disconnect();
  console.log(
    "PASS isolated fixture and private PDF cleanup; no real PayPal charges or customer emails",
  );
}
