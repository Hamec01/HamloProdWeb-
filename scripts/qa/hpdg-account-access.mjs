// Run against the isolated QA DB and localhost:3488, with the mail preload enabled.
import assert from "node:assert/strict";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";

assert.equal(new URL(process.env.DATABASE_URL).pathname, "/hamloprod_hpdg_account_test");
const capture = process.env.HPDG_ACCOUNT_MAIL_CAPTURE;
assert.ok(capture?.startsWith("/tmp/"));
const db = new PrismaClient();
const base = "http://localhost:3488";
const output = "/tmp/hamlo-hpdg-account-browser";
mkdirSync(output, { recursive: true });
const tag = randomBytes(6).toString("hex");
const email = `browser-${tag}@example.invalid`, failEmail = `fail-${tag}@example.invalid`;
const key = `HPDG-${randomBytes(8).toString("hex").toUpperCase().match(/.{4}/g).join("-")}`;
const password = "Browser-QA-password-123";
const errors = [];
const keyRecord = await db.hpdgLicenseKey.create({ data: {
  key, keyHash: createHash("sha256").update(`hpdg-license:${key}`).digest("hex"),
  email: `  ${email.toUpperCase()}  `, source: "stripe-csv", stripePaymentId: `pi_browser_${tag}`,
} });
const release = await db.hpdgRelease.create({ data: { version: "9.9.9-beta.2", title: "Browser QA", page: "https://hamloprod.org/hpdg/releases/qa/", objectKey: "hpdg/qa.exe", sha256: "a".repeat(64), size: 123, isCurrent: true } });
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"], headless: true, protocolTimeout: 20000 });
const mailCount = () => readFileSync(capture, "utf8").split("\n").filter(Boolean).map(JSON.parse);
async function pageFor(context) {
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setViewport({ width: 1440, height: 1000 });
  return page;
}
async function clickText(page, selector, pattern) {
  const element = await page.waitForFunction((selector, pattern) => [...document.querySelectorAll(selector)].find((element) => !element.disabled && new RegExp(pattern).test(element.textContent.trim())), {}, selector, pattern);
  await element.asElement().click();
  await element.dispose();
}
async function submitAuth(page, address) {
  await page.type('input[type="email"]', address);
  await page.type('input[type="password"]', password);
  const result = page.waitForResponse((r) => /\/api\/auth\/(signup|login)$/.test(r.url()));
  await page.click('form button[type="submit"]');
  const response = await result;
  assert.ok(response.ok());
  await page.waitForFunction(() => location.pathname === "/profile" || location.pathname === "/auth/verify-email");
  return response;
}
async function post(page, path, body) {
  return page.evaluate(async (path, body) => {
    const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    return { status: response.status, cache: response.headers.get("cache-control"), data: await response.json() };
  }, path, body);
}
try {
  const ownerContext = await browser.createBrowserContext();
  const owner = await pageFor(ownerContext);
  await owner.goto(`${base}/auth?lang=ru&mode=signup&next=%2Fprofile%3Ftab%3Dvst`);
  for (const width of [320, 390]) {
    await owner.setViewport({ width, height: 844 });
    assert.ok(await owner.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await owner.setViewport({ width: 1440, height: 1000 });
  assert.match(await owner.$eval('form button[type="submit"]', (e) => e.textContent), /Создать аккаунт/);
  await submitAuth(owner, email);
  await owner.waitForSelector('[data-account-shell]');
  assert.match(await owner.$eval("main", (e) => e.innerText), /Подтверди почту|Confirm your email/);
  assert.ok(!(await owner.content()).includes(key));
  assert.equal((await post(owner, "/api/hpdg/account-download", { licenseKey: key })).status, 403);
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  assert.equal(user.emailVerifiedAt, null);
  const mails = mailCount().filter((m) => m.to.includes(email));
  assert.equal(mails.length, 1);
  assert.equal((await post(owner, "/api/auth/email-verification", { locale: "ru" })).status, 429);
  const mailUrl = new URL(mails[0].text.match(/https:\/\/hamloprod\.org\/auth\/verify-email\S+/)[0]);
  const confirmationPath = mailUrl.pathname + mailUrl.search + mailUrl.hash;
  console.log("[qa] Signup auto-sends one mocked confirmation; unverified cabinet and download disclose no key.");

  const loginContext = await browser.createBrowserContext();
  const page = await pageFor(loginContext);
  const requestUrls = [];
  page.on("request", (r) => requestUrls.push(r.url()));
  await page.goto(base + confirmationPath);
  assert.equal((await db.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt, null);
  await clickText(page, "a", "^Войти$");
  await page.waitForSelector('input[type="email"]');
  await submitAuth(page, email);
  await page.waitForFunction(() => location.pathname === "/auth/verify-email" && location.hash.startsWith("#token="));
  assert.equal((await db.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt, null);
  const confirmResponse = page.waitForResponse((r) => r.url().endsWith("/api/auth/email-verification/confirm"));
  await clickText(page, "button", "^Подтвердить почту$");
  const confirmed = await confirmResponse;
  assert.equal(confirmed.status(), 200);
  await page.waitForFunction(() => location.pathname === "/profile");
  await page.waitForSelector("code");
  assert.equal(await page.$eval("code", (e) => e.textContent), key);
  assert.match(await page.$eval("main", (e) => e.innerText), /Purchased|Приобретено/);
  assert.ok((await db.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt);
  const token = mailUrl.hash.slice(7);
  assert.ok(!requestUrls.some((url) => {
    const request = new URL(url);
    // CDP can retain a navigation fragment in its URL; HTTP never sends it.
    return `${request.origin}${request.pathname}${request.search}`.includes(token);
  }));
  assert.equal((await post(page, "/api/auth/email-verification/confirm", { token })).status, 400);
  console.log("[qa] Logged-out confirmation survives login via fragment; GET never verifies; POST verifies exactly once.");

  await loginContext.overridePermissions(base, ["clipboard-read", "clipboard-sanitized-write"]);
  await page.bringToFront();
  await clickText(page, "button", "Copy key|Скопировать ключ");
  await page.waitForFunction(() => /Key copied\.|Ключ скопирован\./.test(document.querySelector("main").innerText));
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), key);
  await page.screenshot({ path: `${output}/desktop.png`, fullPage: true });
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: `${output}/mobile-${width}.png`, fullPage: true });
  }
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (request.url().startsWith("https://storage.example.invalid/")) request.respond({ status: 200, contentType: "application/octet-stream", headers: { "Content-Disposition": 'attachment; filename="qa.exe"' }, body: "QA fixture" });
    else request.continue();
  });
  const downloadResponse = page.waitForResponse((r) => r.url().endsWith("/api/hpdg/account-download"));
  await clickText(page, "button", "^(Download HPDG|Скачать HPDG)$");
  const download = await downloadResponse;
  assert.equal(download.status(), 200);
  assert.match(download.headers()["cache-control"], /no-store/);
  const signed = new URL((await download.json()).url);
  assert.equal(signed.hostname, "storage.example.invalid");
  assert.equal(signed.searchParams.get("X-Amz-Expires"), "600");
  for (let i = 0; i < 4; i++) {
    const response = await post(page, i % 2 ? "/api/hpdg/account-download" : "/api/hpdg/download", { licenseKey: key });
    assert.equal(response.status, 200);
  }
  assert.equal((await post(page, "/api/hpdg/account-download")).status, 429);
  assert.equal((await post(page, "/api/hpdg/download", { licenseKey: key })).status, 429);
  console.log("[qa] Key copying, 320px/390px layouts, download button, private responses and shared quota passed.");

  const cookie = (await page.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
  for (const path of ["/api/auth/email-verification", "/api/auth/email-verification/confirm", "/api/hpdg/account-download"]) {
    assert.equal((await fetch(base + path, { method: "POST", headers: { origin: "https://evil.invalid", cookie } })).status, 403);
    assert.equal((await fetch(base + path, { method: "POST", headers: { origin: base } })).status, 401);
  }
  await db.hpdgLicenseKey.update({ where: { id: keyRecord.id }, data: { revokedAt: new Date() } });
  assert.equal((await post(page, "/api/hpdg/account-download")).status, 403);
  await page.reload();
  assert.ok(!(await page.content()).includes(key));
  assert.match(await page.$eval("main", (e) => e.innerText), /Not purchased|Не приобретено/);
  console.log("[qa] Anonymous/foreign-origin requests denied; revocation immediately removes cabinet and API access.");

  const failedContext = await browser.createBrowserContext();
  const failed = await pageFor(failedContext);
  await failed.goto(`${base}/auth?mode=signup&next=%2Fprofile%3Ftab%3Dvst`);
  const failedSignup = await submitAuth(failed, failEmail);
  assert.equal(failedSignup.status(), 201);
  assert.equal((await failedSignup.json()).verificationEmailSent, false);
  assert.equal((await db.user.findUniqueOrThrow({ where: { email: failEmail } })).emailVerifiedAt, null);
  await failed.waitForSelector('[data-account-shell]');
  assert.match(await failed.$eval("main", (e) => e.innerText), /Send confirmation email|Отправить подтверждение/);
  assert.equal(errors.length, 0, errors.join("\n"));
  console.log("[qa] Mail failure preserves the registered account and offers retry. No browser JavaScript errors.");
} catch (error) {
  for (const page of await browser.pages()) {
    console.log("[qa failure]", new URL(page.url()).pathname, await page.$eval("main", (e) => e.innerText).catch(() => "No main"));
  }
  throw error;
} finally {
  await browser.close();
  await db.user.deleteMany({ where: { email: { in: [email, failEmail] } } });
  await db.hpdgLicenseKey.delete({ where: { id: keyRecord.id } });
  await db.hpdgRelease.delete({ where: { id: release.id } });
  await db.$disconnect();
}
