// Built local server with isolated database and the QA-only PayPal gateway preload.
import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import puppeteer from "puppeteer-core";
assert.equal(
  new URL(process.env.DATABASE_URL).pathname,
  "/hamloprod_rf_payment_test",
);
assert.equal(process.env.RESEND_API_KEY, "");
const db = new PrismaClient(),
  base = "http://localhost:3495",
  tag = randomBytes(5).toString("hex"),
  users = [],
  payments = [];
const browser = await puppeteer.launch({
  executablePath: "/tmp/hamlo-users-chromium-qa",
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
});
try {
  const context = await browser.createBrowserContext();
  await context.setCookie({ name: "hp_locale", value: "ru", url: base });
  const page = await context.newPage();
  await page.goto(`${base}/ru/vst/hpdg`, { waitUntil: "networkidle0" });
  assert.equal(
    await page.evaluate(() =>
      [...document.querySelectorAll("button")].some((e) =>
        e.textContent.includes("Sandbox"),
      ),
    ),
    false,
  );
  const denied = await page.evaluate(
    async () =>
      (
        await fetch("/api/paypal/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ product: "tip", amountMinor: 100 }),
        })
      ).status,
  );
  assert.equal(denied, 503);
  const admin = await db.user.create({
    data: {
      email: `sandbox-owner-${tag}@example.invalid`,
      role: "ADMIN",
      emailVerifiedAt: new Date(),
    },
  });
  users.push(admin.id);
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: {
      userId: admin.id,
      scope: "public",
      tokenHash: createHmac("sha256", process.env.SESSION_SECRET.trim())
        .update(token)
        .digest("hex"),
      expiresAt: new Date(Date.now() + 3600000),
    },
  });
  await context.setCookie({
    name: "__Host-hp_session",
    value: token,
    url: base,
    secure: true,
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
  });
  await page.setRequestInterception(true);
  page.on("request", (r) => {
    if (r.url().startsWith("https://www.sandbox.paypal.com/"))
      void r.respond({
        status: 200,
        contentType: "text/html",
        body: "<p>PayPal fixture</p>",
      });
    else void r.continue();
  });
  await page.goto(`${base}/ru/vst/hpdg`, { waitUntil: "networkidle0" });
  const buy = await page.evaluateHandle(() =>
    [...document.querySelectorAll("#support button")].find((e) =>
      e.textContent.includes("Купить за"),
    ),
  );
  assert.ok(buy.asElement());
  await buy.asElement().click();
  await page.type('dialog[open] input[type="email"]', admin.email);
  const button = await page.evaluateHandle(() =>
    [...document.querySelectorAll("dialog[open] button")].find((e) =>
      e.textContent.includes("Sandbox (тест)"),
    ),
  );
  assert.ok(button.asElement());
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    button.asElement().click(),
  ]);
  const payment = await db.payPalPayment.findFirstOrThrow({
    where: { email: admin.email },
  });
  payments.push(payment.id);
  assert.equal(payment.mode, "sandbox");
  await page.goto(`${base}/paypal/return?payment=${payment.id}`, {
    waitUntil: "networkidle0",
  });
  await page.waitForFunction(
    () =>
      document.querySelector("h1")?.textContent.includes("Тест PayPal успешен"),
    { timeout: 30000 },
  );
  const completed = await db.payPalPayment.findUniqueOrThrow({
    where: { id: payment.id },
  });
  assert.equal(completed.status, "completed");
  assert.equal(completed.licenseKeyId, null);
  assert.equal(completed.emailedAt, null);
  assert.equal(
    await db.hpdgLicenseKey.count({ where: { email: admin.email } }),
    0,
  );
  await page.screenshot({
    path: "/tmp/hamlo-paypal-sandbox-success.png",
    fullPage: true,
  });
  console.log(
    "PASS Sandbox browser: anonymous denied, owner-only test checkout, explicit test-success page, no HPDG key or email",
  );
} finally {
  await browser.close();
  await db.payPalPayment.deleteMany({ where: { id: { in: payments } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.$disconnect();
  console.log("PASS Sandbox fixture cleanup");
}
