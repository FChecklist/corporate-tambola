// Project CORP_TAMBOLA (status needs_confirmation), Housie 1.17.18 (PR 78), change CHG-CORP-20261214-72. Date 18 Dec 2026.
// Purpose: the game log is evidence for organizers. A read that FAILS must not produce a log that looks complete (zeros or empty lists).
// Before this fix, every failed read was caught and replaced by 0 or [], so the log read as complete.
import { expect, test } from "bun:test";
import { buildGameLog } from "../src/gamelog";

const EID = "EGAME0001";
/** A database that answers every read with nothing, except the SQL that matches `failOn`, which throws. */
function dbFailing(failOn?: RegExp) {
  const prepare = (sql: string) => ({
    bind: (..._args: unknown[]) => ({
      first: async () => { if (failOn && failOn.test(sql)) throw new Error("database unavailable"); return /COUNT\(\*\)/.test(sql) ? { c: 0 } : null; },
      all: async () => { if (failOn && failOn.test(sql)) throw new Error("database unavailable"); return { results: [] }; },
    }),
    first: async () => null,
    all: async () => ({ results: [] }),
  });
  return { prepare } as any;
}
const kvNone = { get: async () => null, put: async () => {} } as any;
const engagement = { id: EID, start_round: 35000000, call_seconds: 15, pack: 1, tickets: 1, config: "{}", end_ms: null, rehearsal_of: null, run_no: null };
const cfg: any = { name: "Test game", ties: "next", startMode: "auto", callMode: "auto", rounds: 1, breaks: [], cap: 10 };

test("a log whose waiting-list read fails says it is incomplete, and names what is missing", async () => {
  const log: any = await buildGameLog({ DB: dbFailing(/FROM waiting/) } as any, kvNone, engagement, cfg, Date.now());
  expect(log.incomplete).toBe(true); // the log is marked incomplete (before the fix it had no such flag and read as complete)
  expect(log.missing).toContain("waiting list");
});

test("a log whose claims read fails says it is incomplete", async () => {
  const log: any = await buildGameLog({ DB: dbFailing(/FROM claim /) } as any, kvNone, engagement, cfg, Date.now());
  expect(log.incomplete).toBe(true);
  expect(log.missing).toContain("claims");
});

test("a log with every read working is not marked incomplete", async () => {
  const log: any = await buildGameLog({ DB: dbFailing() } as any, kvNone, engagement, cfg, Date.now());
  expect(log.incomplete).toBeUndefined();
  expect(log.missing).toBeUndefined();
});
