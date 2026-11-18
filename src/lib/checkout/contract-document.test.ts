import test from "node:test";
import assert from "node:assert/strict";
import { contractReviewDocument } from "./contract-document";

test("contract review keeps the original legal text and adds a responsive isolated presentation", () => {
  const snapshot = '<!doctype html><html><head><style>body{color:#171512;font-size:9.5pt}</style></head><body><main><p>Agreed terms &amp; price: $25</p><article lang="ru">Условия договора</article></main></body></html>';
  const review = contractReviewDocument(snapshot);
  assert.equal(review.slice(review.indexOf("<body>")), snapshot.slice(snapshot.indexOf("<body>")));
  assert.ok(review.includes('name="viewport"'));
  assert.ok(review.includes("16px/1.65"));
  assert.ok(review.includes("default-src 'none'"));
  assert.ok(review.includes("form-action 'none'"));
  assert.ok(review.includes("img-src data:"));
  assert.equal(snapshot.includes("data-contract-screen"), false);
});
test("contract review handles older body-only snapshots without interpreting replacement tokens", () => {
  const snapshot = '<p>Fee: $& / $1 / $25</p>';
  const review = contractReviewDocument(snapshot);
  assert.ok(review.endsWith(snapshot));
  assert.ok(review.includes('name="viewport"'));
});
