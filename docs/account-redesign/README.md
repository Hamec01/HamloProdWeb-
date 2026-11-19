# Account library and compact beat catalogue

Implementation: `feat/account-library-redesign`, based on production source
`82c126b`. No database migration or new application dependency is needed.

The account opens directly into owned beat purchases. A shared account shell
provides desktop sidebar navigation and a native mobile section selector,
including the messages page. Purchases and unpaid requests remain separate.
Search matches the owned beat title or CASE number, and supports sorting and
20-row pagination. Search and pagination survive the sign-in return URL.
Ratings have their own section. Plugin downloads explicitly distinguish the free
HPDG 808 installer from HPDG access with an emailed license key; a generic
plugin link is not presented as proof of ownership.

Purchase rows place beat files and PDF licenses first, show an order-conversation
button and an unread state, and explain what to do when a file is missing.
Existing ownership/payment checks remain enforced by the download endpoints.
Both ZIP and secondary producer-provided delivery links remain accessible.

The catalogue uses compact artwork and actions, two columns on large screens,
and a single compact column on phones. Mobile cards put preview, price and
purchase together. The full beat page retains descriptions and secondary actions.
The optional desktop carousel is collapsed initially; mobile starts with filters
and search. Sold beats remain visible and cannot be played or purchased.

On phones, the empty Beats player is hidden. Active playback uses a compact
panel with play/pause, next and an expandable full set of controls. The same
audio elements remain mounted while expanding. Existing mobile navigation
continues to follow the actual panel height and safe-area spacing.

## Verification

- Production webpack build, TypeScript, changed-component ESLint and diff checks.
- Ten existing navigation, pagination and PDF download tests.
- `scripts/qa/account-redesign.mjs`: actual production-mode Next application,
  isolated PostgreSQL and Chromium at 320, 390, 768 and 1440 px. Exercises owned
  purchase/request lists, long titles, missing files, multi-page history, search,
  sorting, mobile navigation, unread messages, ratings, rewards, real profile
  persistence, plugin access labels, English, empty accounts and login return.
- ZIP route creates a signed redirect using dummy local QA storage configuration.
  Foreign/unpaid ZIP and PDF requests are denied. Positive PDF streaming is
  covered by the existing download tests. No new real PDF is issued in browser QA.
- Preview audio is served by the browser test's local fixture. Playback, player
  expansion, mobile-navigation clearance and purchase-chooser Escape/focus work.
  Payment/provider, email and real object-storage requests are not made.

## Re-running browser QA

The script requires a local app at `http://localhost:3485` and an ignored
`.env.local` pointing specifically to `hamloprod_account_redesign_test`.
It asserts that database name before resetting its test fixtures. Initialize
that isolated database with the existing migrations. The server must use the
same test database and session secret; do not inherit production environment
variables when starting it. Supply dummy `storage.example.invalid` S3 settings
for local signing, disable paid checkout, and omit provider/email credentials.

Run `node scripts/qa/account-redesign.mjs` from this checkout. Screenshots are
written to `/tmp/hamlo-account-redesign-qa`. The database and local server used
for the completed verification are removed/stopped after QA.

Published on 2026-11-19 at https://hamloprod.org (see publication details below).

## Measured layouts and previews

At 390px the representative available/reserved catalogue card is 156px high;
ordinary purchased rows are 139px and long-title rows are 155px. At 320px the
same available card is 174px. Download/PDF targets retain a 44px minimum height.
All four verified viewport widths have no horizontal page overflow. These are
fixture measurements, not fixed heights or a production data benchmark.

- [Mobile purchases](mobile-purchases.png)
- [Desktop purchases](desktop-purchases.png)
- [Mobile catalogue](mobile-catalogue.png)

The final production build and browser QA pass. There are no JavaScript errors
in the completed run. The 28 fixture orders and 75-point balance are unchanged
by browsing, search, messages, profile saving and player interaction.

## Extended interaction audit — 2026-11-19

The extended audit uses `scripts/qa/account-layout-interactions.mjs` after the
baseline fixtures are seeded. It checks 320×568, 360×640, 390×844, 430×932,
640×800, 768×1024, 844×390 (phone landscape), 1024×768, 1280×800,
1366×768, 1440×900 and 1920×1080. Across the seven account/catalogue pages,
1,133 representative targets are scrolled into view and checked against
`elementFromPoint` to detect actual obstruction, in addition to page/card bounds.
Native dialogs are checked against their own top-layer bounds; hidden carousel
contents do not count as visible targets. Long detail-page headings are checked
at all twelve sizes as well.

Two issues found and fixed:

- A very large valid integer price could push Buy outside a narrow catalogue card.
  Catalogue controls now wrap when needed.
- A long unbroken beat name could be clipped by the detail panel. Its heading
  now wraps unbroken words instead of hiding them beyond the panel.

Actual mouse/touch actions cover downloads, order messages, search, sorting,
pagination, mobile section selection, desktop sidebar/account menu, purchase
chooser controls and focus restoration, liking and clipboard sharing. At 320×568,
the real audio element keeps playing while the player expands/collapses and the
account sheet opens/closes; the dock clears both player states.

The positive download audit uses the actual application handlers, isolated
PostgreSQL and a local HTTPS storage fixture. ZIP, secondary ZIP and pre-rendered
synthetic PDF attachments are downloaded through browser controls at 320, 390
and 1366px and their file signatures are verified. No real customer license,
provider payment, outgoing email or production object is created. The final
application build, TypeScript and changed-file lint pass. No browser JavaScript
errors occurred, and order counts and buyer points did not change.

For reproduction, prepare the baseline database and a dedicated QA role rather
than sharing the connection-limited migration role. Create a localhost TLS
certificate/key under `/tmp/hamlo-account-layout-fixtures/{cert,key}.pem` (the
certificate must include `DNS:localhost`). Point the ignored test environment's
S3 endpoint/public base at `https://localhost:3486` and `/qa-public`. Start the
local application with `NODE_EXTRA_CA_CERTS` pointing to that certificate; keep
all other provider/email credentials omitted. The extended script serves its
own storage fixture on loopback. Run the full script normally; the optional
`--interactions-only` reuses an already completed `matrix.json` for focused
interaction rechecks, and `--desktop-only` narrows those actions to the desktop.
Neither option skips the twelve detail-heading or short-screen player checks.

- [Machine-readable result](layout-report.json)
- [Verified desktop](desktop-verified.png)
- [Verified phone](mobile-verified.png)

The QA server, dedicated database/role and checkout-local test credentials were
removed after the audit. Publication completed on 2026-11-19; see the release record below.


## Publication — 2026-11-19

Application source `49f84af612db2af87a7890864ae654a8eab1753c` was packaged from a
clean Git archive and deployed with production settings as
`dpl_8JE9E9tooCaADWz2Fn2PRygpFzxB`
(`https://hamlo-prod-e1qnvqh71-inkeritm-4372s-projects.vercel.app`). The remote
Node.js 24 / Next.js production build and TypeScript checks passed. No QA
environment, credentials or local build output was uploaded. This release needs
no schema migration and changes no project environment variables.

Before promotion, 16 HTTP checks passed for the compact catalogue, auth page,
exact account search/sort/page return destinations, request/message destinations,
private file/PDF denial, profile/payment API authentication, invalid Stripe
signature denial, HPDG808 1.0.1 and both checkout return destinations plus protected
agreement/payment pages. Chromium verified 320, 390, 1366 and 1920px catalogue
layouts, the real purchase chooser and focus restoration, mobile navigation and
account sign-in return. No browser JavaScript errors occurred in that run.

Vercel confirmed both `hamloprod.org` and `hamlo-prod-web.vercel.app` alias
mappings completed. A fresh alias lookup confirms the canonical domain points to
this deployment. Previous live deployment, retained for rollback:
`dpl_B1ZxFrXcjscdRzEsSHpJg1JP1qDt`.

Post-release canonical catalogue fetching through authenticated Vercel access
returned 200 and the new `data-beat-card` markup. The profile followed its sign-in
redirect; HPDG808 returned 200 with version 1.0.1. Direct unauthenticated checks
also confirmed the profile redirect and auth page. Raw catalogue requests and the
ordinary automated browser encountered Vercel Security Checkpoint (403), including
a 30-second wait for browser verification. This same limitation is recorded for
the prior live release in `docs/mobile-navigation.md`; protection settings were
not changed. Therefore full ordinary-browser post-publication verification of the
canonical domain is limited. The identical deployed build passed the separate
staged browser checks above. No production user was impersonated to inspect the
private account; the complete signed-in flow remains verified on isolated QA data.

The deployment's error/fatal log scan contained one diagnostic from our unsigned
probe of the legacy Lava endpoint: `LAVA_WEBHOOK_SECRET` is not configured. That
route is byte-identical to the previous production source, the environment was
not changed, and this unused provider is outside the redesign gate. The Stripe
signature rejection passed. No account/catalogue/Stripe application exceptions
were returned in the scanned records.

No production customer, purchase, message, loyalty award, license PDF, real
payment or outgoing email was created for publication checks. Local temporary
browser-access cookies and cookie-bearing response headers were removed after
verification. The tested application source remains unchanged by this release
record.
