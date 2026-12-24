// Project CORP_TAMBOLA, Housie 1.17.23, change CHG-CORP-20261223-WO25 (D-22): the shipped, hand-patched zgame.js the phones run.
// FALSIFIED BY: the bundle losing a right claim beside a wrong one, or leaving out the 2nd Super Bumper for a tie on the 90th number.
import { expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import vm from "vm";

const ctx: any = vm.createContext({ console, crypto, performance, setTimeout, clearTimeout, TextEncoder, TextDecoder });
ctx.window = ctx.self = ctx.globalThis = ctx;
vm.runInContext(readFileSync(join(import.meta.dir, "../../web/public/zgame.js"), "utf8"), ctx);
const Z = ctx.ZG;
const pids = Array.from({ length: 40 }, (_, i) => `${i + 1}x00000000${(i + 1).toString(16).padStart(4, "0")}`);
const cfg = { ...Z.defaultCfg(), tickets: 2, ties: "share", rewards: [1, 2].map((ordinal) => ({ pattern: "full", scope: "two_ticket", ordinal, text: "" })) };
const nums = (p: string) => new Set<number>(Z.ticketsFor("EMG-1", p, 2).flat(2).filter(Boolean));
const a = nums(pids[0]!);
const other = pids.slice(1).find((p) => [...nums(p)].some((n) => a.has(n)))!;
const last = [...nums(other)].find((n) => a.has(n))!;
const log = [...Array.from({ length: 90 }, (_, i) => i + 1).filter((n) => n !== last), last];
const two = [pids[0]!, other];
const claim = (pid: string, idx: number, atMs: number) => ({ pid, pattern: "full2", round: 1, idx, atMs });
const run = (claims: unknown[]) => Z.settleAll("EMG-1", two, log, cfg, 1, undefined, { over: true }, { claims }).map((x: any) => [x.ordinal, x.idx, x.pids.length]);

test("both finish on the 90th number: 1st and 2nd are given, whichever order a wrong claim came in", () => {
  const right = two.map((p) => claim(p, 89, 5)), wrong = claim(two[0]!, 3, 1);
  for (const list of [[wrong, ...right], [...right, { ...wrong, atMs: 9 }]]) expect(run(list)).toEqual([[1, 89, 1], [2, 89, 1]]);
});
