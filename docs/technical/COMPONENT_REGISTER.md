# Component register: corporate-tambola (Housie) (12 Dec 2026)

Status: LIVE (served now), BUILT (in repo, not proven live), PARTIAL, NOT APPLICABLE. Real repo paths.

| # | Component | Path | Status | Notes |
|---|---|---|---|---|
| 1 | Worker router (all API routes) | apps/edge/src/worker.ts | LIVE | write routes: claims, bogey, vote, over are pid-only (D1 open) |
| 2 | Winners | apps/edge/src/winners.ts | LIVE | confirm uses device hash (80-82); vote pid-only (D1 open) |
| 3 | Lifecycle and timers | apps/edge/src/lifecycle.ts | LIVE | over is pid-only (D1 open) |
| 4 | People and guest list | apps/edge/src/people.ts | LIVE | guest branch pid-only (D1 open) |
| 5 | Payments | apps/edge/src/pay.ts, payfields.ts, paylink.ts | LIVE (payments OFF per owner) | |
| 6 | Credit and cancel | apps/edge/src/credit.ts, cancel.ts, ledger.ts, ledgerc.ts | LIVE | |
| 7 | Money wording constant | apps/edge/src/console-words.ts (MONEYPENNY_CREDIT_LINE) | LIVE | differs from live Terms 2.3 (owner item in ops-register) |
| 8 | Clone | apps/edge/src/clone.ts | LIVE | |
| 9 | Helpdesk | apps/edge/src/helpdesk.ts | LIVE | |
| 10 | Partners | apps/edge/src/partners.ts | LIVE | |
| 11 | Organizer AI | apps/edge/src/ai-link.ts, ai-functions.ts, ai-go.ts, ai-facts.ts | LIVE | |
| 12 | Mail | apps/edge/src/mails.ts, owner-mail.ts | LIVE | |
| 13 | Rights and data requests | apps/edge/src/rights.ts, pii.ts | LIVE | device bound |
| 14 | Visits and beacon | apps/edge/src/visits.ts | LIVE | origin and sec-fetch checks; no per-IP cap |
| 15 | Trust and legal pages | apps/edge/src/trust-page.ts, legal.ts | LIVE | |
| 16 | Game pages (static) | apps/web/public/ (40 HTML pages incl. play.html, z.html, zc.html, board.html, console.html) | LIVE | |
| 17 | Card scripts | apps/web/public/z.js, zc.js, zgame.js | LIVE | zgame.js served but NOT built from source (see ops-register D1 handoff) |
| 18 | Client runtime source | packages/beacon/src/phone-runtime.ts | BUILT | differs from served zgame.js (vote device) |
| 19 | Service worker | apps/web/public/zsw.js (if present) | LIVE | |
| 20 | Pages Functions | pages/ | LIVE | |
| 21 | Scheduled worker | apps/cron/ | BUILT | not checked live |
