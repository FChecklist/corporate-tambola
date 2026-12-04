# Results

## Live play evidence (read this before judging Housie's test history)

Owner correction, 4 Dec 2026: Housie was played, tested and passed many times (the owner counts at least 1,000 tests). The live D1 database `corporate-tambola` (id `4a6a1d3f-f1c7-44ac-b0ce-4cebd749a8de`) held **2,875 game records (`game_record`) over 2,799 games (`engagement`)** on 4 Dec 2026. The first game was about 1 Oct 2026, eight finished games had 250 or more seats, and the largest had 1,000. A BOSS session wrongly called the past evidence "weak" after reading only two ops-register rows. Count in D1 before saying anything about Housie's test history:

```sql
SELECT count(*) FROM game_record;
SELECT count(*) FROM engagement;
SELECT count(*) FROM engagement WHERE closed=1 AND cap>=250;
```

## Unit tests

Every test file was run on its own, one at a time.

| Version | Files | Tests passing | Failing |
|---|---|---|---|
| Live (c6897f2) | 248 | 4,027 | 1 (`ai-enablement`, "third route ... Trust page and llms.txt": already failing before V2) |
| V2 (`tambola-v2`) | 264 | 4,207 | the same 1 |

V2 adds 16 files and 180 passing tests and no new failure. The full run also caught one slip that the audits had not: the word "erase" in an AI manual line (customer text must not say it). It was reworded and the file passes.

Audit: rounds 8 and 9 passed in a row; round 9 was on commit 9153cc2, after which only documents and that one word changed.
