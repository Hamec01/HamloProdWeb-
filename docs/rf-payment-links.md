# Per-beat RF payment links

In `/admin/beats`, choose Edit, then **Оплата РФ / ЮMoney**. Save an HTTPS
payment link with the correct RUB amount for that beat. This destination is
separate from the private delivery URL/ZIP and is never added to public beat
DTOs. Removing the URL disables new transitions. If the destination changes,
an existing attempt is blocked from reopening until the buyer contacts the
producer; it never silently switches to a different destination.

The Buy beat chooser retains Stripe and adds a RUB path (`payment=ru`) on both
interface languages. The checkout accepts `ru_link` as a user-facing choice,
but persists the existing `contact` provider with RUB prices. Existing contact,
Stripe, points redemption and personal messages keep their existing flows.

The buyer signs in, completes their name/country/city/email and accepts terms
and data consent. The saved license profile prefills these fields. They review
the bilingual contract before the payment button becomes available. A prepared
private file URL OR ZIP is required before returning a payment destination.

Clicking the button POSTs to `/api/orders/[orderId]/ru-payment`. Only the order's
buyer may open it, with a trusted Origin, an accepted usable HTML snapshot, a
positive RUB contact order at the current RUB catalogue price and available
inventory. No paid/free order can use this route. The service locks the beat
and order, records the requested transition and establishes a 30-minute hold.
Reopening does not extend an active hold. Existing weekly holds are preserved;
expired holds are cleared by the existing reservation logic. No payment API is
called. A recorded transition means the buyer requested the external page;
third-party page loading and actual money receipt are not asserted.

Once payment is opened, checkout cannot replace the buyer/order/agreement
snapshot. Further contract preview requests return the saved HTML unchanged.
The producer sees the timestamp/count and a pending-check notice in sales and
the order conversation. A private counter in the admin header polls every 15
seconds and links to pending requests. It counts active unconfirmed attempts,
not confirmed payments. Archiving removes a request from that counter; a later
payment transition restores it to active requests.

The producer compares the transfer amount, payer and order reference in ЮMoney,
then checks **Оплата получена** and confirms the order. Existing atomic manual
fulfillment marks SOLD, freezes delivery, issues PDF, awards 25 points once and
sends the configured receipt. Clicking or reopening a payment link alone never
sells the beat, issues files/PDF, grants points or sends a receipt. The buyer is
told to reopen payment from the site if their hold expires, rather than paying
from a stale external tab.

## Database and verification

Apply `20261127010000_rf_payment_links` before deploying. It adds only
`beat_ru_payment_links` and `ru_payment_attempts` with foreign keys and basic
constraints; it changes no existing orders, users, files or payment settings.

`RF_PAYMENT_INTEGRATION_TEST=1` enables the service integration test, guarded to
`hamloprod_rf_payment_test` with mail disabled. It covers owner/consent/delivery/
price gates, first/repeated transitions, missing/changed URLs, concurrent buyers,
weekly hold preservation, expiry, immutable delivery and manual PDF/25 points.
Storage is an in-memory fixture for that test; Chromium renders the actual PDF.

`scripts/qa/rf-payment-links.mjs` uses a built local server on :3493 and the same
isolated database. The configured external payment page is intercepted locally;
no real transfer is made. The browser checks per-beat admin settings, saved
profile data, agreement preview, actual navigation intent, 30-minute hold,
notifications, rewriting rejection, ownership/roles/CSRF, manual confirmation,
a real private PDF download, delivered link, one-time points and mobile widths.
It deletes private fixture PDFs and database records in `finally`. Never run
these fixtures against primary, send real customer mail or use a real payment
destination for QA.

## Buyer payment report and 24-hour review hold

After an opening attempt, **Я оплатил — отправить на проверку** POSTs to the
owner-only `/api/orders/[orderId]/ru-payment/report` route. It records a buyer
self-report and extends their reservation to 24 hours from the first report,
while preserving a longer weekly hold. Repeated reports do not extend it again.
A report does not set paid, issue files, award points or send a receipt.

After reporting, the payment-opening route is blocked to discourage a duplicate
transfer. The admin request and chat show the self-report distinctly from the
initial opening. If a late report arrives after another buyer acquired a hold,
it is recorded for the producer's review without taking that buyer's reservation;
the reporting buyer is told that the hold could not be extended. The producer
must check the transfer and availability before confirming. Apply migration
`20261127011000_rf_payment_reports` together with the base RF-link migration.

## Publication — 27 November 2026

Application commits `724c279` and `deddf30` were published as deployment
`dpl_SiemQz5SGa9vZf9SKREDG8otHRtt` and promoted to `hamloprod.org` and the
project's production alias. Both additive RF migrations applied successfully;
runtime DML privileges were verified, and existing user/order/purchase counts
remained unchanged. No production payment links or test orders were inserted.

The production build and changed-file ESLint passed. The library run reported
283 passed, 11 opt-in integrations skipped, zero failures; the RF service test
was enabled in that run. The extended RF service integration additionally
verified 24-hour reports, duplicate-report idempotence, weekly-hold preservation
and late reports that do not take another buyer's hold. The explicitly enabled
existing Stripe integration passed as well.

Browser QA passed the complete fixture workflow, including admin URL saving,
profile prefill, agreement preview, tracked payment-page navigation, browser
Back, 30-minute holds, buyer reports/24-hour holds, global admin notice,
immutable agreements, roles/ownership/CSRF, manual confirmation, actual private
PDF download, file delivery and 25 points once. Gateway navigation was locally
intercepted and email disabled. Fixture PDFs and database records were removed;
the isolated database, QA role and temporary credential were then deleted.

Authenticated staged probes returned 200 for the beat, sales and contract admin
pages and the private RF configuration/counter. Anonymous access to settings,
counter, payment opening and reports was denied. A browser on the promoted
custom domain verified the new per-beat field separately from file delivery
and read the private review counter. Subsequent repeated automation on the
custom domain hit Vercel Security Checkpoint, including some CLI requests; those
attempts are not counted as successful public-browser verification. Protection
settings were not weakened. Runtime error/fatal log groups were empty during
verification. All temporary production verification sessions were deleted.
