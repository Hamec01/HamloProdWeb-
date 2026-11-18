# Mobile beat checkout repair — 2026-11-18

The buyer's report was reproduced at 390px. The full contract snapshot was
inserted directly into checkout, so its global `body`, `main`, heading and
paragraph print styles escaped into the site. Body text changed from light,
16px IBM Plex Mono to almost black 12.67px Arial. Links inherited that dark
color, making the payment continuation almost invisible on the dark background.
There were also no payment actions after the long agreement.

The review now uses a sandboxed, same-origin iframe without scripts. Its CSP
blocks network content and forms, while allowing embedded signature images.
Screen-only styles make the agreement 16px, responsive and readable; Russian
and English controls move within the original document. The saved contract
snapshot and PDF template are unchanged. A CSS module supplies the primary
button's dark foreground, since the site's unlayered anchor reset overrides
Tailwind text-color utilities.

Checkout has three explicit steps: buyer details, agreement, payment. On mobile,
a high-contrast, 52px primary action stays at the bottom with safe-area spacing.
Fields use 16px text, proper labels and autofill hints. Returning to edit restores
the existing draft's buyer details and still requires fresh consent checkboxes.

The final step distinguishes card payment from payment arranged with the
producer. Card payment starts only on an explicit Pay action. Errors remain
visible with retry and messaging links. Contact checkout explains how to obtain
payment details and provides the existing 7-day reservation. This reservation
also appears before starting a card payment. Reserving keeps the order unpaid
and blocks another buyer; it does not mark the beat SOLD.

Verification:
- Ten focused unit tests passed; TypeScript, changed-file ESLint and diff checks
  passed without errors.
- An isolated real browser/API/database flow covered consent validation, contract
  generation, editing without losing fields, preserved snapshot bytes, readable
  Russian/English review, no style bleed or horizontal overflow at 320, 360, 390
  and 430px, visible primary controls with verified foreground/background colors,
  contact instructions and persistent reservation with competing-buyer rejection.
- Card checkout did not start automatically. A simulated API failure showed an
  actionable retry. The next real application API call reused a saved fixture
  checkout URL; its external navigation was intercepted locally. No Stripe API
  request or actual charge was made.
- Orders remained draft/pending as appropriate. No PDF file, loyalty award,
  production customer/order, or outgoing email was fabricated for verification.
- No browser JavaScript errors occurred in the completed flow. Production runtime
  error inspection also found no checkout API errors; the reported defect was
  presentational.

No schema migration is required. Source checkout:
`/home/deploy/projects/hamloprod-web-worktrees/license-maker`.
