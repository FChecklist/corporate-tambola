# File path register: corporate-tambola (Housie) (12 Dec 2026)

- apps/edge/src/ : the Worker (38 TypeScript files, worker.ts is the router).
- apps/web/public/ : the served site (40 HTML pages, card scripts z.js, zc.js, zgame.js, common.js, sw and consent scripts).
- apps/cron/ : scheduled worker.
- apps/server/ : server entry (not reviewed in this register).
- packages/ : shared packages (beacon phone runtime source, billing, game packs).
- pages/ : Pages Functions and build.
- tests/ : test suite; tests/apex-redirect.mjs and others.
- docs/ : product docs (this register is docs/technical and docs/quality).
- Deploy: Pages/Worker per deploy/ folder; record the deploy id in releases.csv.
- Local data folders (data*, tambola-local.sqlite*) are NOT product files; do not commit them.
