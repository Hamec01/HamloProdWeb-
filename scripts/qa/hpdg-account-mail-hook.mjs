// Test-process preload only. Never imported by application code.
import assert from "node:assert/strict";
import { appendFileSync } from "node:fs";

assert.equal(process.env.HPDG_ACCOUNT_BROWSER_QA, "1");
assert.equal(new URL(process.env.DATABASE_URL).pathname, "/hamloprod_hpdg_account_test");
assert.equal(process.env.RESEND_API_KEY, "qa-mail-not-a-real-key");
assert.ok(process.env.HPDG_ACCOUNT_MAIL_CAPTURE?.startsWith("/tmp/"));
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url === "https://api.resend.com/emails") {
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer qa-mail-not-a-real-key");
    const message = JSON.parse(String(init?.body));
    assert.ok(message.to.every((email) => email.endsWith("@example.invalid")));
    if (message.to[0].startsWith("fail-")) return Response.json({ message: "Simulated mail failure" }, { status: 503 });
    appendFileSync(process.env.HPDG_ACCOUNT_MAIL_CAPTURE, JSON.stringify(message) + "\n");
    return Response.json({ id: "qa-mail" });
  }
  return originalFetch(input, init);
};
