# Mobile navigation — 2026-11-18

Phone layouts below 768px now use a compact header and two floating controls:
Menu and Profile (Sign in for guests). The controls open a native modal bottom
sheet with large links for site sections, language and account actions. Desktop
navigation retains its existing placement and keyboard menu.

The controls are portalled outside the header's backdrop-filter containing block.
ResizeObserver follows the actual height of the fixed audio player and checkout
actions, keeping navigation above them, including on narrow screens and when the
player expands. The page's bottom padding follows the same measured clearance.
The sheet locks page scrolling, scrolls its own contents on short screens and has
a sticky close button, keyboard focus containment, Escape and backdrop dismissal.
It closes after navigation and when switching to desktop layout. Opening it does
not change playback. Safe-area spacing and reduced-motion settings are respected.

Account summary fetching and its existing 45-second polling are shared by desktop
and phone controls. Account switching resets the summary; opening the account
refreshes it. VST's mobile panel does not display the Beats reward banner. Existing
section context, exact login return URL, language, account links and logout remain
shared.

No schema migration is required.

Verification:
- The four existing section/auth-destination tests passed.
- Browser checks against an isolated PostgreSQL database covered guest and signed
  in navigation, exact product-anchor return after login, unread messages, account
  links, logout, section context and language switching.
- Layout and hit-target checks passed at 320, 360, 390 and 430px. Controls cleared
  both the real player and checkout actions, and followed player border-box height
  changes. A local audio fixture kept playing while the sheet opened and closed.
- At 320×568 the profile sheet scrolled and its close control stayed visible.
  Tab focus remained inside the sheet; Escape/backdrop dismissal restored focus.
- Desktop navigation, keyboard account controls, one shared summary request and
  resizing between desktop and phone passed. No browser JavaScript errors were
  reported. No purchase, charge or outgoing email was submitted.
- TypeScript, changed-file ESLint and whitespace checks passed. The isolated QA
  database was dropped, and the local server on port 3484 was stopped.
