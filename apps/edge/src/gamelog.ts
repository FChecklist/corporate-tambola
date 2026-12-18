/* Version 1.17.18 (PR 78, change CHG-CORP-20261214-72, 18 Dec 2026): changed in this release. */
// The GAME LOG: the vital details of one game in plain words, for the Organizer and the Host (a Co-host sees their own part only). It is built live while the game runs (the console's "vital details"),
// and SAVED when the game ends (kv glog/<eid>) so it survives the 20-hour deletion of the players' details; it is deleted with the game, 365 days after it.
// NO names, mobile numbers, e-mail addresses or keys: people appear as TICKET NUMBERS only. The numbers called, with the time of each, are not stored: they are worked out by the page that shows the log from
// the schedule below, the Organizer's pause record and the public random-number feed, exactly as every phone does (so they can never differ from what the players saw).
import { cfgOf as controlCfg, readPublished, resolveControl, type KV } from "../../../packages/beacon/src/control";
import { hostGameOf } from "../../../packages/beacon/src/game";
import { ordinalName } from "../../../packages/shared/src/ordinal";
import { PRIZE_HOUSES, keysInPlay, linesFor, type EngagementCfg, type PatternKey } from "../../../packages/beacon/src/config";
import { checkinRequired, presentCount } from "./checkin";
import { storedHolds } from "./claimhold";
import { changesView, readChanges } from "./modes";
import type { D1 } from "./worker";

const GENESIS_S = 1692803367;
const roundMs = (r: number) => (GENESIS_S + (r - 1) * 3) * 1000;
const NAMES: Record<string, string> = Object.fromEntries(PRIZE_HOUSES.map((h) => [h.id, h.label]));
const ord = ordinalName;
const prizeName = (cfg: EngagementCfg, key: PatternKey, ordinal: number) => (linesFor(cfg.rewards, key).length > 1 ? ord(ordinal) + " " : "") + (NAMES[key] ?? key);

export interface GameLog {
  v: 1; id: string; name: string; brand?: { name: string; color: string; hasLogo: boolean }; rehearsal?: number; saved: boolean; savedMs: number | null;
  mode: { start: "auto" | "manual"; call: "auto" | "host"; afterPrizes: "keep" | "end" };
  /** how people who finish on the same number are treated (the game's real setting; absent in logs saved before 1.6.8) */
  ties?: "next" | "share";
  /** 1.13.0: calls after the winning call that a claim is still accepted; absent = 1 (before the next number) */
  claimWindow?: number;
  startsAtMs: number; firstNumberMs: number | null; endedAtMs: number | null; endReason: string | null; numbersCalled: number | null;
  people: { joined: number; late: number; waiting: number; present: number | null; most: number };
  /** when each ticket joined (ticket numbers only; the first 2,000) */
  joins: { ticket: number; atMs: number }[];
  /** how many more tickets joined than `joins` lists (the list holds the first 2,000); 0 when none, absent in logs saved before 1.6.8 */
  joinsMore?: number;
  /** every claim: who (ticket number), which prize, what came of it (accepted, wrong, too late) and when; saved with the log because the claim tables are auto-deleted after the game */
  claims: { ticket: number; prize: string; outcome: "accepted" | "wrong" | "too late" | "prize taken"; atMs: number; afterNumber: number | null; takenAtNumber?: number }[];
  /** how many more too-late claims there were than `claims` lists (the note keeps the newest 200); 0 when none, absent in logs saved before 1.6.8 */
  claimsMore?: number;
  prizes: { prize: string; text: string; ticket: number; callNo: number; atMs: number | null }[];
  /** every lucky draw the organizer chose, drawn or not */
  lucky: { title: string; winners: number; drawn: boolean; tickets: number[] }[];
  pauses: { by: string; fromMs: number; toMs: number | null }[];
  changes: { atMs: number; when: string; who: string; what: string }[];
  report: { state: string | null; sentMs: number | null };
  warnings: string[];
  /** 18 Dec 2026 (PR 78): true when a read failed while the log was made; `missing` names what could not be read. Such a log never reads as complete. */
  incomplete?: boolean; missing?: string[];
  /** what the page needs to work out every number called and its time */
  schedule: { startRound: number; callSeconds: number; rounds: number; breaks: unknown[]; manualStart: boolean; goRound: number | null; messages: unknown[]; pubKey: string; hostKeys: string[]; leadRounds: number; maxPauseRounds: number; callMode: "auto" | "host"; startOnly: boolean; /** the control file's full-gap rule (see ControlConfig.fullGap): the page that shows the log needs it to work out the same numbers; absent in older logs */ fullGap?: boolean; /** the claim holds (start/end beacon rounds): the page needs them to work out the same numbers as the phones; absent when there were none */ holds?: { start: number; end: number }[] };
}

const key = (eid: string) => `glog/${eid}`;

/** The log as it stands now. `end` (from the report builder) fills in how the game ended. */
export async function buildGameLog(env: { DB: D1 }, kvOf: KV, e: any, cfg: EngagementCfg, now: number, end?: { endMs: number; endReason: string; numbersCalled: number; firstNumberMs: number | null }): Promise<GameLog> {
  const eid = e.id as string, db = env.DB;
  // 18 Dec 2026 (PM, PR 78): a read that FAILS is recorded here. The log then says it is incomplete, instead of looking complete with zeros or empty lists.
  const miss: string[] = []; const lost = (what: string) => { miss.push(what); };
  const f = await readPublished(kvOf, eid);
  const holds = f ? await storedHolds(env, eid) : []; // the claim holds move the call times: the log shows the same numbers as the phones (18 Dec 2026: an unreadable record is an error, not an empty list)
  const st = f ? resolveControl(controlCfg(f, hostGameOf(cfg, e.start_round)), f.messages, holds) : null;
  const stOrg = f && holds.length ? resolveControl(controlCfg(f, hostGameOf(cfg, e.start_round)), f.messages) : st; // the Organizer's and Hosts' own pauses only: a claim hold is not a pause and is not listed as one
  const by = (() => { return db.prepare("SELECT v FROM kv WHERE k=?").bind(`ctlby/${eid}`).first<{ v: string }>().then((r) => { try { const a = r ? JSON.parse(r.v) : []; return Array.isArray(a) ? a : []; } catch { return []; } }).catch(() => { lost("who holds the game"); return []; }); })();
  const byArr: string[] = await by;
  const cnt = async (sql: string, ...b: unknown[]) => Number((await db.prepare(sql).bind(...b).first<{ c: number }>())?.c ?? 0);
  const joined = await cnt("SELECT COUNT(*) AS c FROM participant WHERE eid=?", eid);
  const late = await cnt("SELECT COUNT(*) AS c FROM seat WHERE eid=? AND jr>0", eid).catch(() => { lost("late joins"); return 0; });
  const waiting = await cnt("SELECT COUNT(*) AS c FROM waiting WHERE eid=? AND status='waiting'", eid).catch(() => { lost("waiting list"); return 0; });
  const present = checkinRequired(e) ? await presentCount(db, eid).catch(() => { lost("check-in count"); return 0; }) : null;
  const joins = ((await db.prepare("SELECT s.seq AS t, p.joined_ms AS at FROM participant p JOIN seat s ON s.eid=p.eid AND s.pid=p.pid WHERE p.eid=? ORDER BY p.joined_ms, s.seq LIMIT 2000").bind(eid).all<any>().catch(() => { lost("joins"); return { results: [] }; })).results ?? []).map((x: any) => ({ ticket: Number(x.t), atMs: Number(x.at) })).filter((x: { ticket: number; atMs: number }) => Number.isFinite(x.ticket) && Number.isFinite(x.atMs));
  const seatOfPid = (pid: string) => { const m = /^(\d+)x/.exec(String(pid)); return m ? Number(m[1]) : 0; };
  const cl = (await db.prepare("SELECT pid, pattern, round, idx, at_ms AS at FROM claim WHERE eid=? ORDER BY at_ms").bind(eid).all<any>().catch(() => { lost("claims"); return { results: [] }; })).results ?? [];
  const bg = (await db.prepare("SELECT pid, pattern, round, at_ms AS at FROM bogey WHERE eid=? ORDER BY at_ms").bind(eid).all<any>().catch(() => { lost("bogeys"); return { results: [] }; })).results ?? [];
  const lt = await db.prepare("SELECT v FROM kv WHERE k=?").bind(`claimlate/${eid}`).first<{ v: string }>().catch(() => { lost("late claims"); return null; }); let lateArr: any[] = []; try { lateArr = lt ? JSON.parse(lt.v) : []; } catch { lateArr = []; }
  const claimsMore = Math.max(0, Number((await db.prepare("SELECT v FROM kv WHERE k=?").bind(`claimlaten/${eid}`).first<{ v: string }>().catch(() => { lost("too-late count"); return null; }))?.v ?? 0) || 0); // too-late claims the note had to drop (it keeps the newest 200)
  const joinsTotal = await cnt("SELECT COUNT(*) AS c FROM participant p JOIN seat s ON s.eid=p.eid AND s.pid=p.pid WHERE p.eid=?", eid).catch(() => { lost("joined total"); return 0; });
  const wrows = (await db.prepare("SELECT round, pattern, ordinal, seat, idx, at_ms FROM winner WHERE eid=? ORDER BY round, at_ms, pattern, ordinal, seat").bind(eid).all<any>().catch(() => { lost("winners"); return { results: [] }; })).results ?? [];
  const pn = (k: string) => NAMES[k] ?? k;
  /** A claim that came in time but after every position of the prize was already awarded on an earlier number (and this ticket is not among the winners): the log says so in the owner's words. */
  const takenAt = (x: any): number | null => { const mine = seatOfPid(x.pid); const wins = wrows.filter((w: any) => w.pattern === x.pattern && Number(w.round) === Number(x.round ?? 1)); if (!wins.length || wins.some((w: any) => Number(w.seat) === mine)) return null; const earlier = wins.filter((w: any) => Number(w.idx) < Number(x.idx)); return earlier.length ? Math.min(...earlier.map((w: any) => Number(w.idx))) + 1 : null; };
  const claims: GameLog["claims"] = [
    ...cl.map((x: any) => { const m = takenAt(x); return { ticket: seatOfPid(x.pid), prize: pn(x.pattern), outcome: (m !== null ? "prize taken" : "accepted") as "accepted" | "prize taken", atMs: Number(x.at), afterNumber: Number(x.idx) + 1, ...(m !== null ? { takenAtNumber: m } : {}) }; }),
    ...bg.map((x: any) => ({ ticket: seatOfPid(x.pid), prize: pn(x.pattern), outcome: "wrong" as const, atMs: Number(x.at), afterNumber: null })),
    ...lateArr.map((x: any) => ({ ticket: Number(x.t), prize: pn(x.p), outcome: "too late" as const, atMs: Number(x.at), afterNumber: null })),
  ].filter((x) => Number.isFinite(x.atMs)).sort((a, b) => a.atMs - b.atMs);
  const lucky = cfg.breaks.filter((b) => b.kind === "lucky");
  const prizes = wrows.map((w: any) => {
    const text = (linesFor(cfg.rewards, w.pattern as PatternKey).find((l) => l.ordinal === w.ordinal)?.text ?? "") as string;
    const name = w.pattern === "lucky" ? (lucky[w.ordinal - 1]?.title ?? "Lucky draw") : prizeName(cfg, w.pattern as PatternKey, w.ordinal);
    return { prize: (cfg.rounds > 1 ? `Game ${w.round}: ` : "") + name, text, ticket: Number(w.seat), callNo: Number(w.idx ?? -1) + 1, atMs: w.at_ms ?? null };
  });
  const luckyList = lucky.map((b, i) => { const rows = wrows.filter((w: any) => w.pattern === "lucky" && w.ordinal === i + 1); return { title: b.title || "Lucky draw", winners: Number((b as any).winners ?? rows.length) || rows.length, drawn: rows.length > 0, tickets: rows.map((w: any) => Number(w.seat)).slice(0, 100) }; });
  const pauses: GameLog["pauses"] = [];
  if (stOrg && f) for (const iv of stOrg.intervals) {
    const m = f.messages.find((x) => x.action === "pause" && x.atBeaconRound === iv.start);
    pauses.push({ by: m && byArr[m.seq - 1] === "Host" ? "A Host" : "The Organizer", fromMs: roundMs(iv.start), toMs: Number.isFinite(iv.end) ? roundMs(iv.end) : null });
  }
  const chg = await readChanges(db, eid).catch(() => { lost("changes"); return []; });
  const life = await db.prepare("SELECT end_ms, report_ms, report_state FROM life WHERE eid=?").bind(eid).first<{ end_ms: number; report_ms: number | null; report_state: string | null }>().catch(() => { lost("end and report record"); return null; });
  const warnings: string[] = [];
  const nowRound = Math.floor((now / 1000 - GENESIS_S) / 3) + 1;
  if (cfg.startMode === "manual" && st && st.goRound === null && nowRound >= e.start_round) warnings.push("Nobody has pressed Start yet. Press Start, or change the start time.");
  if (stOrg && stOrg.intervals.some((i) => nowRound >= i.start && nowRound < i.end)) warnings.push("The game is paused. The numbers are stopped for everybody.");
  if (e.pack === 0 && roundMs(e.start_round) <= now) warnings.push("The game is waiting for payment.");
  const log0: GameLog = {
    v: 1, id: eid, name: cfg.name || eid, saved: false, savedMs: null,
    ...(cfg.brand ? { brand: { name: cfg.brand.name, color: cfg.brand.color, hasLogo: !!cfg.brand.logo } } : {}), ...(e.rehearsal_of ? { rehearsal: Number(e.run_no) || 1 } : {}),
    ties: cfg.ties === "share" ? "share" : "next", ...(cfg.claimWindow && cfg.claimWindow > 1 ? { claimWindow: cfg.claimWindow } : {}),
    mode: { start: cfg.startMode === "manual" ? "manual" : "auto", call: cfg.callMode === "host" ? "host" : "auto", afterPrizes: cfg.keepCalling ? "keep" : "end" },
    startsAtMs: roundMs(e.start_round), firstNumberMs: end?.firstNumberMs ?? null, endedAtMs: end?.endMs ?? (life?.end_ms ?? null), endReason: end?.endReason ?? null, numbersCalled: end?.numbersCalled ?? null,
    people: { joined, late, waiting, present, most: joined }, joins, joinsMore: Math.max(0, joinsTotal - joins.length), claims, claimsMore,
    prizes, lucky: luckyList, pauses, changes: changesView(chg).map((c) => ({ atMs: c.at, when: c.when, who: c.who, what: c.what })).reverse(),
    report: { state: life?.report_state ?? null, sentMs: life?.report_ms ?? null }, warnings,
    schedule: { startRound: e.start_round, callSeconds: e.call_seconds, rounds: cfg.rounds, breaks: cfg.breaks, manualStart: cfg.startMode === "manual", goRound: st?.goRound ?? null, messages: f?.messages ?? [], pubKey: f?.pubKey ?? "", hostKeys: f?.hostKeys ?? [], leadRounds: f?.leadRounds ?? 0, maxPauseRounds: f?.maxPauseRounds ?? 600, callMode: cfg.callMode === "host" ? "host" : "auto", startOnly: !!f?.startOnly, ...(f?.fullGap ? { fullGap: true } : {}), ...(holds.length ? { holds } : {}) },
  };
  const missing = [...new Set(miss)];
  if (!missing.length) return log0;
  return { ...log0, incomplete: true, missing, warnings: [...log0.warnings, "Part of this log could not be read, so it may be incomplete: " + missing.join(", ") + "."] };
}

/** Saves the log when the game has ended (once per call; later calls refresh the report line). Never throws into the caller's work. */
export async function saveGameLog(env: { DB: D1 }, kvOf: KV, e: any, cfg: EngagementCfg, now: number, end: { endMs: number; endReason: string; numbersCalled: number; firstNumberMs: number | null }): Promise<void> {
  try {
    const log = await buildGameLog(env, kvOf, e, cfg, now, end);
    log.saved = true; log.savedMs = now; log.warnings = log.incomplete ? log.warnings : [];
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(key(e.id), JSON.stringify(log)).run();
  } catch { /* best effort: the next pass writes it again */ }
}
export async function readSavedGameLog(env: { DB: D1 }, eid: string): Promise<GameLog | null> {
  try { const r = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(key(eid)).first<{ v: string }>(); return r ? (JSON.parse(r.v) as GameLog) : null; } catch { return null; }
}
/** After the report e-mail has gone out: the log says so. */
export async function noteReportSent(env: { DB: D1 }, eid: string, sentMs: number): Promise<void> { await noteReportState(env, eid, "sent", sentMs); }
/** The log's report line when there was nothing to send (no e-mail address on file): the log itself is saved at the end of the game either way. */
export async function noteReportState(env: { DB: D1 }, eid: string, state: string, sentMs: number | null): Promise<void> {
  try { const g = await readSavedGameLog(env, eid); if (!g) return; g.report = { state, sentMs }; await env.DB.prepare("UPDATE kv SET v=? WHERE k=?").bind(JSON.stringify(g), key(eid)).run(); } catch { /* best effort */ }
}
