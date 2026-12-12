# Requirement traceability matrix: corporate-tambola (Housie) (12 Dec 2026)

| Requirement (plain) | Evidence (link, not copy) | Status |
|---|---|---|
| Terms clause 2.3 is the live Housie wording (source of truth) | live /terms; ops-register BLOCKERS (Housie discrepancy) | LIVE text; constant differs (owner item) |
| Permission on every write | ops-register projects/P05/GROUP_C_REVIEWS.md (route review) | PARTIAL: claims, bogey, vote, over, guest branch pid-only (D1) |
| Validation on every write | same review | YES for body routes |
| Rate limits on open writes | same review; global budget only for claims, bogey, vote, over (D2) | PARTIAL |
| Device-bound confirm and rights | winners.ts 80-82; rights.ts 65-68 | LIVE |
| CI tests pass | CI "tests" job on head | LIVE (typecheck and each-file success on 5538329 and 0b00424 per P05 evidence) |

Open: D1 and D2 (handoff in ops-register projects/P05/D1_HANDOFF.md, sessions p05-housie-d1).
