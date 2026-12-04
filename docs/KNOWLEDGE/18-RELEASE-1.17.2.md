# Release 1.17.2 (4 Dec 2026): fixes from the owner's live four-mode test

- Brand colours (F4): the new organizer screen draws its colour swatches from the server's one list (`BRAND_COLORS`, sent as `choices.brand_colors` by the public `/api/z/ai-manifest`), so every swatch is accepted. Guard: `apps/web/test/brand-colours-1-17-2.test.ts`.
- Dashboard after Publish (F3): after Publish and on reload the new screens read published and paid from the server again until it answers, then open the Game dashboard. Guard: `apps/web/test/dashboard-server-state-1-17-2.test.ts`. The plain path already worked; the lost or refused answer is the case covered, and it is not proved from live data.
- Adding 100 IDs (F1): the ID index is written in batches, not one database call per ID (`apps/edge/src/people.ts`). Guard: `apps/edge/test/people-batch-1-17-2.test.ts`.
- The claim signal (F7): `GET /api/z/{id}/cv` never answers 500: the last known number (30 s at most) or a clean 503 busy. No limit was raised. Guard: `apps/edge/test/cv-never-500-1-17-2.test.ts`.
- Second Super Bumper (F8): not a bug. A prize is won only by a claim at the true completion call, before the next number; ordinal 2 is the next distinct completion call claimed in time. Guard: `packages/beacon/test/super-bumper-claim-rule-1-17-2.test.ts`.
- Not changed: payment flags and payment code (branch `housie-1.17.1-pay-on`), spend and traffic limits, the shared pack file `pack/zc-flow.js` (the Housie file `zc-flow-tambola.js` carries the F3 and F4 changes).
- Check after deploy: `/version.json` says 1.17.2; Step 4 of a new game shows eight colours and each saves; a published game reopens on its dashboard; adding 100 IDs finishes in a few seconds.
- Rollback: deploy 1.17.0 again.
