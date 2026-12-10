// 1.17.12 (10 Dec 2026): the claim hold must keep every hold of the game.
// Bug: save() kept only the last 20 holds (rec.iv.slice(-20)). With more than 20 holds the oldest
// were dropped, so phones and the server could work out different call times for numbers already called.
// This is a drift guard on the source: it fails if the cap comes back.
// FALSIFIED BY: a slice / cap of the hold list in save(); removing the 1.17.12 comment is not enough, the code must still keep all holds.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = readFileSync(join(import.meta.dir, "..", "src", "claimhold.ts"), "utf8");
const saveLine = src.split("\n").find((l) => l.includes("const save =")) ?? "";

describe("claim hold keeps every hold", () => {
  test("save() does not cut the hold list", () => {
    expect(saveLine).not.toMatch(/slice\(\s*-\d+\s*\)/);
    expect(saveLine).toContain("JSON.stringify({ iv: rec.iv })");
  });
  test("the 1.17.12 reason is recorded in the code", () => {
    expect(src).toContain("keep EVERY hold of the game");
  });
});
