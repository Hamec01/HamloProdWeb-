import test from "node:test";
import assert from "node:assert/strict";
import { licenseAccessKind } from "./account-access";

test("only valid paid licenses show Purchased; manual licenses are grants", () => {
  const base = { source: "stripe", stripePaymentId: "pi_1", revokedAt: null, checkouts: [] };
  assert.equal(licenseAccessKind(base), "purchased");
  assert.equal(licenseAccessKind({ ...base, source: "stripe-csv" }), "purchased");
  assert.equal(licenseAccessKind({ ...base, source: "stripe-csv", stripePaymentId: null }), null);
  assert.equal(licenseAccessKind({ ...base, source: "manual", stripePaymentId: null }), "granted");
  assert.equal(licenseAccessKind({ ...base, source: "manual", checkouts: [{ refundedAt: null }] }), "purchased");
  assert.equal(licenseAccessKind({ ...base, checkouts: [{ refundedAt: new Date() }] }), null);
  assert.equal(licenseAccessKind({ ...base, checkouts: [{ refundedAt: new Date() }, { refundedAt: null }] }), "purchased");
  assert.equal(licenseAccessKind({ ...base, revokedAt: new Date() }), null);
  assert.equal(licenseAccessKind({ ...base, source: "unknown" }), null);
});
