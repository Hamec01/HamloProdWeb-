import { ensureOrderLicense } from "./issue";

/** Call only after authorizing access to the paid order. Keep private storage
 * off the browser's network path and reuse the already-issued document. */
export async function contractPdfDownload(orderId: string, deps = { ensureLicense: ensureOrderLicense, fetchPdf: fetch }) {
  const pdf = await deps.ensureLicense(orderId);
  const response = await deps.fetchPdf(pdf.downloadUrl, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw new Error("PDF_DOWNLOAD_FAILED");
  return new Response(response.body, { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="HamloProd-${orderId.replace(/[^a-zA-Z0-9-]/g, "")}.pdf"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
