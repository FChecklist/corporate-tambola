// 1.14.0: a frozen record of what 1- and 2-ticket games produce. `snapshot()` is run by tickets-regression.test.ts against the committed
// JSON (tickets-golden-1.13.0.json), which was written ONCE from the 1.13.0 code before any 3-ticket change. A game that does not choose 3 tickets must match it exactly.
import { bytesToHex } from "@noble/hashes/utils";
import { sha256 } from "@noble/hashes/sha256";
import { settleAll, ticketsFor } from "../../src/game";
import { PrizeEngine } from "../../src/prize-engine";
import { defaultCfg, keysInPlay, maxEdgeFor, maxMidFor, brandMomentsFor, ticketOfKey, validateCfg, houseLabel, HOUSE_ORDER, type EngagementCfg } from "../../src/config";
import { deriveCalls } from "../../src";

const h = (x: unknown) => bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(x)))).slice(0, 16);
const rnd = (r: number) => bytesToHex(sha256(new TextEncoder().encode("golden" + r)));
const seatPid = (s: number) => `${s}x${s.toString(16).padStart(12, "0")}`;

export function snapshot(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  // 1. ticket numbers: seat ids (collision-free list) and older plain ids (seeded), 1 and 2 tickets, 4 games
  const tix: Record<string, string> = {};
  for (const eid of ["G-A", "G-B~r2", "ACME-2026", "x"]) for (const n of [1, 2] as const) {
    tix[`${eid}|${n}|seat`] = h(Array.from({ length: 60 }, (_, i) => ticketsFor(eid, seatPid(i + 1), n)));
    tix[`${eid}|${n}|plain`] = h(Array.from({ length: 40 }, (_, i) => ticketsFor(eid, "plain" + i + "abcdef012345", n)));
  }
  out.tix = tix;
  out.sample = ticketsFor("G-A", seatPid(1), 2);
  // 2. config validation: every answer (ok config or the exact words) for a corpus of inputs; no input here asks for 3 tickets
  const bases: EngagementCfg[] = [defaultCfg()];
  const two = validateCfg({ tickets: 2, rewards: [{ pattern: "top", scope: "ticket_1", ordinal: 1 }, { pattern: "top", scope: "ticket_2", ordinal: 1 }, { pattern: "full", scope: "two_ticket", ordinal: 1 }, { pattern: "full", scope: "ticket", ordinal: 1, text: "A", textB: "B" }] });
  if (two.ok) bases.push(two.cfg);
  const mk = (n: number, k: string) => ({ kind: "speech", title: `m${n}${k}` });
  const inputs: Record<string, unknown>[] = [
    {}, { tickets: 1 }, { tickets: 2 }, { tickets: 2, ties: "share" }, { tickets: 1, rounds: 3 }, { tickets: 2, rounds: 5, claimWindow: 4 },
    { tickets: 2, rewards: [{ pattern: "full", scope: "two_ticket", ordinal: 1 }] }, { tickets: 1, rewards: [{ pattern: "full", scope: "two_ticket", ordinal: 1 }] },
    { tickets: 1, rewards: [{ pattern: "top", scope: "ticket_1", ordinal: 1 }] }, { tickets: 2, rewards: [{ pattern: "top", scope: "ticket_2", ordinal: 1 }, { pattern: "unlucky", ordinal: 1 }] },
    { tickets: 2, rewards: [{ pattern: "unlucky", scope: "ticket_1", ordinal: 1 }] }, { rewards: [{ pattern: "full", scope: "ticket", ordinal: 1, text: "A", textB: "B" }] }, { tickets: 1, rewards: [{ pattern: "full", ordinal: 1, text: "A", textB: "B" }] },
    { tickets: 1, breaks: [1, 2, 3, 4].map((n) => ({ ...mk(n, "a"), after: n * 10, seconds: 30 })) }, { tickets: 2, breaks: Array.from({ length: 6 }, (_, n) => ({ ...mk(n, "b"), after: n * 10 + 5, seconds: 30 })) },
    { tickets: 2, breaks: Array.from({ length: 7 }, (_, n) => ({ ...mk(n, "c"), after: n * 10 + 5, seconds: 30 })) },
    { tickets: 1, opening: [mk(1, "o"), mk(2, "o")] }, { tickets: 2, opening: [mk(1, "o"), mk(2, "o")] }, { tickets: 2, opening: [mk(1, "o"), mk(2, "o"), mk(3, "o")] }, { tickets: 2, closing: [mk(1, "z"), mk(2, "z"), mk(3, "z")] },
    { tickets: 4 }, { tickets: 0 }, { tickets: "2" }, { tickets: null }, { tickets: 1.5 },
  ];
  const results: Record<string, unknown> = {};
  inputs.forEach((inp, i) => bases.forEach((b, j) => { const r = validateCfg(inp as any, b); results[`${i}/${j}`] = r.ok ? { ok: true, cfg: r.cfg } : { ok: false, error: r.error }; delete (results as any)[`${i}/${j}`]?.cfg?.__x; }));
  // the one answer that names the allowed ticket counts changes its words on purpose (1.14.0); everything else is compared word for word
  for (const k of Object.keys(results)) { const r = results[k] as any; if (!r.ok && /^Each participant gets 1(,| or) .*tickets.$/.test(r.error)) r.error = "<tickets-words>"; }
  out.cfg = results;
  out.allowances = [1, 2].map((t) => [maxMidFor(t), maxEdgeFor(t), brandMomentsFor(t)]);
  // 3. keys and labels
  out.houses = HOUSE_ORDER.flatMap((k) => [k, `${k}@1`, `${k}@2`, `${k}@3`].map((x) => [x, ticketOfKey(x), houseLabel(x)]));
  const rw = [{ pattern: "top", scope: "ticket_2", ordinal: 1, text: "" }, { pattern: "top", scope: "ticket_1", ordinal: 1, text: "" }, { pattern: "full", scope: "two_ticket", ordinal: 1, text: "" }, { pattern: "early5", scope: "ticket", ordinal: 1, text: "" }] as any;
  out.keys = keysInPlay(rw);
  // 4. a whole game for 1 and for 2 tickets: who wins what, in the whole-log settlement and in the incremental engine
  const eid = "GOLDEN-GAME";
  const pids = Array.from({ length: 80 }, (_, i) => seatPid(i + 1));
  const callRounds = Array.from({ length: 90 }, (_, k) => 1000 + k * 4);
  const randomness = callRounds.map((r) => rnd(r));
  const log = deriveCalls(eid, randomness);
  out.log = h(log);
  const games: Record<string, unknown> = {};
  for (const t of [1, 2] as const) for (const ties of ["share", "next"] as const) {
    const rewards: any[] = [...["early5", "early7", "top", "mid", "bot", "twolines", "corners", "star", "plus", "frame", "odd5", "low5", "full"].flatMap((p) => [1, 2].map((o) => ({ pattern: p, scope: "ticket", ordinal: o, text: "" }))), { pattern: "unlucky", scope: "ticket", ordinal: 1, text: "" }];
    if (t === 2) rewards.push({ pattern: "full", scope: "two_ticket", ordinal: 1, text: "" }, { pattern: "top", scope: "ticket_2", ordinal: 1, text: "" }, { pattern: "mid", scope: "ticket_1", ordinal: 1, text: "" });
    const cfg: EngagementCfg = { ...defaultCfg(), tickets: t, ties, rewards };
    const norm = (xs: { pattern: string; ordinal: number; idx: number; pids: string[] }[]) => xs.map((x) => `${x.pattern}#${x.ordinal}@${x.idx}:${[...x.pids].sort().join("+")}`).sort();
    const a = norm(settleAll(eid, pids, log, cfg, 1, undefined, { randomness }));
    const e = new PrizeEngine(eid, cfg); e.addSeats(pids.map((pid) => ({ pid, countFrom: 0 }))); e.work(10_000);
    for (let k = 0; k < 90; k++) e.feed(log[k]!, callRounds[k]!, randomness[k]!);
    e.setOver(true);
    const b = norm(e.results());
    games[`${t}|${ties}`] = { settle: h(a), engine: h(b), n: a.length };
  }
  out.games = games;
  return out;
}
