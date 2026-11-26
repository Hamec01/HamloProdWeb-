# Admin contract workspace

The manual desktop-style LICENSEMAKER workflow lives at `/admin/contracts/new`,
with saved drafts and issued orders at `/admin/contracts`, standalone contacts at
`/admin/customers`, and seller settings at `/admin/contracts/seller`. Existing
orders/messages, registered account management, points and payment integrations
keep their existing routes. Admin navigation is an overlay so the form retains
its full width.

The eight-section form captures contract metadata, catalogue beat and delivery,
releases, rights/Content ID review, buyer/new song, exact payment amount, agreed
composition shares, signatures and recorded consent. Buyer passports are not
collected. Internal contact notes stay out of PDF. Registered accounts can be
selected explicitly; automatic email matching requires a verified account.

Saving and previewing drafts never creates an order, sells a beat, awards points
or sends email. Draft PDF exports carry a DRAFT watermark. Optimistic versions
prevent overwriting another tab's edits; seller identity is snapshotted on first
save. Final activation locks draft and beat rows in one transaction, requires
full payment, agreement/data consent, reviewed rights and 100% agreed shares,
and requires a saved delivery URL OR a private ZIP. An active reservation is
completed from its existing order, preserving the buyer's accepted document.

Activation freezes the final bilingual HTML and delivery references, marks the
beat SOLD, creates a paid order and awards 25 points once to a linked account.
Repeated activation returns that order. PDF generation can be retried through
history without repeating the sale. Standalone contacts without email are
supported: no registration or fabricated email is created and receipt delivery
is skipped. Existing Stripe/manual checkout behavior and issued snapshots are
preserved. Manual currencies are EUR/USD/RUB; public Stripe remains USD. New
manual amounts use integer `amount_minor` as the authoritative price; legacy
orders retain their existing whole-unit fields and display fallback.

Apply `20261126200000_admin_contract_workspace` before releasing the new server.
The migration is transactional and additive, except for widening currency and
manual no-email constraints. No existing orders, points, users or PDFs change.

Private contact imports use:

```
node --env-file=.env --import tsx scripts/import-contract-contacts.ts /absolute/private/contacts.json
```

The JSON array contains `{ importKey, data }` records. Data follows the private
contact schema. Keep the actual seed outside Git. Imports skip existing import
keys/emails, preserve administrator edits, create no orders/accounts and send no
messages. Never put customer contact details in source, screenshots committed
to Git, logs or deployment artifacts.

## Verification

- `npm run build`: generated Prisma client, production compilation and TypeScript.
- Focused ESLint on changed application components, routes and services.
- Full library suite on isolated DB; integration fixtures cannot run on primary.
- `WORKSPACE_INTEGRATION_TEST=1` enables the workspace integration test, guarded
  to `hamloprod_contract_workspace_test`. Real Chromium renders PDFs; storage
  is a local fixture and mail must be disabled. Tests cover drafts, stale saves,
  immutable final HTML/PDF, no-email sales, link/ZIP alternatives, exact cents,
  one-time points, duplicate activation and competing sales.
- Existing Stripe delivery integration also permits this isolated database and
  uses a signed fixture webhook and injected Checkout client; no charge occurs.
- `scripts/qa/contract-workspace.mjs` runs against the built local server on
  port 3491 with an isolated database and disabled mail. It verifies contact CRUD,
  form/save/reopen/preview, widths 320/390/1440, actual private PDF download,
  buyer delivery/points, ownership checks, roles and CSRF. It deletes fixture
  PDFs and database records in `finally`. Set the trusted local test origin in
  `AUTH_EXTRA_ORIGINS`; never weaken production origin checks for QA.

Template editing, distributor certificates, backup UI and historical desktop
contract imports remain outside this phase.

## Publication — 27 November 2026

Application commit `1ede546`, built from the then-current production baseline
`be94916`, was published as deployment `dpl_6p1DQZLD6LqZbiieutjpYRcembRK` and
promoted to `hamloprod.org`. The reviewed migration applied successfully; runtime
DML privileges were verified and existing user/order/purchase counts did not
change. The two authorized private desktop contacts were imported; repeating the
import added zero records and preserved existing values.

Validation: production build and changed-file ESLint passed; the full library
run reported 283 passed, 10 opt-in integrations skipped, zero failures. Workspace
and template focused tests passed (4 tests), as did the explicitly enabled Stripe
delivery integration. Browser QA passed the complete manual sale, PDF download,
account delivery, points, ownership, roles, CSRF and responsive form flow. Its
private PDF objects and database fixtures were deleted successfully. The isolated
QA database, QA database role and temporary credential were removed.

Before promotion, authenticated deployment probes returned HTTP 200 for all new
admin pages and existing sales; anonymous contact and preview access returned
401. A read-only browser check on the promoted site verified both imported
contacts, the client creation form, client prefilling, all eight editor sections,
320/390/1440 widths and the collapsible admin menu. Temporary verification sessions
were deleted. No real customer emails, payments or production test orders were
created. Deployment runtime error/fatal log groups were empty during verification.
