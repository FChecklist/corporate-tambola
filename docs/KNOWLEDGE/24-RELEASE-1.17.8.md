# Release 1.17.8 (6 Dec 2026)

A game opened from the master console showed "Signed in as" an old contact e-mail kept on the browser (a test address) and prefilled it into the new game's contact box. Owner of the games was always correct; only the label and prefill were wrong.

## What changed

- `keep.js`: `ctz-email` and `ctz-phone` are tab-only in a console tab (never read from or written to the device); `signin.js` hand-off clears `ctz-email`, `ctz-phone`, `ctz-login-email` from the tab.
- `zc.js` bootstrap: in a console tab the header uses `wh.email` only (no `ctz-login-email`/`ctz-email` fallback) and the contact e-mail prefills only from the verified whoami e-mail; `pack/zc-flow.js` step 5 does the same.
- `worker.ts` `orgEmail(env, org, sealedOnly)`: `/api/whoami` returns only `orgmail/<org>`, never a game's contact e-mail (mails keep the old fallback).
- Unchanged: prices, payment flow, PAY_VIA_CONSOLE, brand.
- Tests: `apps/web/test/console-handoff.test.ts` (stale device e-mail), `apps/edge/test/whoami-email-1-17-8.test.ts` (new); release pins moved by one entry.

## Not changed

Prices, payment flow, PAY_VIA_CONSOLE, brand.
