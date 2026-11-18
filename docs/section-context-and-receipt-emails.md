# Section context, PDF downloads and purchase emails — 2026-11-18

The public header has three direct sections: Beats, VST and Music. Its logo opens
the current section. A validated preference cookie restores that section on a
later root visit; `?sections=1` always opens the three-card selector. Artists
remain reachable from Music. Both locales share the same behavior.

Authentication returns to the original public path, query and anchor. Checkout
provider choice, catalogue filters and product download anchors survive signup
and login. Unsafe or external destinations are rejected. The generic account
has separate My Beats and My VST views; plugin access continues to use existing
free-download and license-key flows, without exposing keys by email matching.

PDF download fix commit `368685d` was published as
`dpl_9vbcxLHCM3cFG1P8nJiX6E26XNLX`. An admin table click now downloads the file
and reports status inline. Buyer and admin PDF endpoints stream private bytes
through the site instead of redirecting browsers to object storage. An actual
issued document was read successfully without modifying its order or PDF.

Paid exclusive beat purchases send a receipt from `hello@hamloprod.org` using the
existing production Resend integration. The issued PDF is an attachment; a saved
external delivery link is included directly. ZIP-only purchases link to the
protected order and explicitly require account access. Existing paid sales have
an administrator send/resend button; publication does not email old buyers in bulk.

The additive `20261118200000_order_receipt_emails` migration stores private,
immutable mail payloads and delivery state. Automatic processing uses one
idempotency key per order; explicit resends use a new administrator request ID.
Concurrent processing is claimed atomically. Provider failures preserve the paid
sale and expose a retry path. An attempt older than 23 hours requires an explicit
new resend, to avoid replaying beyond the provider's idempotency window.

Verification: 28 focused unit tests and the isolated outbox integration scenario
passed. Browser checks cover real signup/login/logout, exact VST return anchors,
section restoration and selection, search filters, separate account views,
320px/390px layouts, admin PDF download with byte comparison, and email error
reporting. Ownership, unpaid access, CSRF and recipient-injection guards passed.
No browser JavaScript errors in the successful scenarios. TypeScript and ESLint
passed; three pre-existing hook-dependency warnings remain in reaction/feedback
components. No real payment or email was sent by verification. Email provider
responses were simulated; real inbox delivery was not tested. Public Resend DKIM
and sending-domain DNS records exist for hamloprod.org.
