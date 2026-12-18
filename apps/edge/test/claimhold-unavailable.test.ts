// Project CORP_TAMBOLA (status needs_confirmation), Housie 1.17.18 (PR 77), change CHG-CORP-20261214-72. Date 18 Dec 2026.
// Purpose: a claim-hold record that cannot be READ must not look like "no holds". Before this fix, load() caught the database error and
// returned an empty record, so a read failure (a) reported no holds, and (b) on a claim, wrote back a record that kept only the new hold,
// losing every hold already stored for the game.
import { expect, test } from "bun:test";
import { claimHolds, startClaimHold, storedHolds } from "../src/claimhold";

const EID = "EHOLD0001";
/** A database whose claim-hold record cannot be read (the kv read for chold/ throws). Writes are recorded so a test can see them. */
function brokenHoldsDb() {
  const writes: string[] = [];
  const published = JSON.stringify({ v: 1, leadRounds: 10 });
  const db = {
    writes,
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          const k = String(args[0] ?? "");
          return {
            first: async () => {
              if (/SELECT v FROM kv/.test(sql) && k.startsWith("chold/")) throw new Error("database unavailable");
              if (/SELECT v FROM kv/.test(sql) && k.includes("control") ) return { v: published };
              if (/SELECT v FROM kv/.test(sql)) return null;
              if (/COUNT\(\*\)/.test(sql)) return { c: 0 };
              return null;
            },
            run: async () => { writes.push(sql + " :: " + k); return { meta: { changes: 1 } }; },
          };
        },
        first: async () => null,
      };
    },
  };
  return db;
}
const env = (db: any) => ({ DB: db, CLAIM_HOLD: "1" });

test("storedHolds answers an unavailable record with an error, not with no holds", async () => {
  const db = brokenHoldsDb();
  let answered: unknown = "no error";
  try { answered = await storedHolds(env(db), EID); } catch (e) { answered = "error"; }
  expect(answered).toBe("error");
});

test("claimHolds (the pause file phones poll) answers an unavailable record with an error, not with no holds", async () => {
  const db = brokenHoldsDb();
  let answered: unknown = "no error";
  try { answered = await claimHolds(env(db), EID, Date.now()); } catch (e) { answered = "error"; }
  expect(answered).toBe("error");
});

test("a claim with an unavailable hold record opens no hold and writes no record (it does not overwrite the stored holds)", async () => {
  const db = brokenHoldsDb();
  let result: unknown = "no error";
  try { result = await startClaimHold(env(db), EID, Date.now()); } catch (e) { result = "error"; }
  expect(result).toBe("error");
  expect(db.writes.filter((w) => /chold/.test(w) || /INSERT INTO kv/.test(w))).toEqual([]);
});
