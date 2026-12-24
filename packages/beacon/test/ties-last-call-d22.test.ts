// Project CORP_TAMBOLA, Housie 1.17.23, change CHG-CORP-20261223-WO25 (D-22, REG-S0322, REG-S1713).
// Under "share", people who finish on the 90th number all shared the 1st Super Bumper, and the 2nd could never be given: there is no later number.
// FALSIFIED BY: the 2nd Super Bumper left out when two or more claim on the 90th number; sharing changed on any earlier number or for any other house.
import { describe, expect, test } from "bun:test";
import { winnersOfHouse } from "../src/game";
import { defaultCfg } from "../src/config";

const rand = () => "ab".repeat(32);
const share = (groups: [number, string[]][], positions = 2) => winnersOfHouse("EMG-1", "full2", groups, "share", rand, positions);

describe("ties (D-22)", () => {
  test("new games use next", () => { expect(defaultCfg().ties).toBe("next"); });
  test("two on the 90th number under share take the 1st and the 2nd Super Bumper, in the same order as next", () => {
    const out = share([[89, ["a", "b"]]]);
    expect(out).toEqual(winnersOfHouse("EMG-1", "full2", [[89, ["b", "a"]]], "next", rand));
    expect(out.map((x) => x.pids.length)).toEqual([1, 1]);
  });
  test("three on the 90th number: one takes the 1st, the other two share the 2nd", () => {
    expect(share([[89, ["a", "b", "c"]]]).map((x) => x.pids.length)).toEqual([1, 2]);
  });
  test("one person on the 90th number, a tie on an earlier number, or no asking house: unchanged", () => {
    expect(share([[89, ["a"]]])).toEqual([{ idx: 89, pids: ["a"] }]);
    expect(share([[70, ["a", "b"]]])).toEqual([{ idx: 70, pids: ["a", "b"] }]);
    expect(share([[89, ["a", "b"]]], 0)).toEqual([{ idx: 89, pids: ["a", "b"] }]);
    expect(share([[70, ["a"]], [89, ["b", "c"]]])).toEqual([{ idx: 70, pids: ["a"] }, { idx: 89, pids: ["b", "c"] }]);
  });
});
