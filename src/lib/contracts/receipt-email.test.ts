import test from "node:test";
import assert from "node:assert/strict";
import { buildReceiptEmail, RECEIPT_FROM } from "./receipt-email";
const input = { orderId: "123", email: "buyer@example.invalid", title: '<Beat & "Title">', deliveryUrl: "https://disk.yandex.ru/d/example?file=beat&download=1", hasZip: false, language: "ru", pdf: new TextEncoder().encode("%PDF-fixture") };
test("receipt attaches the PDF and an escaped direct beat link from the requested sender", () => {
  const mail = buildReceiptEmail(input);
  assert.equal(mail.from, RECEIPT_FROM);
  assert.equal(mail.from, "HamloProd <hello@hamloprod.org>");
  assert.deepEqual(mail.to, [input.email]);
  assert.equal(Buffer.from(mail.attachments[0].content, "base64").toString(), "%PDF-fixture");
  assert.ok(mail.text.includes(input.deliveryUrl));
  assert.ok(mail.html.includes('&lt;Beat &amp; &quot;Title&quot;&gt;'));
  assert.ok(mail.html.includes('file=beat&amp;download=1'));
  assert.ok(!mail.html.includes(input.title));
});
test("ZIP receipts explain account access, without putting an expiring storage URL in the letter", () => {
  const mail = buildReceiptEmail({ ...input, deliveryUrl: null, hasZip: true, language: "en" });
  assert.ok(mail.text.includes("after signing in"));
  assert.ok(mail.text.includes("https://hamloprod.org/orders/123"));
  assert.ok(!mail.text.includes("storage"));
});
test("receipt never renders an executable or credential-bearing delivery link", () => {
  for (const deliveryUrl of ["javascript:alert(1)", "https://user:pass@example.invalid/beat"]) {
    const mail = buildReceiptEmail({ ...input, deliveryUrl });
    assert.ok(!mail.html.includes(deliveryUrl));
    assert.ok(!mail.text.includes(deliveryUrl));
  }
});
