# Direct PayPal checkout

PayPal Orders v2 is independent of Stripe. Existing Stripe and RF manual payment
flows remain available. No PayPal Marketplace/Stripe routing is used.

- Beats: choose PayPal in either language, enter/reuse license profile, accept
  terms, review the frozen agreement, then pay USD. A completed, matching capture
  commits the exclusive sale, disables public downloads, awards 25 points once,
  attaches the snapshotted ZIP or delivery URL and generates the private PDF and
  receipt. Replayed webhooks cannot repeat the sale or points.
- HPDG: EUR 9.99 (the existing product price), guest email form before checkout,
  then one active key per email and idempotent email delivery. Verified accounts
  with that email see the purchased plugin and downloads. Update-campaign buyer
  selection includes paid PayPal purchases.
- HPDG808 tips: optional EUR amount, default 3, allowed 1–500. No license/key is
  issued for tips. The plugin download remains free.

## Production configuration

Create/use a PayPal Business REST app under Apps & Credentials. Live and Sandbox
credentials and webhook IDs must belong to the same app/environment.

Vercel project `hamlo-prod-web`, Settings → Environment Variables → Production:

| Name | Value | Type |
| --- | --- | --- |
| PAYPAL_MODE | `live` for real payments, `sandbox` for test accounts | Config |
| PAYPAL_CLIENT_ID | Client ID from that app | Secret |
| PAYPAL_CLIENT_SECRET | Secret from that app | Secret |
| PAYPAL_WEBHOOK_ID | ID of the webhook below | Secret |
| PAYPAL_CHECKOUT_ENABLED | `true` after the above are ready | Config |

Keep the existing `PAID_CHECKOUT_ENABLED=true`. No `NEXT_PUBLIC_` key or PayPal
JavaScript SDK is needed: the site redirects to PayPal-hosted checkout. Secrets
must not be pasted into chat or committed. Redeploy after saving variables.

Create a webhook in that same PayPal app with URL:

`https://hamloprod.org/api/paypal/webhook`

Subscribe to:

- `CHECKOUT.ORDER.APPROVED`
- `PAYMENT.CAPTURE.COMPLETED`
- `PAYMENT.CAPTURE.PENDING`
- `PAYMENT.CAPTURE.DENIED`
- `PAYMENT.CAPTURE.REFUNDED`
- `PAYMENT.CAPTURE.REVERSED`

The browser returns to `/paypal/return?payment=<local UUID>`. This is not proof
of payment. The server verifies the signed webhook through PayPal's API and/or
retrieves and captures the bound order directly. It checks order/reference IDs,
currency, expected server amount and a single completed full capture before
fulfilling. Guest return access uses a scoped HttpOnly cookie; beat confirmation
also requires the owning buyer account. No guest email or key is returned from
confirmation endpoints.

Create and capture calls have separate stable idempotency keys. Pending beat
payments claim inventory before any network call. Uncaptured checkouts expire in
30 minutes under the beat lock; approved but expired checkouts are never charged
by our server. Once capture has been attempted, uncertain/pending outcomes keep
inventory claimed until PayPal confirms success or a definitive rejection.
The order chat includes a payment-status check for both Stripe and PayPal.

Full refunds revoke PayPal-managed HPDG keys only when no other active purchase
supports that key. Partial refunds retain access. Beat refunds create an admin
review message and leave the beat SOLD; they do not silently resell an exclusive.

## Verification

`src/lib/payments/paypal/*.test.ts` includes pure REST/validation tests and an
opt-in PostgreSQL integration test (`PAYPAL_INTEGRATION_TEST=1`). Integration runs
assert database `/hamloprod_rf_payment_test` and disabled outgoing email. Fixtures
and new payment rows are removed at completion. Gateway/effect ports are replaced
with in-memory fixtures; no real PayPal calls are needed for these tests.

Browser QA: `scripts/qa/paypal-direct.mjs` against a built server on port 3495.
Server-only preload `scripts/qa/paypal-test-gateway.mjs` refuses any non-QA DB/mode
and intercepts all PayPal and Resend calls. Use fixture PayPal credentials,
`PAYPAL_BROWSER_QA=1`, `PAYPAL_MODE=live`, both checkout flags true and a
fixture mail key for the server; the browser runner requires its mail key blank.
Use a dedicated DML-only QA role and `AUTH_EXTRA_ORIGINS=http://localhost:3495`.
An actual private PDF is generated and deleted using an explicit ten-second
cleanup deadline. Browser fixture pages replace the external PayPal approval
page. These checks do not certify a real Sandbox or Live merchant transaction.

The additive migration `20261128010000_paypal_direct` must precede this release.
Without PayPal configuration the provider stays unavailable; Stripe/RF sales do
not depend on PayPal credentials. Apply matching credentials and verify a genuine
Sandbox purchase before considering the merchant connection proven end to end.

## Sandbox isolation on the published site

Sandbox checkout is available only to an authenticated administrator. It tests
PayPal connectivity and ends with an explicit test-success screen. No real beat
is marked SOLD, no PDF or HPDG key is issued and no points are awarded. Each
payment persists its `mode`, so switching the site to Live cannot fulfill an old
Sandbox payment. The existing real sale flow is tested separately using injected
gateway fixtures and an isolated database.

Migration `20261128020000_paypal_sandbox_isolation` adds the persisted environment.
For the full browser sale fixture, use `PAYPAL_MODE=live` with the QA-only client
ID `qa-client` and the preload: both PayPal API hosts are intercepted. The
Sandbox-only browser fixture uses `PAYPAL_MODE=sandbox` and verifies admin access
and absence of entitlements. No real API credentials are used by either fixture.
