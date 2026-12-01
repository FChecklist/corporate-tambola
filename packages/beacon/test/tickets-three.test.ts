// 1.14.0 - three tickets per participant (first slice of H-tickets; 3 is the most; there is no strip of six).
// Config rules, ticket generation (valid, different, unique across a whole game), prizes and winners with 3 tickets (checked against a plain, independent
// calculation), claims, the 100-player load, and the lock the server relies on.
import { describe, expect, test } from "bun:test";
import { bytesToHex } from "@noble/hashes/utils";
import { sha256 } from "@noble/hashes/sha256";
import { isValidTicket, ticketKey, ticketNumbers, type Ticket } from "../../shared/src/ticket";
import { checkClaims, completionIndexKey, settleAll, ticketsFor } from "../src/game";
import { PrizeEngine } from "../src/prize-engine";
import { brandMomentsFor, defaultCfg, keysInPlay, maxEdgeFor, maxMidFor, validateCfg, type EngagementCfg } from "../src/config";
import { positionOf, seatOfPid, ticketAt } from "../src/unique-ticket";
import { deriveCalls } from "../src";

const seat = (s: number) => `${s}x${s.toString(16).padStart(12, "0")}`;
const hex = (s: string) => bytesToHex(sha256(new TextEncoder().encode(s)));
const ok = (i: any, base?: EngagementCfg) => { const v = validateCfg(i, base); if (!v.ok) throw new Error(v.error); return v.cfg; };
const norm = (xs: { pattern: string; ordinal: number; idx: number; pids: string[] }[]) => xs.map((x) => `${x.pattern}#${x.ordinal}@${x.idx}:${[...x.pids].sort().join("+")}`).sort();

describe("config: 3 tickets", () => {
  test("3 is accepted and kept; a later save that does not mention it keeps 3; 1 and 2 still work; 0, 4, '3', 2.5 are refused in plain words", () => {
    const c = ok({ tickets: 3 }); expect(c.tickets).toBe(3);
    expect(ok({ name: "x" }, c).tickets).toBe(3);
    expect(ok({ tickets: 1 }, c).tickets).toBe(1); expect(ok({ tickets: 2 }, c).tickets).toBe(2);
    for (const b of [0, 4, 6, "3", 2.5, null, -1]) { const v = validateCfg({ tickets: b as any }); expect([b, v.ok]).toEqual([b, false]); if (!v.ok) expect(v.error).toBe("Each participant gets 1, 2 or 3 tickets."); }
  });
  test("prizes of one ticket and the Super Bumper exist for 2 tickets only: refused with 3, and dropped (as with 1 ticket) when a 2-ticket game moves to 3", () => {
    for (const r of [{ pattern: "full", scope: "two_ticket", ordinal: 1 }, { pattern: "top", scope: "ticket_1", ordinal: 1 }, { pattern: "top", scope: "ticket_2", ordinal: 1 }]) { const v = validateCfg({ tickets: 3, rewards: [r] }); expect(v.ok).toBe(false); }
    const two = ok({ tickets: 2, rewards: [{ pattern: "full", scope: "two_ticket", ordinal: 1 }, { pattern: "top", scope: "ticket_1", ordinal: 1 }, { pattern: "full", scope: "ticket", ordinal: 1, text: "A", textB: "B" }] });
    expect(two.rewards.length).toBe(3);
    const three = ok({ tickets: 3 }, two);
    expect(three.rewards.every((l) => l.scope === "ticket")).toBe(true); expect(three.rewards.some((l) => l.textB)).toBe(false);
    expect(keysInPlay(three.rewards)).toEqual(["full"]);
  });
  test("brand-moment allowances follow the same per-ticket rule: 3 tickets = 3 before, 9 during, 3 after (15)", () => {
    expect([maxMidFor(3), maxEdgeFor(3), brandMomentsFor(3)]).toEqual([9, 3, 15]);
    const m = (n: number) => ({ kind: "speech", title: "hello " + n, after: n * 8, seconds: 30 });
    expect(validateCfg({ tickets: 3, breaks: Array.from({ length: 9 }, (_, n) => m(n + 1)) }).ok).toBe(true);
    expect(validateCfg({ tickets: 3, breaks: Array.from({ length: 10 }, (_, n) => m(n + 1)) }).ok).toBe(false);
    expect(validateCfg({ tickets: 2, breaks: Array.from({ length: 7 }, (_, n) => m(n + 1)) }).ok).toBe(false); // 2 tickets: unchanged
    const many = ok({ tickets: 3, breaks: Array.from({ length: 6 }, (_, n) => m(n + 1)) }); // going from 3 tickets with many moments down to 1 is refused, as 2 -> 1 always was
    expect(validateCfg({ tickets: 1 }, many).ok).toBe(false);
  });
});

describe("3 tickets: valid, different, unique", () => {
  test("property over many seeds: 3 valid tickets per seat, pairwise different, the same answer every time (seat ids and older plain ids)", () => {
    for (let k = 0; k < 40; k++) {
      const eid = "PROP-" + k;
      for (let s = 1; s <= 25; s++) {
        const pid = k % 2 ? seat(s * 7 + k) : `plain${k}-${s}-0123456789abcdef`;
        const t = ticketsFor(eid, pid, 3);
        expect(t.length).toBe(3);
        for (const x of t) expect(isValidTicket(x)).toBe(true);
        expect(new Set(t.map(ticketKey)).size).toBe(3);
        expect(t.map(ticketKey)).toEqual(ticketsFor(eid, pid, 3).map(ticketKey));
      }
    }
  });
  test("a whole game of 10,000 seats with 3 tickets each: 30,000 tickets, none repeated, and the layout is three consecutive positions per seat", () => {
    const seen = new Set<string>();
    for (let s = 1; s <= 10_000; s++) for (const t of ticketsFor("GAME3", `${s}x00000000deadbeef`, 3)) seen.add(ticketKey(t));
    expect(seen.size).toBe(30_000);
    expect(ticketsFor("GAME3", "5x00000000deadbeef", 3).map(ticketKey)).toEqual([12, 13, 14].map((p) => ticketKey(ticketAt("GAME3", p))));
    expect([positionOf(5, 0, 3), positionOf(5, 2, 3), positionOf(5, 0), positionOf(5, 1)]).toEqual([12, 14, 8, 9]);
  }, 120_000);
  test("older plain ids (no seat) get 3 different tickets too; the first is the one an older game gave them", () => {
    expect(seatOfPid("0123456789abcdef")).toBeNull();
    const one = ticketsFor("E", "0123456789abcdef", 1)[0]!, three = ticketsFor("E", "0123456789abcdef", 3);
    expect(ticketKey(three[0]!)).toBe(ticketKey(one));
    expect(new Set(three.map(ticketKey)).size).toBe(3);
  });
});

/** A plain calculation of when a ticket set completes a house, written separately from the engine: the call position of each number. */
const slow = (tickets: readonly Ticket[], key: string, log: readonly number[]): number => {
  const at = new Map(log.map((n, i) => [n, i] as const)); let best = -1;
  for (const t of tickets) {
    const rows = t.map((r) => r.filter((v): v is number => v !== null)), all = ticketNumbers(t);
    const when = (ns: number[]) => (ns.every((n) => at.has(n)) ? Math.max(...ns.map((n) => at.get(n)!)) : -1);
    const nth = (ns: number[], k: number) => { const xs = ns.filter((n) => at.has(n)).map((n) => at.get(n)!).sort((a, b) => a - b); return xs.length >= k ? xs[k - 1]! : -1; };
    const i = key === "full" ? when(all) : key === "top" ? when(rows[0]!) : key === "mid" ? when(rows[1]!) : key === "bot" ? when(rows[2]!) : key === "early5" ? nth(all, 5) : key === "corners" ? when([rows[0]![0]!, rows[0]![4]!, rows[2]![0]!, rows[2]![4]!]) : -2;
    if (i === -2) throw new Error("unknown key " + key);
    if (i >= 0 && (best < 0 || i < best)) best = i;
  }
  return best;
};

describe("3 tickets: prizes and winners are right", () => {
  const KEYS = ["early5", "top", "mid", "bot", "corners", "full"] as const;
  const cfgOf = (ties: "share" | "next"): EngagementCfg => ({ ...defaultCfg(), tickets: 3, ties, rewards: KEYS.flatMap((p) => [1, 2, 3].map((o) => ({ pattern: p, scope: "ticket" as const, ordinal: o, text: "" }))) });
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const ties of ["share", "next"] as const) {
    test(`seed ${seed}, ties ${ties}: the winners of every house and position equal a plain calculation over all 3 tickets, in both engines`, () => {
      const eid = `W3-${seed}`, pids = Array.from({ length: 120 }, (_, i) => seat(i + 1));
      const callRounds = Array.from({ length: 90 }, (_, k) => 5000 + k * 3), randomness = callRounds.map((r) => hex(`w3${seed}|${r}`));
      const log = deriveCalls(eid, randomness), cfg = cfgOf(ties);
      const tk = new Map(pids.map((p) => [p, ticketsFor(eid, p, 3)] as const));
      const res = settleAll(eid, pids, log, cfg, 1, undefined, { randomness });
      const eng = new PrizeEngine(eid, cfg); eng.addSeats(pids.map((pid) => ({ pid, countFrom: 0 }))); eng.work(10_000);
      for (let k = 0; k < 90; k++) eng.feed(log[k]!, callRounds[k]!, randomness[k]!);
      expect(norm(eng.results())).toEqual(norm(res));
      for (const key of KEYS) {
        const done = pids.map((p) => [slow(tk.get(p)!, key, log), p] as const).filter(([i]) => i >= 0);
        const groups = new Map<number, string[]>(); for (const [i, p] of done) groups.set(i, [...(groups.get(i) ?? []), p]);
        const order = [...groups.keys()].sort((a, b) => a - b);
        if (ties === "share") order.slice(0, 3).forEach((idx, o) => { const got = res.find((x) => x.pattern === key && x.ordinal === o + 1); expect([key, o, got?.idx, [...(got?.pids ?? [])].sort()]).toEqual([key, o, idx, [...groups.get(idx)!].sort()]); });
        else { const first = res.find((x) => x.pattern === key && x.ordinal === 1); expect([key, first?.idx]).toEqual([key, order[0]]); expect(groups.get(order[0]!)).toContain(first!.pids[0]); }
        for (const p of pids) expect(completionIndexKey(tk.get(p)!, key, log)).toBe(slow(tk.get(p)!, key, log)); // the engine's own per-seat answer agrees with the plain one
      }
    });
  }
  test("3 tickets give more chances: a seat's completion is the earliest of its three, never later than its first ticket alone, and often earlier", () => {
    const eid = "W3-MORE", log = deriveCalls(eid, Array.from({ length: 90 }, (_, k) => hex("m" + k)));
    let earlier = 0;
    for (let s = 1; s <= 200; s++) { const t = ticketsFor(eid, seat(s), 3), a = completionIndexKey([t[0]!], "full", log), all = completionIndexKey(t, "full", log); if (a >= 0) expect(all).toBeLessThanOrEqual(a); if (all >= 0 && (a < 0 || all < a)) earlier++; }
    expect(earlier).toBeGreaterThan(20);
  });
  test("Unlucky works with 3 tickets: exactly one Unlucky ticket is awarded", () => {
    const eid = "W3-UNL", pids = Array.from({ length: 60 }, (_, i) => seat(i + 1)), randomness = Array.from({ length: 90 }, (_, k) => hex("u" + k));
    const log = deriveCalls(eid, randomness), cfg: EngagementCfg = { ...defaultCfg(), tickets: 3, ties: "next", rewards: [{ pattern: "full", scope: "ticket", ordinal: 1, text: "" }, { pattern: "unlucky", scope: "ticket", ordinal: 1, text: "" }] };
    const a = settleAll(eid, pids, log, cfg, 1, undefined, { randomness }).filter((x) => x.pattern === "unlucky"); expect(a.length).toBe(1); expect(a[0]!.pids.length).toBe(1);
  });
});

describe("3 tickets: claims", () => {
  test("a claim for a house completed by the third ticket is accepted at its real number and refused at any other", () => {
    const eid = "CL3", randomness = Array.from({ length: 90 }, (_, k) => hex("c" + k));
    const log = deriveCalls(eid, randomness), cfg: EngagementCfg = { ...defaultCfg(), tickets: 3, rewards: [{ pattern: "full", scope: "ticket", ordinal: 1, text: "" }] };
    let tested = 0;
    for (let s = 1; s <= 600 && tested < 8; s++) {
      const pid = seat(s), t = ticketsFor(eid, pid, 3), per = t.map((x) => completionIndexKey([x], "full", log)), best = completionIndexKey(t, "full", log);
      if (best < 0 || per[2] !== best || per[0] === best || per[1] === best) continue; // the third ticket alone finishes first
      tested++;
      expect(checkClaims(eid, [{ pid, pattern: "full", idx: best }], log, cfg).good.length).toBe(1);
      expect(checkClaims(eid, [{ pid, pattern: "full", idx: best - 1 }], log, cfg).bad.length).toBe(1);
      expect(checkClaims(eid, [{ pid, pattern: "full", idx: best + 1 }], log, cfg).bad.length).toBe(1);
    }
    expect(tested).toBeGreaterThan(0);
  });
});

describe("3 tickets: load", () => {
  test("100 players x 3 tickets, a full 90-number game with many houses: built and settled quickly, the two engines agree, all 300 tickets differ", () => {
    const eid = "LOAD3", pids = Array.from({ length: 100 }, (_, i) => seat(i + 1)), callRounds = Array.from({ length: 90 }, (_, k) => 9000 + k * 3), randomness = callRounds.map((r) => hex("l" + r));
    const log = deriveCalls(eid, randomness);
    const houses = ["early5", "early7", "top", "mid", "bot", "twolines", "corners", "star", "plus", "frame", "odd5", "full"] as const;
    const cfg: EngagementCfg = { ...defaultCfg(), tickets: 3, ties: "next", rewards: [...houses.flatMap((p) => [1, 2].map((o) => ({ pattern: p, scope: "ticket" as const, ordinal: o, text: "" }))), { pattern: "unlucky", scope: "ticket", ordinal: 1, text: "" }] };
    const t0 = performance.now();
    const eng = new PrizeEngine(eid, cfg); eng.addSeats(pids.map((pid) => ({ pid, countFrom: 0 }))); eng.work(60_000);
    for (let k = 0; k < 90; k++) eng.feed(log[k]!, callRounds[k]!, randomness[k]!);
    eng.setOver(true);
    const a = eng.results(), b = settleAll(eid, pids, log, cfg, 1, undefined, { randomness });
    const ms = performance.now() - t0;
    expect(norm(a)).toEqual(norm(b)); expect(a.length).toBeGreaterThan(15); expect(ms).toBeLessThan(15_000);
    expect(new Set(pids.flatMap((p) => ticketsFor(eid, p, 3).map(ticketKey))).size).toBe(300);
  });
});
