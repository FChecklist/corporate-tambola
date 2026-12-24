// Project CORP_TAMBOLA, Housie 1.17.23, change CHG-CORP-20261223-WO25 (D-22, REG-S1205): the phone side.
// FALSIFIED BY: a ticket with a right and a wrong claim for one house losing in either order; the phone dropping the second claim it receives.
import { describe, expect, test } from "bun:test";
import { claimCounts, claimsByHouse, type PublicClaim } from "../src/game";
import { PhoneRuntime } from "../src/phone-runtime";

const c = (idx: number, atMs: number): PublicClaim => ({ pid: "1x", pattern: "top", round: 1, idx, atMs });

describe("two claims of one ticket for one house", () => {
  for (const [name, list] of [["false then honest", [c(3, 1), c(40, 2)]], ["honest then false", [c(40, 1), c(3, 2)]]] as const)
    test(`${name}: the phone keeps both and the right call counts`, () => {
      const phone: any = { claimIds: new Set<string>(), claimList: [], claimVer: 0, claimUpto: 0 };
      for (const x of list) (PhoneRuntime.prototype as any).noteClaims.call(phone, [x], true);
      expect(phone.claimList.map((x: PublicClaim) => x.idx)).toEqual(list.map((x) => x.idx));
      expect(phone.claimIds.has("1:top:1x")).toBe(true);
      const h = claimsByHouse(phone.claimList, 1);
      expect(claimCounts(h, "top", "1x", 40, null)).toBe(true);
      expect(claimCounts(h, "top", "1x", 41, null)).toBe(false);
    });
});
