import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/client";
import { confirmEmailVerification, requestEmailVerification, verificationTokenHash } from "@/lib/auth/email-verification";
import { getHpdgAccountAccess } from "./account-access";
import { generateLicenseKey, licenseKeyHash } from "./license-key";
import { createStripeWebhookPorts, postgresDownloadPorts } from "./postgres";
import { handleStripeEvent } from "./stripe-webhook";
import { handleDownloadRequest } from "./download-service";

const enabled = process.env.HPDG_ACCOUNT_INTEGRATION_TEST === "1";
test("HPDG account: old purchases, verification, later purchases, refunds and shared download quota", { skip: !enabled }, async (t) => {
  assert.equal(new URL(process.env.DATABASE_URL!).pathname, "/hamloprod_hpdg_account_test");
  const tag = randomUUID();
  const email = `old-${tag}@example.invalid`;
  const buyer = await prisma.user.create({ data: { email } });
  const stranger = await prisma.user.create({ data: { email: `other-${tag}@example.invalid`, emailVerifiedAt: new Date() } });
  const limited = await prisma.user.create({ data: { email: `limited-${tag}@example.invalid` } });
  const issued: string[] = [];
  async function license(address: string, source = "stripe-csv") {
    const key = generateLicenseKey();
    const row = await prisma.hpdgLicenseKey.create({ data: { key, keyHash: licenseKeyHash(key), email: address, source, stripePaymentId: source === "manual" ? null : `pi_${randomUUID()}` } });
    issued.push(row.id); return row;
  }
  const old = await license(`  ${email.toUpperCase()}  `);
  let releaseId: string | undefined;
  t.after(async () => {
    await prisma.hpdgStripeCheckout.deleteMany({ where: { licenseKeyId: { in: issued } } });
    await prisma.hpdgLicenseKey.deleteMany({ where: { id: { in: issued } } });
    await prisma.user.deleteMany({ where: { id: { in: [buyer.id, stranger.id, limited.id] } } });
    if (releaseId) await prisma.hpdgRelease.delete({ where: { id: releaseId } });
    await prisma.$disconnect();
  });
  let token = "";
  const send = async (address: string, mail: { text: string }) => {
    assert.equal(address, email);
    token = mail.text.match(/#token=([a-f0-9]{64})/)![1];
  };

  await t.test("no license disclosure before ownership proof; concurrent sends reserve once", async () => {
    assert.deepEqual(await getHpdgAccountAccess(buyer.id), { status: "verify_email" });
    const results = await Promise.all([1, 2, 3].map(() => requestEmailVerification({ userId: buyer.id, ip: tag, locale: "en" }, { send })));
    assert.equal(results.filter((r) => r.status === "sent").length, 1);
    assert.equal(results.filter((r) => r.status === "rate_limited").length, 2);
    const stored = await prisma.emailVerificationToken.findFirstOrThrow({ where: { userId: buyer.id } });
    assert.equal(stored.tokenHash, verificationTokenHash(token));
    assert.ok(!JSON.stringify(stored).includes(token));
    assert.equal(await confirmEmailVerification(stranger.id, token), false);
    assert.equal(await confirmEmailVerification(buyer.id, "bad-token"), false);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: buyer.id } })).emailVerifiedAt, null);
  });

  await t.test("one-time confirmation opens old imported purchase, ignoring case and spaces", async () => {
    const results = await Promise.all([confirmEmailVerification(buyer.id, token), confirmEmailVerification(buyer.id, token)]);
    assert.equal(results.filter(Boolean).length, 1);
    assert.deepEqual(await getHpdgAccountAccess(buyer.id), { status: "purchased", key: old.key });
    assert.deepEqual(await getHpdgAccountAccess(stranger.id), { status: "not_purchased" });
    await prisma.buyerLicenseProfile.create({ data: { userId: stranger.id, email, fullName: "Someone Else", country: "DE", city: "Berlin" } });
    assert.deepEqual(await getHpdgAccountAccess(stranger.id), { status: "not_purchased" });
  });

  await t.test("expired tokens, changed account email and used tokens cannot verify", async () => {
    const stale = "cd".repeat(32);
    await prisma.emailVerificationToken.create({ data: { userId: buyer.id, email, tokenHash: verificationTokenHash(stale), ipHash: tag, expiresAt: new Date(Date.now() - 1000) } });
    assert.equal(await confirmEmailVerification(buyer.id, stale), false);
    const changed = "ef".repeat(32);
    await prisma.emailVerificationToken.create({ data: { userId: buyer.id, email: "different@example.invalid", tokenHash: verificationTokenHash(changed), ipHash: tag, expiresAt: new Date(Date.now() + 60000) } });
    assert.equal(await confirmEmailVerification(buyer.id, changed), false);
    assert.equal(await confirmEmailVerification(buyer.id, token), false);
  });

  await t.test("manual grants and revoked licenses have correct access", async () => {
    await prisma.hpdgLicenseKey.update({ where: { id: old.id }, data: { revokedAt: new Date() } });
    assert.deepEqual(await getHpdgAccountAccess(buyer.id), { status: "not_purchased" });
    const grant = await license(email, "manual");
    assert.deepEqual(await getHpdgAccountAccess(buyer.id), { status: "granted", key: grant.key });
    await prisma.hpdgLicenseKey.update({ where: { id: grant.id }, data: { revokedAt: new Date() } });
  });

  let laterKey = "";
  const paymentId = `pi_${randomUUID()}`;
  await t.test("purchase after registration appears immediately; replay does not send or issue twice", async () => {
    let mails = 0;
    const ports = createStripeWebhookPorts({ paymentLinkIds: ["plink_qa"], sendKeyEmail: async ({ email: recipient }) => { assert.equal(recipient, email); mails++; } });
    const event = { type: "checkout.session.completed", data: { object: { id: `cs_${tag}`, payment_link: "plink_qa", payment_status: "paid", payment_intent: paymentId, customer_details: { email } } } };
    await handleStripeEvent(event, ports);
    await handleStripeEvent(event, ports);
    assert.equal(mails, 1);
    const access = await getHpdgAccountAccess(buyer.id);
    assert.ok("key" in access); laterKey = access.key;
    assert.equal(access.status, "purchased");
    const row = await prisma.hpdgLicenseKey.findUniqueOrThrow({ where: { key: laterKey } }); issued.push(row.id);
  });

  await t.test("cabinet and key downloads share the same five-ticket quota", async () => {
    const release = await prisma.hpdgRelease.create({ data: { version: "9.9.9-beta.1", title: "QA", page: "https://hamloprod.org/hpdg/releases/qa/", objectKey: "hpdg/qa.exe", sha256: "a".repeat(64), size: 123, isCurrent: true } });
    releaseId = release.id;
    const ports = { ...postgresDownloadPorts, signInstallerUrl: async () => "https://storage.example.invalid/qa.exe" };
    const fromAccount = await getHpdgAccountAccess(buyer.id); assert.ok("key" in fromAccount);
    for (let i = 0; i < 5; i++) {
      const key: string = i % 2 ? laterKey : fromAccount.key;
      assert.equal((await handleDownloadRequest({ licenseKey: key }, { ip: tag, country: null }, ports)).status, 200);
    }
    assert.equal((await handleDownloadRequest({ licenseKey: laterKey }, { ip: tag, country: null }, ports)).status, 429);
  });

  await t.test("refund removes account access and blocks the existing key", async () => {
    const ports = createStripeWebhookPorts({ paymentLinkIds: ["plink_qa"], sendKeyEmail: async () => {} });
    await handleStripeEvent({ type: "charge.refunded", data: { object: { id: `ch_${tag}`, payment_intent: paymentId, refunded: true } } }, ports);
    assert.deepEqual(await getHpdgAccountAccess(buyer.id), { status: "not_purchased" });
    assert.equal((await handleDownloadRequest({ licenseKey: laterKey }, { ip: tag, country: null }, postgresDownloadPorts)).status, 403);
  });

  await t.test("mail failure is retryable; account and shared-IP hourly limits cannot be bypassed", async () => {
    const request = { userId: limited.id, ip: `${tag}-limited`, locale: "en" as const };
    await assert.rejects(requestEmailVerification(request, { send: async () => { throw new Error("mail unavailable"); } }), /mail unavailable/);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: limited.id } })).emailVerifiedAt, null);
    assert.deepEqual(await getHpdgAccountAccess(limited.id), { status: "verify_email" });
    await prisma.emailVerificationToken.updateMany({ where: { userId: limited.id }, data: { createdAt: new Date(Date.now() - 120000) } });
    assert.equal((await requestEmailVerification(request, { send: async () => {} })).status, "sent");
    const reserved = await prisma.emailVerificationToken.findFirstOrThrow({ where: { userId: limited.id } });
    const tokens = Array.from({ length: 18 }, () => ({
      userId: limited.id, email: limited.email, tokenHash: verificationTokenHash(randomUUID()),
      ipHash: reserved.ipHash, expiresAt: new Date(Date.now() + 60000), createdAt: new Date(Date.now() - 120000),
    }));
    await prisma.emailVerificationToken.createMany({ data: tokens });
    let calls = 0;
    assert.equal((await requestEmailVerification({ ...request, ip: `${tag}-new-ip` }, { send: async () => { calls++; } })).status, "rate_limited");
    // A second account on the same IP still hits the shared limit.
    await prisma.user.update({ where: { id: stranger.id }, data: { emailVerifiedAt: null } });
    assert.equal((await requestEmailVerification({ ...request, userId: stranger.id }, { send: async () => { calls++; } })).status, "rate_limited");
    assert.equal(calls, 0);
  });
});
