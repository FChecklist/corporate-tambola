// 1.17.2 (F8): in a live 2-ticket game the 2nd Super Bumper House (two-ticket Full House, ordinal 2) was never awarded although the numbers ran to 90. This pins the agreed rule that explains it
// (docs/dev/06-BUSINESS-LOGIC.md G10, game.ts "A prize is won ONLY by a claim"): ordinal 2 is the NEXT DISTINCT completion call whose ticket pair claimed in time. Everyone completes by the 90th number,
// but a completion nobody claims in time awards nothing, and a lost claim leaves the prize open to the end. The engine itself is right: with the claim, the prize is awarded.
// FALSIFIED BY: settleAll awarding an unclaimed completion; settleAll refusing a claimed 2nd ordinal; the claim deadline ignored.
import { describe, expect, test } from "bun:test";
import { settleAll, type PublicClaim } from "../src/game";
import { defaultCfg, type EngagementCfg, type RewardLine, type HouseId } from "../src/config";
import { seededRand } from "../src";

const shuffle = (seed: string): number[] => { const r = seededRand(seed); const a = Array.from({ length: 90 }, (_, i) => i + 1); for (let i = 89; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } return a; };
const mkPids = (n: number) => Array.from({ length: n }, (_, i) => `${i + 1}x00000000${(i + 1).toString(16).padStart(4, "0")}`);
const bumper = (n: number): RewardLine[] => Array.from({ length: n }, (_, i) => ({ pattern: "full", scope: "two_ticket", ordinal: i + 1, text: "" }));
// the shape of the live game: 2 tickets, 14 prizes (here: the two Super Bumper prizes and twelve single-ticket prizes), the game ends when every prize is won, ties go one after the other
const cfg: EngagementCfg = { ...defaultCfg(), tickets: 2, ties: "share", rewards: [...bumper(2), ...Array.from({ length: 12 }, (_, i) => ({ pattern: "full" as HouseId, scope: "ticket" as const, ordinal: i + 1, text: "" }))] };
const pids = mkPids(250), log = shuffle("emggrz9-shape"); // all 90 numbers called
const claim = (pid: string, idx: number, atMs = 1_000): PublicClaim => ({ pid, pattern: "full2", round: 1, idx, atMs });
const bump = (xs: ReturnType<typeof settleAll>) => xs.filter((x) => (x.pattern as string) === "full2").sort((a, b) => a.ordinal - b.ordinal);

describe("Super Bumper House 2 needs its own claim, even when the numbers have run to 90", () => {
  const all = bump(settleAll("EMG-1", pids, log, cfg, 1)); // without claims every completion counts: who COULD win
  test("with 250 players everybody has completed by the 90th number, and the 1st and the 2nd Super Bumper are different calls", () => {
    expect(all.map((x) => x.ordinal)).toEqual([1, 2]);
    expect(all[1]!.idx).toBeGreaterThan(all[0]!.idx);
  });
  test("only the winner of the 1st claimed: the 1st is awarded, the 2nd is NOT, although all 90 numbers were called", () => {
    const out = bump(settleAll("EMG-1", pids, log, cfg, 1, undefined, { over: true }, { claims: all[0]!.pids.map((p) => claim(p, all[0]!.idx)) }));
    expect(out.map((x) => x.ordinal)).toEqual([1]);
  });
  test("a claim for the wrong call does not count (the claim must name the call at which both tickets really completed)", () => {
    const out = bump(settleAll("EMG-1", pids, log, cfg, 1, undefined, { over: true }, { claims: [...all[0]!.pids.map((p) => claim(p, all[0]!.idx)), ...all[1]!.pids.map((p) => claim(p, all[1]!.idx + 1))] }));
    expect(out.map((x) => x.ordinal)).toEqual([1]);
  });
  test("a claim that reached the store after the next number was called is too late and awards nothing", () => {
    const callRounds = Array.from({ length: 90 }, (_, i) => 1_000_000 + i); // a round per call; the window closes at the start of call idx + window
    const late = settleAll("EMG-1", pids, log, cfg, 1, { countFrom: new Map(), callRounds }, { over: true }, { callRounds, claims: [...all[0]!.pids.map((p) => claim(p, all[0]!.idx, 0)), ...all[1]!.pids.map((p) => claim(p, all[1]!.idx, 9e15))] });
    expect(bump(late).map((x) => x.ordinal)).toEqual([1]);
  });
  test("when the 2nd completion is claimed in time, the 2nd Super Bumper is awarded to that call", () => {
    const out = bump(settleAll("EMG-1", pids, log, cfg, 1, undefined, { over: true }, { claims: [...all[0]!.pids.map((p) => claim(p, all[0]!.idx)), ...all[1]!.pids.map((p) => claim(p, all[1]!.idx))] }));
    expect(out.map((x) => [x.ordinal, x.idx])).toEqual([[1, all[0]!.idx], [2, all[1]!.idx]]);
  });
});
