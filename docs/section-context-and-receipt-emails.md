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

## Publication

Application commit `6f30a19` was built with production settings and published as
`dpl_5YvRnhmEWoUbAyAnaxuh3ioyvhkH`
(`https://hamlo-prod-qbpxoagoj-inkeritm-4372s-projects.vercel.app`). The primary
migration succeeded and all four runtime table privileges were verified. Both
production alias mappings completed.

Staged and canonical HTTP checks passed for VST navigation, generic auth,
remembered-section redirects, the explicit selector in both languages, retained
VST cabinet return destinations and protected admin PDF/email APIs. Existing
catalogue, private-file and unsigned-webhook checks also passed. A real anonymous
browser on hamloprod.org verified logo context, the exact VST sign-in return
anchor, root restoration, the three-section chooser, beat navigation and the
320px layout, with no JavaScript errors. The deployment error/fatal log scan
returned no entries.

The QA server was stopped, its private PDF fixture object was deleted, and the
isolated `hamloprod_navigation_test` database was dropped. Production account,
order and point data were not fabricated for verification. Real inbox delivery
remains untested; no existing buyer was automatically emailed during publication.

Source checkout: `/home/deploy/projects/hamloprod-web-worktrees/license-maker`.
