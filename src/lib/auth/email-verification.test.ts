import test from "node:test";
import assert from "node:assert/strict";
import { buildVerificationEmail, normalizeBuyerEmail, validVerificationToken, verificationTokenHash } from "./email-verification";

test("verification mail carries a same-site fragment token and no license", () => {
  const token = "ab".repeat(32);
  for (const locale of ["ru", "en"] as const) {
    const mail = buildVerificationEmail(token, locale);
    const url = new URL(mail.text.split("\n")[2]);
    assert.equal(url.origin, "https://hamloprod.org");
    assert.equal(url.pathname, "/auth/verify-email");
    assert.equal(url.searchParams.get("lang"), locale);
    assert.equal(url.hash, `#token=${token}`);
    assert.ok(!url.search.includes(token));
    assert.ok(mail.html.includes(url.href));
    assert.ok(!mail.html.includes("HPDG-"));
  }
  assert.throws(() => buildVerificationEmail('" onload="alert(1)', "en"));
  assert.equal(validVerificationToken(null), false);
  assert.equal(validVerificationToken("a".repeat(65)), false);
  assert.equal(validVerificationToken(token), true);
  assert.equal(verificationTokenHash(token).length, 64);
  assert.notEqual(verificationTokenHash(token), token);
  assert.equal(normalizeBuyerEmail(" Buyer@Example.COM "), "buyer@example.com");
});
