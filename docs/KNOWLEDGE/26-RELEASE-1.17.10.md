# Release 1.17.10 (6 Dec 2026)

Docs-only entry added 7 Dec 2026 (the release itself was built and deployed on 6 Dec 2026; this page did not exist then).

## What changed
Owner order of 6 Dec 2026: in the NEW 5-step flow keep "Prizes for your team" exactly as is (Auto: plan the prizes from budget; Manual: you set each prize yourself; 1 / 2 ticket pills) and hide ONLY the "3 tickets for each participant" pill. The pill carries `hidden` and `display:none` in `zc-flow-prizes.js` with the comment "Hidden by owner order. Do not unhide until the owner approves." It stays in the page and in the logic, so a game saved with 3 tickets loads as 3 and keeps 3. Not changed: Auto / Manual, prices, payment, the old flow, the engine, the worker. Detail: CHANGELOG.md, section 1.17.10.

## Live record
- Commit `69d457b986bc` (PR #58). Deploy `68a39cdd`, rollback `6554c7ee` (1.17.9). Live about 23:35 IST on 6 Dec 2026. Superseded live by 1.17.11.
- Source of the ids: ops-register releases.csv and audit-reports/2026-12-07/version-reconcile-2.md.
