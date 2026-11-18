# Delivery links from any service — 2026-11-18

Beat delivery accepts HTTP and HTTPS links from any host, including Yandex Disk,
Google Drive, Dropbox and direct file URLs. The saved URL retains its path,
query and fragment; surrounding whitespace is trimmed. Invalid URLs,
non-web schemes, embedded credentials and values over 4000 characters are
rejected. Empty input still removes the saved link.

The administrator's delivery form and license-page instructions now describe
any service. The button reads «Сохранить ссылку». Existing payment confirmation,
private ZIP delivery and paid-order disclosure rules are unchanged.

Application commit `6a83475` was built with production settings as deployment
`dpl_7zuLea31f9hq5e3vvwvx37BMWega`
(`https://hamlo-prod-q1g9g0d8i-inkeritm-4372s-projects.vercel.app`).
After READY and staged checks, promotion completed for `hamloprod.org` and
`hamlo-prod-web.vercel.app`; the canonical domain's deployment ID was verified.

Three delivery-validation tests passed. TypeScript, changed-file ESLint and the
production build passed. Staged and canonical checks passed for catalogue
search, HPDG808 1.0.1, protected admin page/API, anonymous private ZIP denial and
unsigned Stripe webhook rejection. The deployment error/fatal runtime-log query
returned no entries. Verification did not save a production delivery URL, create
a purchase or process a real payment. No schema migration was needed.

Source checkout: `/home/deploy/projects/hamloprod-web-worktrees/license-maker`.
