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
performed. This change has not been deployed.
