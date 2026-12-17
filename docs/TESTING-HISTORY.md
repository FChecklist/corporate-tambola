# Testing history: corporate-tambola (Housie)

Last updated 17 Dec 2026.

Product: P05 Games (Housie). Repository `FChecklist/corporate-tambola`, default branch `master`. Live game site named in the registry: `housie.corporatetambola.com`. Cloudflare Pages project `corporate-tambola`.

This file is a record only. It does not change any code, test or release. It was written from the sources listed in section 1 and no test suite was run to produce it.

## 1. Scope and sources

- **Window:** 18 Oct 2026 to 17 Dec 2026. GitHub run dates are UTC dates, as in the master collation.
- **Master note (source of truth for this window):** https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md (registry pull request FChecklist/ops-register#286, not merged). Sections used here: 6 (P05 Games), 15 (known failures), 16 (audit verdicts), 19 (owner steps), 20 (gaps).
- **Registry rows:** `tests.csv` in the ops register, cited as "registry row N" (CSV line N). Rows cited here were read from that file. Where a row points to a file that was not opened for this record (for example a live test CSV or an audit report in `C:\ct\marketing-ledger\`), that is said in the row.
- **CI source:** per-repository run data collated 17 Dec 2026 from `gh run list` (window filter applied by UTC date).
- **Audit source:** saved audit report files named by head SHA (master note section 16).
- **Repository's own test commands:** `package.json` scripts, listed in section 7. Not run for this record.

## 2. Dated table of test and check runs

Layers: unit, integration, e2e, browser/UI, API, security, performance, independent audit, live smoke check. Where the registry does not record a layer, the row says so.

| Date | Layer | What | Count or result | Commit | Source |
|---|---|---|---|---|---|
| 2026-11-27 | integration (CI each-file) | Housie each-file suite, round 4 | files=288, pass=4463, fail=3. Result: FAIL (round 4) | 245337d | registry row 7 (`C:\ct\marketing-ledger\boss\AUDIT-tambola-43-round4-2026-11-27.md`) |
| 2026-11-27 | integration (CI each-file) | Housie each-file suite, round 5 | PASS. Counts unverified | 69050c9 | registry row 8 (`C:\ct\marketing-ledger\boss\AUDIT-tambola-43-round5-2026-11-27.md`) |
| 2026-11-28 | unit | `packages/beacon/test/claim-window-option.test.ts` (PR 44, housie-gaps-1) | 8 pass, 0 fail. Mutation: window forced to 1 in game.ts and prize-engine.ts, 7 pass 1 fail each, then reverted | ac8f624 | registry row 13 (`plans/games-gap/CHANGE-DOCUMENT.md`) |
| 2026-11-28 | unit | `apps/edge/test/claim-window-option.test.ts` | 2 pass, 0 fail. Mutation: claims route forced to idx+1, 1 pass 1 fail, reverted | ac8f624 | registry row 14 |
| 2026-11-28 | unit | `apps/web/test/claim-window-wording.test.ts` | 3 pass, 0 fail | ac8f624 | registry row 15 |
| 2026-11-28 | regression (per file, builder) | real-housie 9/0, claim-window 10/0, phone-runtime 52/0, claim-ui-pages 23/0, gameday-pages 6/0, gameday 5/0, gamelog 12/0, wp01-wording 5/0, report-email 5/0, release-1-11-2 14/0. First claim-ui run caught a wording default, fixed | all pass | ac8f624 | registry row 16 |
| 2026-11-28 | unit and regression (auditor, partner laptop) | 3 new files 8+2+3 pass; worker.test 111/0; pages.test 143/0; real-housie 9; claim-window 10; phone-runtime 52; claim-ui-pages 23; report-email 5; wp01-wording 5; release-1-11-2 14 (after raising timeout); manual-play 10; modes-guide 1 | all pass | ac8f624 | registry row 19 (`boss/AUDIT-housie-pr44-2026-11-28.md`) |
| 2026-11-28 | mutation checks (auditor) | 6 mutations: 5 caught, 1 not caught (phone-runtime claim() late rule, finding F1) | pass with finding | ac8f624 | registry row 20 (`boss/AUDIT-housie-pr44-2026-11-28.md`) |
| 2026-12-11 | CI (GitHub Actions run 48852636948) | each-file and typecheck jobs | each-file PASS, typecheck PASS. Partner test counts not run for this head | 55383294081bed1777026267d0887e1b60583cbe | registry row 43; https://github.com/FChecklist/corporate-tambola/actions/runs/48852636948 |
| 2026-12-05 | live smoke and play test | G1 auto start, auto calls. 10 phones, 3 false claimers | PASS. Ended at 73. 5xx 0 of 11,483 calls. 6 false claims, 0 winner rows. A note in the row says 3 honest claims were lost to a false claim on the same ticket slot | 3a9d3d0 (live 1.17.3) | registry row 24 (`TEST-HOUSIE-4MODES-2026-12-04.csv` rows 56-63, `NOW.md` 06:35; those files not opened here) |
| 2026-12-05 | live smoke and play test | G4 manual start, auto calls. 10 phones, 3 false claimers | PASS. Ended at 80. 5xx 0 of 12,590 calls. 6 false claims, 0 winner rows. 131 pause episodes | 3a9d3d0 (live 1.17.3) | registry row 25 (`TEST-HOUSIE-4MODES-2026-12-04.csv` rows 158-160) |
| 2026-12-05 | live smoke and play test | G3 manual start, host calls. First entry | RUNNING. Finding F13: "Next number" button stuck on "On its way..." until reload | 3a9d3d0 | registry row 26 (`NOW.md` 07:52 onward) |
| 2026-12-05 | live smoke and play test | G3 manual start, host calls. Final entry (supersedes row 26) | PASS. 10 of 10 joined and ended, 0 failed, 0 errors, 57,412 calls. All 5 prizes after 73 numbers. 6 false claims, 0 winner rows. 10 of 10 phones showed the claim pause (129 episodes). Footer showed 74/90 while status said 73 (small). Host presser stalled about 09:20 to 10:15 UTC when an organizer session expired; resumed | 3a9d3d0 | registry row 32 (`NOW.md` 10:55) |
| 2026-12-17 | integration (CI each-file, PR 69) | full apps/edge suite, each-file | PASS. Count unverified | 95af067a07b44994e45e9e34548816de5c7ad02a | registry row 104; https://github.com/FChecklist/corporate-tambola/actions/runs/49963225498/job/154003303447 |
| 2026-12-17 | typecheck (production gate, PR 69) | `tsc --noEmit` | PASS. 0 production errors. 432 errors in test and tools code (known debt, recorded) | 95af067a07b44994e45e9e34548816de5c7ad02a | registry row 105; https://github.com/FChecklist/corporate-tambola/actions/runs/49963225498/job/154003303032 |
| 2026-12-17 | unit (local bun, 4 files) | keys, claims-late-repeat, claim-window, write-counter-keys (21 pass); votes-stall-10x5x7 (1 pass) | PASS. Local run only, no report file | 95af067a07b44994e45e9e34548816de5c7ad02a | registry row 106 |
| unverified | independent audit | audit A4 on head 0a209fc (file names carry the SHA; text names tambola) | PASS (no Critical, no Major) | 0a209fc | `C:\ct\audit-reports-p05\auditA4-0a209fc.md` (master note section 16). Date unverified |
| 2026-12-17 | independent audit | audit B4 on head 0a209fc (text names tambola, release 1.17.16) | PASS (conditional). Two B3 Majors closed | 0a209fc | `C:\ct\audit-reports-p05\auditB4-0a209fc.md` (master note section 16; date 17 Dec per that table) |
| unverified | independent audit | audit A3 and B3 on head 52eec17 (text names tambola) | A3 PASS; B3 FAIL. Dates unverified | 52eec17 | `C:\ct\audit-reports-p05\auditA3-52eec17.md`, `auditB3-52eec17.md` |

Notes on this table:

- Registry rows 2 and 3 are a paper-model walk of 100,000,000 synthetic cases for the Housie and Bingo sites (0 PASS cases, weights are assumptions). They are not test runs, are not counted as passes, and are not in the table above.
- The audit files for head 52eec17 and 0a209fc are mapped to this repository by the text inside them (they mention tambola). The master note does not map audit files to repositories, so this mapping is inferred and is marked as such.
- Row 26 is superseded by row 32. Whether finding F13 was fixed is `unverified`.

## 3. CI runs per workflow in window

Source: repository run data collated 17 Dec 2026. Counts are GitHub Actions runs, not test cases.

| Workflow | In window | Success | Failure | Cancelled or skipped | Oldest to newest (UTC) |
|---|---|---|---|---|---|
| tests | 267 | 121 | 145 | 1 | 2026-11-16 to 2026-12-17 |
| suite | 6 | 6 | 0 | 0 | 2026-11-02 to 2026-11-02 |
| **Total** | **273** | **127** | **145** | **1** | |

The master note section 6 gives the same totals (273 runs, 127 success, 145 failure, 1 cancelled).

## 4. Latest run per workflow

| Workflow | Date (UTC) | Commit | Branch | Result | Run URL |
|---|---|---|---|---|---|
| tests | 2026-12-17 13:59 | 0a209fc29863712446e570df4bc0f2285ba3c5ef | fix/housie-write-caps-d2 | success | https://github.com/FChecklist/corporate-tambola/actions/runs/50070070409 |
| suite | 2026-11-02 18:30 | ba18ca6a8f52bfc6767f18164e5d6f4fbd7eaac5 | ci/tambola-5d01d34 | success | https://github.com/FChecklist/corporate-tambola/actions/runs/41501303985 |

Repository default branch `master` is at commit c91e05695 (commit title "Housie 1.17.16: per-network allowances for claims, vote and over; claim bound; wlim purge (#69)", 17 Dec 2026 22:11 IST). That commit is later than the latest run in the collation, so its CI result is `unverified` here. PR 69 (registry rows 104 to 106) is the work that this commit title names.

## 5. Known failures and flaky results

**Owner-named failures (master note section 15):** none name this repository.

**Recurring red runs in window (not named by the owner):**

- `tests`: 145 of 267 runs failed in window. The latest run is a success. Test-case counts for the red runs are `unverified`.

**Flaky or finding results recorded in the registry:**

- Row 7: round 4 of the each-file run failed with 3 files red. Row 8: round 5 passed. Which files were fixed between rounds is `unverified`.
- Row 20: one mutation (phone-runtime claim() late rule) was not caught by the test suite (finding F1). Status of F1 is `unverified`.
- Row 26: finding F13 (Next number button sticks until reload) was recorded as RUNNING; row 32 is a PASS on the same version. Fix status is `unverified`.
- Row 24: 3 honest claims were lost to a false claim on the same ticket slot (recorded as a limit).
- Row 105: 432 typecheck errors in test and tools code are known debt. The production gate has 0 errors.

## 6. Gaps and open owner steps

**Never tested or not recorded in the registry:**

- No real-device phone test for Housie is recorded (master note section 6). The live play tests in section 2 used simulated phones.
- Journey coverage for the "P05 Games step" evidence rows (registry rows 86 to 89) is recorded as "not separately evidenced" (row 87 and 88 say so).
- Security: no SAST, DAST or penetration test is recorded for this repository (master note section 20). CodeQL ran only on another repository in window.
- Performance: the only load figure is the 57,412 calls in row 32. No budget or p95 measurement is recorded (master note section 20).

**Owner items still open that concern this repository (master note sections 6 and 19):**

- D6: the Housie vote cap decision. Recorded as open in master note section 6. Owner decision list: `portfolio/OWNER-CHASE-LIST-2026-12-17.md` in the ops register.
- Confirmation that finding F13 is fixed on the live site (row 26 and row 32): `unverified`.
- M1 (real-money tests: Rs 2,399 pack and US$34, cancel-to-credit, credit reuse) is open in master note section 19. The note does not map M1 to a repository, so whether it covers this repository is `unverified`.

## 7. How to run each suite

These are the scripts in `package.json`. They are listed here only. They were not run for this record. Install dependencies with Bun first (the repository has `bun.lock`; the install step is not written in `package.json`).

| Purpose | Command (from repository root) |
|---|---|
| Unit and integration tests | `bun test packages apps tools/control-worker` (script `test`) |
| Type check | `tsc --noEmit -p tsconfig.json` (script `typecheck`) |
| Payments test script | `bun run tools/sim/payments.ts` (script `payments-test`) |
| Simulation | `bun run tools/sim/run.ts` (script `sim`); `bun run tools/sim/pause.ts` (script `sim:pause`); `bun run tools/sim/ai-persona.ts` (script `ai-persona`) |
| Local dev server (not a test) | `bun run apps/server/src/index.ts` (script `dev`) |

The CI workflow in `.github/workflows` runs an each-file job and a typecheck job, as recorded in the registry rows. The exact workflow file names were not read for this record.

## 8. Master note

Full collation for all products, including this repository: https://github.com/FChecklist/ops-register/blob/docs/testing-60-days-2026-12-17/portfolio/TESTING-COMMON-2026-12-17.md
