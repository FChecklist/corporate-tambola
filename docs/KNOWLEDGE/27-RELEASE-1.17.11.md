# Release 1.17.11 (7 Dec 2026)

Docs-only entry added 7 Dec 2026 (the release itself was built and deployed the same day).

## What changed (UAT bug-fix batch, owner order 7 Dec 2026, from the 1M UAT run)
- `/ai-prompt` and `/ai-prompt.html` now get the page security headers (CSP, nosniff and the rest); they had none (`pages/build.mjs`).
- F4: a game is "paid" only when the server says so; the info answer now carries `paid: true` for the organizer side and a Co-host (`worker.ts`, `pack/zc-flow.js` `statusOf`).
- Wording: assistant replies and the size list say US$ instead of USD (`ai-go.ts`, `ai-link.ts`); code identifiers, API currency codes and Razorpay fields are untouched.
- `visitor-currency.ts`: a country code that is not two letters (for example A1) is unknown and gives INR, the same as the console.
- `landing.css` link size (WCAG 2.2 AA 2.5.8); `owner-visits.html` box width on a 360 px phone.
- Quick setup Occasion list shows only Office party, Employee and family party, and Others (the other four hidden, not removed; "Hidden by owner order. Do not unhide until the owner approves.").
- Not done on purpose: `partner.html` names Razorpay without the payee; the owner's wording decision is still open. No price, payment-flow or game-rule change. Detail: CHANGELOG.md, section 1.17.11.

## Live record
- Commit `efa4eb1535ad` (PR #59, merge `17e8b1d`). Deploy `5958a622-82c5-49e3-94c8-15f023b2b08d`, rollback `68a39cdd-293b-4280-b862-e257bd79911e` (1.17.10). Live about 18:30 IST on 7 Dec 2026; live `/version.json` 1.17.11, drift check MATCH.
- Two independent PASS audits on that head and a replica re-test PASS. Source: ops-register audit-reports/2026-12-07/bugfix-batch-deploy.md.
- Housie 1.17.1 was never released (numbering jumps 1.17.0 to 1.17.2).
