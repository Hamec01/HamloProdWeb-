# HPDG purchases in the account library

Source: `feat/hpdg-account-access`, based on published Beta 9 (`87706f5`).
Checkout: `/home/deploy/projects/hamloprod-web-worktrees/hpdg-account-access`.

HPDG checkout continues to issue an emailed license key without creating an
account. New key emails include registration and sign-in links returning to
`/profile?tab=vst`. Signup in the VST flow requests account-email confirmation;
mail failure preserves the account/session and leaves a retry button. Existing
buyers receive no automatic invitation or resend on rollout.

The library matches the verified **account** email against active licenses,
ignoring case and surrounding spaces. Buyer contact/license-profile fields do
not grant access. Paid Stripe/CSV licenses display Purchased; manual grants
display Access granted. Refunded payments and revoked licenses cannot authorize
paid access. Matching is performed on every library view and account download,
so both purchase-before-signup and purchase-after-signup work without backfill.

## Interfaces

- `POST /api/auth/email-verification`: authenticated, same-origin send/resend;
  accepts `{ locale: "ru" | "en" }`, sends only to the current account email.
- `POST /api/auth/email-verification/confirm`: authenticated, same-origin,
  accepts `{ token }`; consumes the token for the current user and current email.
- `POST /api/hpdg/account-download`: authenticated, same-origin, no license or
  email input. Uses the current account entitlement and existing download service.
  Response matches the existing `{ url, sha256, version, size }` download response.
- Signup accepts optional `next` and `locale`, and reports
  `verificationEmailSent` for new accounts in the VST flow.
- `/auth/verify-email?lang=ru|en#token=...`: GET displays confirmation controls;
  only the explicit POST confirms. Login preserves the token in a URL fragment,
  including on the login page, keeping it out of HTTP URLs and Referer headers.

Tokens contain 32 random bytes, expire after 24 hours and are stored only as
SHA-256 hashes, bound to user ID and normalized account email. Confirmation
consumes all outstanding tokens for that user. Concurrent sends are serialized
by IP and account: 60-second cooldown, five attempts/account/hour and twenty
attempts/IP/hour, counting provider failures too. IPs are stored as HMACs.

Account downloads reuse the existing five-ticket/24-hour license quota,
revocation check, download log and ten-minute installer URLs. API responses use
`Cache-Control: no-store`. The account library remains dynamically rendered.
The existing plugin and emailed-key download API is unchanged.

## Migration and rollout

Apply `20261126180000_hpdg_account_access` before starting the new application.
It adds `email_verification_tokens` and an index on normalized active-license
emails. The standard migrator's existing default privileges grant runtime table
access; verify SELECT/INSERT/UPDATE/DELETE privileges if a different migration
role is used. Existing `emailVerifiedAt` values remain authoritative; users whose
value is null must confirm. No purchase data changes or historical emails are
required. Existing Resend configuration is reused; no new production secrets.

## Local verification

Use a disposable database named `hamloprod_hpdg_account_test`, with its URLs and
a test SESSION_SECRET in ignored `.env.local`. Never point the integration or
browser scripts at the production database. The scripts check the DB name.

```bash
npm ci
node --env-file=.env.local node_modules/prisma/build/index.js generate
node --env-file=.env.local node_modules/prisma/build/index.js migrate deploy
node --env-file=.env.local --import tsx --test src/lib/hpdg/account-access.integration.test.ts
npm run build
```

Set `HPDG_ACCOUNT_INTEGRATION_TEST=1` for the integration test. For browser QA,
start the built application on localhost:3488 with the local environment and
these extra test-process variables:

```text
HPDG_ACCOUNT_BROWSER_QA=1
RESEND_API_KEY=qa-mail-not-a-real-key
HPDG_ACCOUNT_MAIL_CAPTURE=/tmp/hamlo-hpdg-qa-mail.jsonl
AUTH_EXTRA_ORIGINS=http://localhost:3488
```

Preload `scripts/qa/hpdg-account-mail-hook.mjs` with Node `--import` when starting
Next. The preload refuses non-test databases/credentials, intercepts only Resend
emails to `example.invalid`, captures messages locally and simulates failures for
`fail-` recipients. It is never imported by the application.
Run `scripts/qa/hpdg-account-access.mjs` with the same local DB and capture path.
Screenshots go to `/tmp/hamlo-hpdg-account-browser`.

Coverage: old imported purchases, later purchases, email case/whitespace,
unverified and foreign accounts, profile-contact-email isolation, one-time and
expired tokens, mail failures, concurrent sends, account/IP send limits, Stripe
replay/refunds, revocation, shared download quota, login with a confirmation
fragment, key copying and 320px/390px layouts. Real inbox delivery and a real
installer transfer are outside local QA; email and installer content are mocked.

## Verification result — 26 November 2026

The focused auth, navigation, key-email, Stripe, download and new account tests
passed: 42 tests, zero failures. The integration scenario used a separate
PostgreSQL 16 container and applied all migrations from scratch. ESLint passed
for every changed JavaScript/TypeScript file. Production build and TypeScript
checks passed.

Browser verification used the production build with mocked Resend delivery and
installer bytes. Registration, logged-out email confirmation through login,
explicit one-time confirmation, old-purchase recognition, key copying, download
button, ten-minute links, shared quota, origin/session guards, revocation and
mail-failure recovery passed. Desktop and 320px/390px screenshots were inspected;
there were no browser JavaScript errors. A client-router fragment duplication
found in QA was fixed by using full document navigation for confirmation/login
handoffs. No real payments, customer emails or production database writes were
performed during implementation. Publication is recorded below.


## Publication — 26 November 2026

The user approved application of the migration and publication. Migration
`20261126180000_hpdg_account_access` was applied to the primary `hamloprod`
database. SELECT/INSERT/UPDATE/DELETE privileges for `hamloprod_app` and the
normalized-license-email index were verified. No customer purchase rows were
modified or backfilled.

Application commit `ee02e4f`, with upload exclusions in `0b6a662`, was built
remotely using the existing production environment as deployment
`dpl_7LSvVJxaZpJysH7BEkueq36zLWWd`:
`https://hamlo-prod-korrnbr52-inkeritm-4372s-projects.vercel.app`.
The source upload was checked against all tracked runtime source and assets;
local environment files, internal documents, deployment credentials and QA
scripts were excluded. The remote production build completed successfully.

Before promotion, the protected deployment passed HTTP checks for both auth
languages and the existing Beta 9 product pages. A temporary synthetic account
was registered with a beats return destination so no email was sent. A temporary
manual grant and one-time token exercised the unverified access guard, explicit
confirmation, replay rejection, normalized-email matching, server-side identity
selection, private cabinet rendering and current Beta 9 installer download. A
1,024-byte range of the signed installer returned 206. Revocation immediately
denied access. The synthetic user, license, confirmation token, public session
and download ticket were deleted after the checks. Purchased classification and
mail delivery behavior were covered by the earlier isolated tests; production
QA did not fabricate a paid sale or call the email provider.

Native Vercel promotion completed and both `hamloprod.org` and
`hamlo-prod-web.vercel.app` were verified to point to this deployment. Canonical
HTTP checks passed for RU/EN confirmation pages, signup entry, the unchanged
Beta 9 product/metadata endpoints, and authentication/no-store guards on all
three new POST endpoints. The deployment error/fatal log scan found no entries.

Previous production deployment retained for rollback:
`dpl_9n9pe1E1w9xRTG5ryttfuxc9gNBi`. The additive migration is compatible with
that application version and does not need reversal for an application rollback.
Existing buyers were not emailed. Real inbox delivery remains untested.

A final live-browser check found an existing intrinsic-width problem on the
Russian registration heading at 390px. Follow-up application commit `62aed17`
constrains the auth/confirmation panels to the available width and scales the
registration heading on mobile. The local RU/EN 320px/390px checks passed and
the staged production HTML was verified before promotion.

Final READY production deployment:
`dpl_8JCx9AS6qLSLQM1LxFRkRYupXNhj`
(`https://hamlo-prod-c2oka739z-inkeritm-4372s-projects.vercel.app`). Both canonical
aliases point to this deployment. The final deployment's error/fatal log scan
found no entries. The prior functional release
`dpl_7LSvVJxaZpJysH7BEkueq36zLWWd` is also retained.

A read-only aggregate check confirmed three existing active paid licenses with
payment references: two Stripe webhook licenses and one imported Stripe CSV
license. No buyer identities or keys were exported or changed.

Canonical Chromium checks confirmed RU registration/confirmation and EN
registration at 320px/390px. The last anonymous EN confirmation navigation was
interrupted by Vercel's bot challenge (`x-vercel-mitigated: challenge`), which
subsequently affected the automated client's direct requests. This is recorded
as a verification limitation; firewall/protection settings were not changed.
The native Vercel authenticated fetch independently returned 200 and the correct
EN confirmation page. All eight local RU/EN page/width checks passed; the earlier
isolated full buyer-flow browser checks had no JavaScript errors. The temporary
local preview server was stopped.

## English-only key emails — 26 November 2026

At the owner's request, application commit `a7bf3e8` removes the Russian
translation from the license email subject, plain text and HTML. The email now
uses English download, registration and sign-in links. Stripe fulfillment and
the administrator's existing "на email" action share this template.

Ten focused mail/webhook/verification tests passed, followed by the four updated
key-email tests and ESLint. The production build and TypeScript check succeeded.
READY deployment `dpl_8V4dYDfJC3uNz9qyKu1JpkBdXTc4`
(`https://hamlo-prod-mxjv418ta-inkeritm-4372s-projects.vercel.app`) was promoted;
both `hamloprod.org` and `hamlo-prod-web.vercel.app` were verified to point to it.
The deployment error/fatal log scan returned no entries. No emails were sent as
part of this change. Previous production retained:
`dpl_8JCx9AS6qLSLQM1LxFRkRYupXNhj`.
