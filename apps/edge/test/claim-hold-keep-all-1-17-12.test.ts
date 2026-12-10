// 1.17.12 (10 Dec 2026): the claim hold must keep every hold of the game, on the server AND on the phone.
// Bug: server save() kept the last 20 holds (rec.iv.slice(-20)); phone cleanHolds() kept the first 40 (x.slice(0, 40)).
// With more holds, phones and the server computed different call times for already-called numbers.
// Test 1 is a drift guard on the source. Test 2 is behavioural: cleanHolds keeps all valid holds of a 100-hold list.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanHolds } from "../../../packages/beacon/src/control";

const ROOT = join(import.meta.dir, "..", "..", "..");
const claimhold = readFileSync(join(ROOT, "apps/edge/src/claimhold.ts"), "utf8");
const control = readFileSync(join(ROOT, "packages/beacon/src/control.ts"), "utf8");

describe("claim hold keeps every hold", () => {
  test("server save() does not cut the hold list", () => {
    const saveLine = claimhold.split("\n").find((l) => l.includes("const save =")) ?? "";
    expect(saveLine).not.toMatch(/slice\(\s*-?\d+\s*\)/);
    expect(saveLine).toContain("JSON.stringify({ iv: rec.iv })");
  });
  test("phone cleanHolds() does not cut the list to a fixed count", () => {
    expect(control).not.toMatch(/x\.slice\(\s*0\s*,\s*\d+\s*\)/);
  });
  test("behaviour: cleanHolds keeps all 100 valid holds, in order", () => {
    const holds = Array.from({ length: 100 }, (_, i) => ({ start: i * 30 + 5, end: i * 30 + 12 }));
    const out = cleanHolds(holds);
    expect(out.length).toBe(100);
    expect(out[99]).toEqual(holds[99]);
  });
  test("behaviour: cleanHolds still drops invalid holds", () => {
    expect(cleanHolds([{ start: 5, end: 5 }, { start: 1, end: 100 }, { start: 2, end: 6 }])).toEqual([{ start: 2, end: 6 }]);
    expect(cleanHolds("nope")).toEqual([]);
  });
});

// 1.17.12 audit fix: the phone bundle (apps/web/public/zgame.js) is what phones actually run.
// The source fix is worthless if the committed bundle still has the old 40-hold cut.
// This guard fails if anyone ships the bundle without rebuilding it.
describe("claim hold: the shipped phone bundle matches the source fix", () => {
  test("zgame.js does not cut the hold list to 40", () => {
    const bundle = readFileSync(join(ROOT, "apps/web/public/zgame.js"), "utf8");
    expect(bundle).not.toMatch(/slice\(0,\s*40\)/);
  });
});

// 1.17.12 audit decision (owner, 10 Dec 2026): cap at 500 holds per game, same number on server and phone.
describe("claim hold: 500-hold cap, same on server and phone", () => {
  test("phone cleanHolds keeps at most 500 holds, the first 500 in order", () => {
    const holds = Array.from({ length: 600 }, (_, i) => ({ start: i * 30 + 5, end: i * 30 + 12 }));
    const out = cleanHolds(holds);
    expect(out.length).toBe(500);
    expect(out[499]).toEqual(holds[499]);
  });
  test("server refuses to open a 501st hold (drift guard on the source)", () => {
    expect(claimhold).toMatch(/rec\.iv\.length >= MAX_HOLDS_PER_GAME/);
    expect(control).toMatch(/export const MAX_HOLDS_PER_GAME = 500/);
  });
});
