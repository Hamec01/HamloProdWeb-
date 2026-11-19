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

This change has not been published.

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
