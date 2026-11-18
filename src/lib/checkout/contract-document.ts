/** Screen-only presentation. The accepted snapshot and generated PDF are never
 * rewritten; sandboxed srcDoc keeps its print styles out of the checkout page. */
export function contractReviewDocument(snapshot: string) {
  const presentation = `<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'" />
<style data-contract-screen>
html { color-scheme: light; scroll-behavior: auto; }
body { margin: 0 !important; background: #fff !important; color: #171512 !important; font: 16px/1.65 Arial,sans-serif !important; overflow-wrap: anywhere; }
main { width: 100% !important; max-width: 820px !important; margin: auto !important; padding: 20px !important; }
h1 { font-size: 21px !important; line-height: 1.35 !important; } h2 { font-size: 18px !important; line-height: 1.4 !important; }
p { font-size: 16px !important; line-height: 1.65 !important; }
.meta { flex-wrap: wrap; gap: 8px; } .signatures { grid-template-columns: minmax(0,1fr) !important; gap: 16px !important; }
img { max-width: 100% !important; } article,section { min-width: 0; } .language-break { scroll-margin-top: 20px; }
@media (max-width: 420px) { main { padding: 16px !important; } h1 { font-size: 19px !important; } }
</style>`;
  return /<\/head\s*>/i.test(snapshot) ? snapshot.replace(/<\/head\s*>/i, () => `${presentation}</head>`) : `${presentation}${snapshot}`;
}
