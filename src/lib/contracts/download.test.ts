import test from "node:test";
import assert from "node:assert/strict";
import { contractPdfDownload } from "./download";

test("PDF download streams the issued bytes as a private same-origin attachment", async () => {
  const bytes = new TextEncoder().encode("%PDF-1.7\nissued document");
  const response = await contractPdfDownload("order-123", {
    ensureLicense: async (id) => { assert.equal(id, "order-123"); return { key: "private-key", downloadUrl: "https://storage.example.invalid/signed" }; },
    fetchPdf: async (url, options) => { assert.equal(url, "https://storage.example.invalid/signed"); assert.equal(options?.redirect, "error"); return new Response(bytes); },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("content-disposition"), 'attachment; filename="HamloProd-order-123.pdf"');
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("location"), null);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
});

test("PDF download does not serve an upstream error as a successful PDF", async () => {
  await assert.rejects(contractPdfDownload("order-123", {
    ensureLicense: async () => ({ key: "private-key", downloadUrl: "https://storage.example.invalid/signed" }),
    fetchPdf: async () => new Response("access denied", { status: 403 }),
  }), /PDF_DOWNLOAD_FAILED/);
});
