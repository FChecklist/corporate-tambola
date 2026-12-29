// Project CORP_TAMBOLA (Housie 1.17.39). Change CHG-CORP_TAMBOLA-20261229-S4SWEEP: when the database cannot be read,
// the claim hold fails the call. It never reads as "no holds", and nothing stored is written over.
import { describe, expect, test } from "bun:test";
import { claimHolds, storedHolds } from "../src/claimhold";

function brokenDb() {
  const writes: string[] = [];
  const DB = { prepare: (sql: string) => ({ bind: () => ({ first: async () => { throw new Error("read failed"); }, all: async () => { throw new Error("read failed"); }, run: async () => { writes.push(sql); } }) }) };
  return { env: { DB, CLAIM_HOLD: "1" }, writes };
}

describe("claim hold when the database cannot be read", () => {
  test("reading the holds fails instead of answering with an empty list, and nothing is written", async () => {
    const { env, writes } = brokenDb();
    await expect(storedHolds(env, "G-1")).rejects.toThrow("read failed");
    await expect(claimHolds(env, "G-1", 1_800_000_000_000)).rejects.toThrow("read failed");
    expect(writes).toEqual([]);
  });
});
