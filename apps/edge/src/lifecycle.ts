// The life of an engagement's personal data. When a game ends (as seen from the public schedule, or sooner when enough phones say so):
//   1. the organizer's report is prepared from the sealed records in small steps (a free Worker has ~10 ms of CPU per call), then a LINK to it is e-mailed to the organizer and the
//      Hosts; no file is attached, and the PDF is laid out on the organizer's own device from that link (REG-S0312, decision D-09 owner answer A, WO-11, Housie 1.17.21);
//   2. the report link stops working 19 hours after the end; 20 hours after the end (we promise 24; a tick up to 3 hours late still stays inside it) every participant's name, number, seat, invite record and ticket link is deleted, the report's working copies too,
//      and the participants' personal part of the audit log is crypto-shredded (audit.ts `shredParticipantAudit`: its per-engagement key is destroyed, the hash chain still verifies);
//   3. only the organizer / host / co-host details, the winners record (seat, prize, round, time), the prize hand-over record (in an ID game: the ID only, D-25) and the game
//      log by ticket number remain, until 00:00 IST at the end of the 365th day, then everything goes. Payer and invoice records are kept as the law requires (legal.ts).
//      This is the D-15 table (owner answer A, 23 Dec 2026): participants 24 hours; winners and who-played record 365 days; payer and invoices as the law requires.
// Called by the scheduled job (and, as a fallback, by any outside timer with the platform key). Every call does a bounded amount of work and can be repeated safely.
import { calledLine } from "../../../packages/beacon/src/gaps";
import { checkinRequired, ticketDeviceOk, keepWinnerEvidence, prefixEnd } from "./checkin";
import { restoreCreditUses } from "./credit";
import { transientDb } from "./transient";
import { keepLegalParty } from "./legal";
import { ensureGameRecordTable, keepGameRecord } from "./gamerecord";
import { buildGameLog, noteReportSent, noteReportState, readSavedGameLog, saveGameLog } from "./gamelog";
import { sweepVisits } from "./visits";
import { closeAuditFor, isHeld, shredParticipantAudit } from "./audit";
import { GRACE_ROUNDS, INVITE_CATEGORIES, validateCfg, houseLabel, keysInPlay, linesFor, type EngagementCfg, type PatternKey } from "../../../packages/beacon/src/config";
import { callRoundR, hostGameOf, luckyRound } from "../../../packages/beacon/src/game";
import { ordinalName } from "../../../packages/shared/src/ordinal";
import { cfgOf as controlCfg, readPublished, resolveControl, type KV } from "../../../packages/beacon/src/control";
import { storedHolds } from "./claimhold";
import { seatOfPid } from "../../../packages/beacon/src/unique-ticket";
import { openPii, openText, sealText, type PiiEnv } from "./pii";
import { BRAND } from "./brand";
import { brandedReportMail } from "./report-email";
import { layoutReport, layoutPeoplePart, ORGANIZER_SAY_TEXT, istDate, istFull, emptyAgg, type Agg, type ReportData, type ReportPerson, type ReportPrize, type ReportWinner } from "./report-layout";
import { purgeOutbox, retryOutbox, sendReportMail } from "./mail";
import { owner28On } from "./owner28";
import { type PayEnv } from "./payments";
import { eraseCohostsSql, mailDataDeleted, mailErasureHeadsUp, noticePass } from "./cancel";
import { noticeStatement, recordErasure } from "./deletion";
import { creditTick, teamEmails } from "./credit";
import type { D1, Env } from "./worker";
import { payViaConsoleOn } from "./pay-flag";
import { eraseRoles } from "./console-bridge/bridge";
import { consoleAdapter } from "./console-adapter";

export const GENESIS = 1692803367;
/** A manual-start game that nobody pressed Start for stays "waiting" for this long after its scheduled time; then it is treated as ended (never started by the system). */
export const NEVER_STARTED_MS = 24 * 3_600_000;
export const roundMs = (r: number) => (GENESIS + (r - 1) * 3) * 1000;
export const PURGE_AFTER_MS = 20 * 3_600_000;      // participants' personal data (and the personal part of their audit rows) goes this long after the game ended. The promise is 24 hours and the job may run up to 3 hours late (GitHub's scheduler; the lazy tick in worker.ts usually keeps it within minutes), so 20 + 3 = 20 hours stays inside it (docs/RETENTION.md)
export const REPORT_LINK_MS = 19 * 3_600_000;      // the organizer's report link stops working this long after the game ended, an hour before the deletion
export const REPORT_AFTER_MS = 3 * 60_000;         // the report starts a few minutes after the end, so late wins have been recorded
export const UNPLAYED_WARN_MS = 6 * 3_600_000;       // the heads-up e-mail for a game that did not start goes out this long before its guests' data is auto-deleted
export const SETTINGS_KEEP_MS = 30 * 86_400_000;      // the settings of a game that did not start (occasion, prizes, brand...) stay this long after it closed, so the Organizer can reuse them
export const MAX_AHEAD_MS = 30 * 86_400_000;          // a game time can be set at most this far ahead
const IST = 5.5 * 3_600_000, DAY = 86_400_000;
const CHUNK = 250;                                  // people opened per call while preparing a report (keeps a call within a free Worker's CPU)
const PART = 1500;                                  // people per PDF; a bigger game is e-mailed as several parts
const ord = ordinalName;

type LifeEnv = Env & PiiEnv & PayEnv;
const d1kv = (env: Env): KV => ({
  get: async (k) => (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? null,
  put: async (k, v) => { await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run(); },
});
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** 00:00 IST at the end of the 365th day after the game ended: when everything about the engagement is deleted. */
export const fullDeleteAt = (endMs: number): number => { const t = endMs + 365 * DAY; const istDay = Math.floor((t + IST) / DAY); return (istDay + 1) * DAY - IST; };
export const personalDeleteAt = (endMs: number) => endMs + PURGE_AFTER_MS;
export const reportLinkUntil = (endMs: number) => endMs + REPORT_LINK_MS;

export function cfgOfRow(e: { tickets?: number; config?: string | null }): EngagementCfg {
  try { const j = e.config ? JSON.parse(e.config) : {}; const v = validateCfg({ tickets: e.tickets ?? 1, ties: j.ties, rewards: j.rewards, breaks: j.breaks, rounds: j.rounds, invites: j.invites, verify: j.verify, employeesOnly: j.employeesOnly, idKind: j.idKind, prizePlan: j.prizePlan, callMode: j.callMode === "host" ? "host" : undefined, startMode: j.startMode === "manual" ? "manual" : undefined, afterPrizes: j.keepCalling ? "keep" : undefined }, undefined, { stored: true }); if (v.ok) return v.cfg; } catch { /* plain defaults */ }
  return (validateCfg({}) as { ok: true; cfg: EngagementCfg }).cfg;
}

/** The engagement's calls on the clock: the organizer's pauses and stop applied, the brand breaks and rounds included. */
async function schedule(env: Env, e: any) {
  const f = await readPublished(d1kv(env), e.id), cfg = cfgOfRow(e);
  const st = f ? resolveControl(controlCfg(f, hostGameOf(cfg, e.start_round)), f.messages, await storedHolds(env, e.id)) : null;
  return { cfg, st, start: e.start_round + GRACE_ROUNDS, stride: e.call_seconds / 3 };
}
export async function callTimeMs(env: Env, e: any, round: number, idx: number, sch?: Awaited<ReturnType<typeof schedule>>): Promise<number | null> {
  const s = sch ?? (await schedule(env, e));
  const r = callRoundR(s.st, s.start, s.stride, s.cfg.breaks, round, idx);
  return r === null || !Number.isFinite(r) ? null : roundMs(r);
}
/**
 * When the game will have ended if nobody ends it sooner: the last call of the last round, or the organizer's stop. In host mode nobody knows when the Host
 * will press for the last number, so the estimate is the software's own schedule at the chosen speed, or an hour after the Host's latest press if that is later
 * (the phones' votes, not this estimate, decide when a game is really over).
 */
/** The instant the organizer's Stop takes effect (the round it names), or null when nobody stopped the game: an organizer-confirmed end, known as soon as that round has come. */
export async function organizerStopMs(env: Env, e: any): Promise<number | null> { const s = await schedule(env, e); if (s.cfg.startMode === "manual" && (s.st?.goRound ?? null) === null) return null; /* a Stop with no Start is not an end */ return s.st && s.st.stopRound != null ? roundMs(s.st.stopRound) : null; }
/** A manual-start game that nobody started never ran: it has no real end. */
export async function neverStarted(env: Env, e: any): Promise<boolean> { const s = await schedule(env, e); return s.cfg.startMode === "manual" && (s.st?.goRound ?? null) === null; }

export async function endBoundMs(env: Env, e: any): Promise<number> {
  const s = await schedule(env, e);
  if (s.cfg.startMode === "manual" && (s.st?.goRound ?? null) === null) return s.st?.stopRound != null ? roundMs(s.st.stopRound) + 60_000 : roundMs(e.start_round) + NEVER_STARTED_MS; // a game nobody pressed Start for is never started by the system: it closes (and its guest data is auto-deleted on the usual clock) a day after its scheduled time
  const last = callRoundR(s.st, s.start, s.stride, s.cfg.breaks, s.cfg.rounds, 89);
  if (last === Infinity && s.st) {
    const auto = callRoundR({ ...s.st, host: false }, s.start, s.stride, s.cfg.breaks, s.cfg.rounds, 89);
    const pressed = s.st.nextRounds.length ? Math.max(...s.st.nextRounds) : (s.st.goRound ?? s.start);
    return Math.max(auto === null ? 0 : roundMs(auto) + 60_000, roundMs(pressed) + 3_600_000);
  }
  if (last !== null) return roundMs(last) + 60_000;
  return roundMs(s.st?.stopRound ?? s.start) + 60_000;
}

/**
 * When every prize line of the last round has its accepted result (the `settled` list every phone reads as /results), the phones end the game where the claim window of the
 * last prize closed: the next number, or one call gap after the 90th (phone-runtime.ts `byPrizes` / `resultFinal`). Null when that is not (yet) so, when the organizer chose to
 * keep calling after the prizes, or when a brand break of round 1 is still to come (the phones play it first). Mirrors phone-runtime.ts `prizesAwarded` and `breaksPlayed`.
 */
async function prizesEndMs(env: Env, e: any, s: Awaited<ReturnType<typeof schedule>>): Promise<number | null> {
  const cfg = s.cfg;
  if (cfg.keepCalling) return null;
  const all = keysInPlay(cfg.rewards), others = all.filter((k) => k !== "unlucky"), keys = others.length ? others : all; // Unlucky never keeps a game running
  if (!keys.length) return null;
  const round = cfg.rounds;
  const rows = (await env.DB.prepare("SELECT pattern, ordinal, idx FROM settled WHERE eid=? AND round=?").bind(e.id, round).all<{ pattern: string; ordinal: number; idx: number }>()).results ?? [];
  let lastIdx = -1;
  for (const k of keys) for (const line of linesFor(cfg.rewards, k)) {
    const r = rows.find((x) => x.pattern === k && Number(x.ordinal) === line.ordinal);
    if (!r || !Number.isInteger(Number(r.idx))) return null; // a prize line still open: the game goes on
    lastIdx = Math.max(lastIdx, Number(r.idx));
  }
  if (lastIdx < 0 || lastIdx > 89) return null;
  const at = (k: number) => { const r = callRoundR(s.st, s.start, s.stride, cfg.breaks, round, k); return r === null || !Number.isFinite(r) ? null : r; };
  let endR: number | null;
  if (lastIdx < 89) endR = at(lastIdx + 1); // the next number closed the claim window (in Host mode: once the Host pressed for it)
  else { const here = at(89); endR = here === null ? null : here + Math.ceil(Math.max(9, e.call_seconds) / 3); }
  if (endR === null) return null;
  if (round === 1) for (const b of cfg.breaks) { // a break is played once the number after it has come
    if (!(b.after < 90)) return null;
    const nb = at(b.after);
    if (nb === null) return null;
    endR = Math.max(endR, nb);
  }
  return roundMs(endR);
}

/**
 * When the game REALLY ended, or null while it is genuinely still being played (D5, 3 Nov 2026). `endBoundMs` is only the end of a game nobody ends sooner (the 90th number plus
 * a minute; in Host mode the latest press plus an hour), so a game that ended early must not be held to it. Ended, by the earliest of: the phones confirmed it; the organizer's
 * Stop took effect; every prize was awarded (see prizesEndMs); the scheduled end passed. A manual-start game nobody started keeps the old rule (it closes a day after its time).
 */
export async function realEndMs(env: Env, e: any, now: number): Promise<number | null> {
  const l = await env.DB.prepare("SELECT end_ms, end_src FROM life WHERE eid=?").bind(e.id).first<{ end_ms: number | null; end_src: string | null }>();
  if (l && l.end_src === "phones" && Number(l.end_ms) > 0 && Number(l.end_ms) <= now) return Number(l.end_ms);
  const s = await schedule(env, e);
  if (!(s.cfg.startMode === "manual" && (s.st?.goRound ?? null) === null)) {
    if (s.st && s.st.stopRound != null && now >= roundMs(s.st.stopRound)) return roundMs(s.st.stopRound);
    const byPrizes = await prizesEndMs(env, e, s);
    if (byPrizes !== null && now >= byPrizes) return byPrizes;
  }
  const bound = await endBoundMs(env, e);
  return now >= bound ? bound : null;
}

/**
 * The end the 20-hour automatic-deletion clock counts from (deletion margin, 3 Nov 2026): the EARLIER of the stored end and the game's real end (`realEndMs`). Until phones confirm the end,
 * the stored end is the scheduled one (in Host mode the latest press plus an hour), so a game that really ended early (every prize awarded, or the organizer's Stop) was wiped about an hour
 * later than "20 hours after it ended", which leaves no room for a late scheduler inside the promised 24 hours. A game still being played has no real end yet, so it keeps the stored end.
 * Only the deletion clock uses this; the report timing keeps the stored end.
 */
export async function deleteClockEndMs(env: Env, e: any, storedEndMs: number, now: number): Promise<number> {
  const real = await realEndMs(env, e, now);
  return real === null ? storedEndMs : Math.min(storedEndMs, real);
}

/** When this game's guest data will be (or was) auto-deleted: 20 hours after it ended, after it was cancelled, or, for a game nobody paid for, after it was meant to end. Follows the newest schedule. */
export async function erasureOf(env: Env, e: any, now = Date.now()): Promise<number> {
  if (e.cancelled_ms) return personalDeleteAt(e.cancelled_ms);
  if (e.pack !== 0) { const l = await env.DB.prepare("SELECT end_ms, end_src FROM life WHERE eid=?").bind(e.id).first<{ end_ms: number; end_src: string }>(); if (l && l.end_src === "phones") return personalDeleteAt(l.end_ms); }
  const bound = await endBoundMs(env, e);
  return personalDeleteAt(e.pack !== 0 ? await deleteClockEndMs(env, e, bound, now) : bound); // a game nobody paid for never ran: it keeps the scheduled end
}

// ------------------------------------------------------------------------------------------------ winners record
const lineLabel = (cfg: EngagementCfg, key: PatternKey, ordinal: number) => (linesFor(cfg.rewards, key).length > 1 ? ord(ordinal) + " " : "") + houseLabel(key);

/** Called when the organizer's console publishes results: the winners record gets one row per winning seat (never a name or a number). */
export async function recordWinners(env: Env, e: any, eid: string, results: { pattern: string; ordinal?: number; round?: number; idx: number; pids: string[] }[], now: number, src = "console", strict = false): Promise<void> {
  try {
    const sch = await schedule(env, e);
    for (const x of results) {
      const round = x.round ?? 1, ordinal = x.ordinal ?? 1;
      let at: number | null;
      if (x.pattern === "lucky") { const b = sch.cfg.breaks.filter((k) => k.kind === "lucky")[ordinal - 1]; const r = b ? luckyRound(sch.st, sch.start, sch.stride, sch.cfg.breaks, b) : null; at = r === null ? null : roundMs(r); }
      else at = await callTimeMs(env, e, round, x.idx, sch);
      const seats = x.pids.slice(0, 100).map(seatOfPid).filter((s): s is number => s !== null);
      await keepWinnerEvidence(env, eid, seats); // when each winner checked in, kept with the winners record
      for (const seat of seats) await env.DB.prepare("INSERT INTO winner(eid,round,pattern,ordinal,seat,idx,at_ms,src) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(eid,round,pattern,ordinal,seat) DO UPDATE SET idx=excluded.idx, at_ms=excluded.at_ms, src=excluded.src").bind(eid, round, x.pattern, ordinal, seat, x.idx, at, src).run();
      // a later result for the same prize replaces an earlier one: seats that no longer win it are removed
      const keep = seats.length ? seats.map(() => "?").join(",") : "-1";
      await env.DB.prepare(`DELETE FROM winner WHERE eid=? AND round=? AND pattern=? AND ordinal=? AND src=? AND seat NOT IN (${keep})`).bind(eid, round, x.pattern, ordinal, src, ...seats).run();
    }
    // a person who no longer wins any prize keeps no check-in evidence: it goes with everyone else's within 24 hours
    const still = new Set(((await env.DB.prepare("SELECT DISTINCT seat FROM winner WHERE eid=?").bind(eid).all<{ seat: number }>()).results ?? []).map((r) => Number(r.seat)));
    const evid = (await env.DB.prepare("SELECT k FROM kv WHERE k >= ? AND k < ?").bind(`wev/${eid}/`, prefixEnd(`wev/${eid}/`)).all<{ k: string }>()).results ?? [];
    for (const r of evid) if (!still.has(Number(r.k.split("/")[2]))) await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(r.k).run();
  } catch (err) { if (strict && transientDb(err)) throw err; /* the winners record is best effort here: phones report their own wins too; strict (the phones' vote) lets a passing database hiccup out so the vote is not marked settled over a missing record */ }
}

/** A phone reporting a win of its own (so a game without an open console still has a winners record). Console-checked results always win over these. */
export async function acceptWon(_env: Env, _e: any, _eid: string, _b: any, _now: number, jsonFn: (o: unknown, s?: number) => Response, _spend: (env: Env, now: number, n?: number) => Promise<boolean>): Promise<Response> {
  return jsonFn({ ok: true, stored: 0 }); // kept so phones that still have the older page open get a clean answer; a phone's own word about a win is no longer recorded: results come only from several phones agreeing (see winners.ts)
}

/** A phone saying "the game is over for me". Several different phones must say so, and not before the game could plausibly be over, so one person cannot trigger the report and the deletion. */
export async function acceptOver(env: Env, e: any, eid: string, b: any, now: number, jsonFn: (o: unknown, s?: number) => Response, spend: (env: Env, now: number, n?: number) => Promise<boolean>): Promise<Response> {
  const seat = typeof b?.pid === "string" ? seatOfPid(b.pid) : null;
  if (!b || seat === null) return jsonFn({ error: "Bad report." }, 400);
  const who = await env.DB.prepare("SELECT 1 AS x FROM participant WHERE eid=? AND pid=?").bind(eid, b.pid).first();
  if (!who) return jsonFn({ error: "Not a participant of this game." }, 403);
  if (!(await ticketDeviceOk(env, e, eid, b.pid, b.device))) return jsonFn({ error: "This ticket belongs to another phone.", code: "other-phone" }, 403); // the participant id is public: only the phone that holds the ticket can say the game is over
  const earliest = roundMs(e.start_round + GRACE_ROUNDS) + 20 * e.call_seconds * 1000; // no game ends before 20 numbers
  if (now < earliest) return jsonFn({ ok: true, counted: false });
  if (await env.DB.prepare("SELECT 1 AS x FROM overvote WHERE eid=? AND seat=?").bind(eid, seat).first()) return jsonFn({ ok: true, counted: true }); // F-03: this phone already said it: a repeat costs nothing (a read) and cannot use up the shared daily write allowance
  if (!(await spend(env, now, 1))) return jsonFn({ error: "Busy day. Please try again after midnight UTC." }, 503);
  await env.DB.prepare("INSERT OR IGNORE INTO overvote(eid,seat,at_ms) VALUES(?,?,?)").bind(eid, seat, now).run();
  const votes = (await env.DB.prepare("SELECT COUNT(*) AS c FROM overvote WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 0;
  const people = (await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 1;
  if (votes >= Math.min(3, Math.max(1, Math.ceil(people / 2)))) {
    const bound = await endBoundMs(env, e);
    if (bound <= now) return jsonFn({ ok: true, counted: true }); // the scheduled end has already passed (and may already have been shown): a late vote never moves it
    const end = Math.min(now, bound);
    await env.DB.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES(?,?,'phones') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms, end_src='phones' WHERE life.end_src<>'phones' AND life.purged_ms IS NULL").bind(eid, end).run();
  }
  return jsonFn({ ok: true, counted: true });
}

// ------------------------------------------------------------------------------------------------ deletion
/** True when the game is over (or cancelled), so nobody new is expected. A delete made by hand before that leaves the game unmarked,
 *  so the automatic deletion still runs for whoever registers afterwards. */
async function gameIsOver(env: Env, eid: string, now: number): Promise<boolean> {
  const e = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(eid).first<any>();
  if (!e || e.cancelled_ms) return true;
  return now >= roundMs(e.start_round) && ((await realEndMs(env as any, e, now)) !== null || now >= (await endBoundMs(env, e)));
}
/** Deletes every participant's name, number, seat, invite record, ticket link and working copy of the report, and crypto-shreds the participants' personal part of the audit log (unless the owner set a legal hold). The winners record, the prize hand-over record, the organizer's details and the engagement itself stay. */
export async function erasePersonal(env: Env, eid: string, now: number, by: string, notice?: { didNotStart: boolean }): Promise<void> {
  const over = (by !== "organizer" && by !== "email") || (await gameIsOver(env, eid, now)); // the job's own routes run only when the game is over
  await env.DB.batch([
    env.DB.prepare("DELETE FROM claim WHERE eid=?").bind(eid), env.DB.prepare("UPDATE v2_claim_review SET reason=NULL WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM bogey WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM settled WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM rvote WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM rcand WHERE eid=?").bind(eid),
    env.DB.prepare("DELETE FROM participant WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM consent_log WHERE kind='K4' AND ref=?").bind(eid), env.DB.prepare("DELETE FROM seat WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM person WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM waiting WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM overvote WHERE eid=?").bind(eid), env.DB.prepare("DELETE FROM data_request WHERE eid=?").bind(eid), // players' data requests (rights.ts) go with the people they are about
    env.DB.prepare("DELETE FROM kv WHERE k=? OR k=? OR k=? OR k=? OR (k >= ? AND k < ?) OR k=? OR k=?").bind(`seats-base/${eid}`, `rpt/${eid}`, `rptopen/${eid}`, `rptremind/${eid}`, `rptc/${eid}/`, prefixEnd(`rptc/${eid}/`), `seats-blk/${eid}`, `rptsend/${eid}`),
    env.DB.prepare("DELETE FROM kv WHERE (k >= ? AND k < ?) OR (k >= ? AND k < ?) OR (k >= ? AND k < ?) OR (k >= ? AND k < ?) OR (k >= ? AND k < ?) OR (k >= ? AND k < ?)").bind(`present/${eid}/`, prefixEnd(`present/${eid}/`), `ckfail/${eid}/`, prefixEnd(`ckfail/${eid}/`), `idx/${eid}/`, prefixEnd(`idx/${eid}/`), `email/${eid}/`, prefixEnd(`email/${eid}/`), `emailmiss/${eid}/`, prefixEnd(`emailmiss/${eid}/`), `idmiss/${eid}/`, prefixEnd(`idmiss/${eid}/`)), // the check-in records of every participant go with their data (the winners' evidence, wev/, stays with the winners record for 365 days)
    env.DB.prepare(eraseCohostsSql).bind(eid), // the game's Co-hosts: name, mobile number and key go with the participants' data
    ...(over ? [env.DB.prepare("INSERT INTO life(eid,end_ms,end_src,purged_ms,report_state) VALUES(?,?, 'purge', ?, ?) ON CONFLICT(eid) DO UPDATE SET purged_ms=?, report_state=COALESCE(life.report_state, ?)").bind(eid, now, now, by, now, by)] : []),
    ...(notice ? [noticeStatement(env.DB, eid, now, notice.didNotStart)] : []), // "the deletion e-mail is owed" (deletion.ts)
  ]);
  await shredParticipantAudit(env as any, eid, now); // best effort inside: a held engagement keeps its log until the hold is lifted, then the tick shreds it
  if (by !== "retention" && by !== "test-purge") await recordErasure(env, eid, now, by); // the log says when and how; the 365-day removal closes the log itself
}
/** Everything about an engagement, at the end of its 365 days (or for a draft nobody published). */
export async function eraseEverything(env: Env, id: string, now = Date.now()): Promise<void> {
  if (!(await closeAuditFor(env as any, id, now))) return; // a legal hold: nothing of this engagement is deleted until it is lifted
  try { if ((await env.DB.prepare("SELECT pack FROM engagement WHERE id=?").bind(id).first<{ pack: number }>())?.pack === 0) await restoreCreditUses(env.DB, id, now); } catch { /* credit stays where it is; the next try repeats */ } // credit applied to a game that is forgotten goes back to the account
  await erasePersonal(env, id, now, "retention");
  await deleteEngagementRows(env, id);
}
/** TEST-mode clean-up (test-data.ts): everything about an engagement, EXCEPT the append-only internal audit log and its certificates, and without a legal-hold check (test data is never held). */
export async function purgeTestEngagement(env: Env, id: string, now = Date.now()): Promise<void> {
  await erasePersonal(env, id, now, "test-purge");
  await deleteEngagementRows(env, id);
  try { await env.DB.prepare("DELETE FROM game_record WHERE eid=?").bind(id).run(); } catch { /* no record table yet */ } // a purged TEST game leaves no settings record (real games keep theirs for ever)
}
async function deleteEngagementRows(env: Env, id: string): Promise<void> {
  // Housie 1.17.22 (WO-29, D-23 with D-15; console bridge build 3): the console's Host and Co-host rows of this game (with their sealed e-mail addresses),
  // its unopened hand-off links and its invitation counter go with the game, and every key they made stops. This runs FIRST and is not caught:
  // if it fails, the game's own rows stay too, so the next run of the same delete tries again and no role row is left behind without its game.
  await eraseRoles(consoleAdapter(), env, id);
  { const eg = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(id).first<any>(); if (eg) await keepGameRecord(env.DB, eg, Date.now()); } // the settings of the game are kept for ever (no personal data in them): written one last time before the game's own rows go
  await keepLegalParty(env.DB, id, Date.now()); // the law keeps payments, invoices, the organizer's invoice details and who paid, for ever: copy them out before the game's own rows go
  await env.DB.batch([
    env.DB.prepare("DELETE FROM winner WHERE eid=?").bind(id), env.DB.prepare("DELETE FROM kv WHERE k >= ? AND k < ?").bind(`wev/${id}/`, prefixEnd(`wev/${id}/`)), env.DB.prepare("DELETE FROM prize WHERE eid=?").bind(id), env.DB.prepare("DELETE FROM life WHERE eid=?").bind(id), env.DB.prepare("DELETE FROM data_request WHERE eid=?").bind(id), env.DB.prepare("DELETE FROM ctl_request WHERE eid=?").bind(id),
    env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`control/${id}.json`), env.DB.prepare("DELETE FROM kv WHERE k=? OR k=? OR k=? OR k=? OR k=?").bind(`glog/${id}`, `ctlby/${id}`, `chg/${id}`, `claimlate/${id}`, `claimlaten/${id}`), env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`rptsalt/${id}`), env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`contact/${id}`), env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`mailowed/${id}`), env.DB.prepare("DELETE FROM kv WHERE k IN (?,?,?,?,?)").bind(`pub/${id}`, `lockmail/${id}`, `remind/${id}`, `ann/${id}`, `paidby/${id}`),
    env.DB.prepare("DELETE FROM organizer_key WHERE eid=? AND kind='cohost'").bind(id), env.DB.prepare("DELETE FROM shred WHERE eid=?").bind(id), env.DB.prepare("DELETE FROM eng_key WHERE eid=?").bind(id), env.DB.prepare("DELETE FROM audit_pii WHERE eid=?").bind(id), // erasePersonal above wrote a fresh shred marker
    env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`cv/${id}`), // the claim-signal counter (a version number: no name, but the game is forgotten, so it goes too)
    env.DB.prepare("DELETE FROM engagement WHERE id=?").bind(id),
  ]);
  try { await env.DB.prepare("DELETE FROM presence WHERE eid=?").bind(id).run(); } catch { /* the table is made by the first "phones listening" report: a game without one has nothing to delete */ }
}

// ------------------------------------------------------------------------------------------------ the report
interface RptState { agg: Agg; inv: Record<number, number>; stage: "prep" | "send" | "done"; next: number; total: number; chunks: number; sentParts: number; tl: { callNo: number; atMs: number; present: number; late: number }[]; started: number }

const attach = (name: string, bytes: Uint8Array) => ({ filename: name, content: bytes });

/** One bounded step of the report. Returns true when the whole report has been sent. */
async function reportStep(env: LifeEnv, e: any, life: { end_ms: number }, now: number): Promise<boolean> {
  const eid = e.id as string, stKey = `rpt/${eid}`;
  const contact = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`contact/${eid}`).first<{ v: string }>();
  const email = contact ? (JSON.parse(contact.v).email as string) : null;
  if (!email) { await env.DB.prepare("UPDATE life SET report_state='no-email' WHERE eid=?").bind(eid).run(); await noteReportState(env, eid, "no-email", null); return true; }
  const sch = await schedule(env, e);
  let st: RptState = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(stKey).first<{ v: string }>())?.v ?? "null") ?? { stage: "prep", next: 0, total: (await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>())!.c, chunks: 0, sentParts: 0, started: now, tl: [], agg: emptyAgg(), inv: {} };
  const save = () => env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(stKey, JSON.stringify(st)).run();
  const ckey = (i: number) => `rptc/${eid}/${i}`;

  if (st.stage === "prep") {
    if (!st.tl.length) { // the call numbers at which we count people present
      const nums = [0, 10, 20, 30, 40, 50, 60, 70, 80, 89];
      for (const callNo of nums) st.tl.push({ callNo, atMs: (await callTimeMs(env, e, 1, callNo, sch)) ?? 0, present: 0, late: 0 });
    }
    if (st.next < st.total) {
      const rows = (await env.DB.prepare("SELECT p.pid AS pid, p.pii AS pii, p.joined_ms AS joined_ms, s.seq AS seq, COALESCE(s.jr,0) AS jr, s.role AS role, s.inv AS inv, s.dev AS dev, s.src AS src, pe.inviter AS via, pe.approved_by AS appr, pe.removed_ms AS rmv FROM participant p LEFT JOIN seat s ON s.eid=p.eid AND s.pid=p.pid LEFT JOIN person pe ON pe.eid=p.eid AND pe.ph=p.phone_hash WHERE p.eid=? ORDER BY COALESCE(s.seq, 1000000), p.pid LIMIT ? OFFSET ?").bind(eid, CHUNK, st.next).all<any>()).results ?? [];
      const people: ReportPerson[] = [];
      const keyLabels = new Map<string, string>(); // who is "Host Asha" / "Co-host Ravi" in the who-invited-whom tree
      for (const k of (await env.DB.prepare("SELECT substr(hash,1,7) AS h, kind, label FROM organizer_key WHERE org=? AND kind IN ('host','cohost')").bind(e.org).all<any>()).results ?? []) keyLabels.set((k.kind === "host" ? "h:" : "c:") + k.h, `${k.kind === "host" ? "Host" : "Co-host"}${k.label ? " " + k.label : ""}`);
      const labelOf = (id: string | null | undefined): string | null => (!id ? null : id === "o" ? "Organizer" : id.startsWith("s:") ? null : keyLabels.get(id) ?? (id.startsWith("h:") ? "Host" : "Co-host"));
      for (const r of rows) {
        const o = await openPii(env, r.pii);
        const joined = r.seq === null || r.dev !== null;
        people.push({ seat: r.seq ?? null, name: o?.name ?? null, phone: o?.phone ?? null, joinedMs: r.joined_ms ?? null, late: r.jr > 0, role: r.role ?? null, invitedBy: r.inv ?? null, onRoster: r.src === "roster" || r.src === "reuse" || r.src === "list", joined, via: labelOf(r.via), admittedBy: r.appr ? labelOf(r.appr) : null, removed: !!r.rmv });
        if (joined) for (const t of st.tl) if ((r.joined_ms ?? 0) <= t.atMs) { t.present++; if (r.jr > 0) t.late++; }
        const g = st.agg; // totals for the summary, kept as we go so a big game's summary needs no second look at the people
        if (joined) { g.joined++; if (r.jr > 0) g.late++; else { g.joinedInTime++; if (r.joined_ms && (g.firstJoinMs === null || r.joined_ms < g.firstJoinMs)) g.firstJoinMs = r.joined_ms; } }
        if (r.src === "roster" || r.src === "reuse") { g.onRoster++; if (!joined) g.notJoined++; }
        if (r.inv) { g.viaInvite++; st.inv[r.inv] = (st.inv[r.inv] ?? 0) + 1; }
        if (r.role) g.roles++;
      }
      await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(ckey(st.chunks), await sealText(env, JSON.stringify(people))).run();
      st.chunks++; st.next += rows.length;
      { const ks = Object.entries(st.inv); st.agg.inviters = ks.length; const top = ks.sort((x, y) => y[1] - x[1])[0]; st.agg.topInviter = top ? [Number(top[0]), top[1]] : null; }
      if (!rows.length) st.next = st.total; // the list shrank: nothing more to read
      await save();
      return false;
    }
    st.stage = "send"; await save();
  }

  if (st.stage === "send") {
    // The PDF is not made here: the e-mail carries a link, the organizer's own browser fetches the data in small pieces and lays the PDF out on their device.
    const cfg = sch.cfg, endMs = life.end_ms, first = roundMs(sch.start);
    const base = await baseData(env, e, cfg, sch, st, email, now, endMs, first);
    await saveGameLog(env, d1kv(env), e, cfg, now, { endMs, endReason: base.endReason, numbersCalled: base.numbersCalled, firstNumberMs: base.firstNumberMs }); // the game log is kept when the game ends: it survives the 20-hour deletion of the players' details
    const link = await reportLink(env, eid);
    const log = await readSavedGameLog(env, eid) ?? await buildGameLog(env, d1kv(env), e, cfg, now, { endMs, endReason: base.endReason, numbersCalled: base.numbersCalled, firstNumberMs: base.firstNumberMs });
    const bm = brandedReportMail({ log, gameName: cfg.name || eid, brand: cfg.brand ?? null, origin: (env as any).PUBLIC_ORIGIN ?? BRAND.defaultOrigin, link, keptUntilMs: reportLinkUntil(endMs), deleteAtMs: base.personalDeleteAtMs, organizerEmail: email, rehearsal: e.rehearsal_of ? e.run_no : null, dataNotes: dataNotesOf(bodyFor(eid, base, link)) });
    // Claim before sending, so two ticks running at the same moment cannot both mail the report. The claim lapses after 10 minutes (a tick that died half way is retried).
    const claim = await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE CAST(kv.v AS INTEGER) <= ?").bind(`rptsend/${eid}`, String(now), now - 600_000).run();
    if (!(claim.meta?.changes ?? 0)) return false;
    const release = () => env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`rptsend/${eid}`).run();
    let ok = false;
    try { ok = await sendReportMail(env, email, bm.subject, bm.text, [], bm.html); } catch (err) { await release(); throw err; }
    if (!ok) { await release(); return false; } // nothing went out: try again at the next call
    await mailReportToHosts(env, e, email, bm); // REG-S1347: the Hosts get the same report in the same step (never a Co-host)
    await noteReportSent(env, eid, now);
    st.stage = "done"; await save(); return true;
  }
  return st.stage === "done";
}

/**
 * REG-S1347 (audit 2026-12-23): the end-of-game report goes to the Organizer AND the Hosts, all at once, never to a Co-host.
 * Why: the Hosts run the game with the Organizer and need the same report before the participants' details are deleted. Only the Organizer and Hosts have an
 * e-mail address on file (ai-facts.ts fact 10); Co-hosts have none, so they can never be sent it. Each address gets it once (the Organizer's address is skipped if a Host has the same one).
 * A Host's copy is a courtesy: if one fails, the Organizer's report still counts as sent (the Organizer's mail is what the retry waits for).
 */
async function mailReportToHosts(env: Env, e: any, organizerEmail: string, bm: { subject: string; text: string; html: string }): Promise<number> {
  let sent = 0;
  try {
    const seen = new Set<string>([String(organizerEmail ?? "").trim().toLowerCase()]);
    for (const h of (await teamEmails(env as unknown as PayEnv, e.org ?? null, e.id)).hosts) {
      const to = String(h ?? "").trim().toLowerCase();
      if (!to || seen.has(to)) continue;
      seen.add(to);
      try { if (await sendReportMail(env, to, bm.subject, bm.text, [], bm.html)) sent++; } catch { /* one Host's copy failing does not stop the others */ }
    }
  } catch { /* no Host address could be read: the Organizer's report has gone out */ }
  return sent;
}

/** The "what happens to the data" and law paragraphs of the report e-mail (kept word for word from the plain e-mail: they are part of what we promise). */
const dataNotesOf = (body: string): string[] => { const l = body.split(String.fromCharCode(10)); const a = l.findIndex((x) => x.startsWith("What happens to the data")); const z = l.findIndex((x) => x.startsWith("Sent on ")); return a >= 0 ? l.slice(a, z > a ? z : undefined) : []; };
const bodyFor = (eid: string, d: ReportData, link: string) => [
  `Hello,`, ``,
  `Your game ${eid} has ended. Your complete report is ready: when the game started, how many people took part at each stage, every prize and who won it, the invite tree, all statistics, and the name and mobile number of every participant.`, ``,
  `${calledLine(d.numbersCalled)}.`, ``,
  `Open it here (the PDF is built on your own computer or phone, so this link is all that is sent):`,
  link, ``,
  `The link works until ${istFull(reportLinkUntil(d.endMs))}; the participants' details are permanently deleted at ${istFull(d.personalDeleteAtMs)}, as promised. Details of winners are the exception: they are kept 365 days. Please open it and save the PDF before then: it is the only copy of this data once the stored copy is deleted. You can share the link with your co-host; anyone who has it can read the report, so share it carefully. Winners confirm the name and mobile number their prize goes to on their own phone; the report shows what they confirmed, whether they changed anything, and whether you have handed the prize over, so open it again after you have ticked "Prize given" in your console.`, ``,
  `What happens to the data:`,
  `- By ${istFull(d.personalDeleteAtMs)} (within 24 hours of the game ending) every participant's name, mobile number, ticket, join record and invite record is permanently deleted from the system. Details of winners are the exception: they are kept 365 days.`,
  `- For 365 days only these are kept: the organizer, host and co-host details, the log of what your AI assistant did, and the winners record (which prize, which round, what time, which ticket, and the name and mobile number each winner confirmed so the prize can be handed over, with whether it was given).`,
  `- Everything about this game is permanently deleted at 00:00 hours IST on ${istDate(d.fullDeleteAtMs)} (the end of the 365th day). Billing data is kept for audit and tax reasons.`,
  ``,
  d.winnerFixed === false ? ORGANIZER_SAY_TEXT : `The winners were worked out by the software from the public numbers and accepted only when several different phones agreed. You cannot choose or change a winner or a number, and neither can the service.`, ``,
  `You can have everything deleted sooner: press Delete in your console, ask your AI assistant to request it (you confirm in your console), or reply to this e-mail from your registered address.`, ``,
  `Corporate Housie (Tambola) is built to follow India's DPDP Act, the EU and UK GDPR and US privacy laws (including CCPA / CPRA): only what is needed to run your game is collected, it is protected with encryption, kept for the shortest time possible, never sold, and every request to see, correct or delete data is honoured.`, ``,
  `Sent on ${istFull(d.sentAtMs)} to ${d.organizerEmail}.`,
].join("\n");

/** The report's link carries a key that only this engagement can have (derived from a server secret): whoever holds the link can open the report until the personal data is deleted. */
async function reportKey(env: LifeEnv, eid: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(`report|${env.DATA_KEY ?? env.ORGANIZER_SECRET ?? "unset"}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const salt = (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`rptsalt/${eid}`).first<{ v: string }>())?.v ?? ""; // the organizer can replace the link: a new salt makes every older link useless
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(salt ? `${eid}|${salt}` : eid))), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
export async function reportLink(env: LifeEnv, eid: string): Promise<string> {
  return `${((env as any).PUBLIC_ORIGIN ?? "https://housie.corporatetambola.com").replace(/\/$/, "")}/report.html?e=${encodeURIComponent(eid)}&k=${await reportKey(env, eid)}`;
}
/** What the report page asks for: `base` (everything except the people) and `people` (250 at a time). Valid only with the engagement's key, and only while the personal data still exists. */
export async function reportApi(env: LifeEnv, eid: string, url: URL, now = Date.now()): Promise<Response> {
  if ((url.searchParams.get("k") ?? "") !== (await reportKey(env, eid))) return json({ error: "This report link is not valid." }, 403);
  const e = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(eid).first<any>();
  const life = await env.DB.prepare("SELECT * FROM life WHERE eid=?").bind(eid).first<any>();
  const st: RptState | null = JSON.parse((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`rpt/${eid}`).first<{ v: string }>())?.v ?? "null");
  if (!e || !life || !st || (st.stage !== "send" && st.stage !== "done") || now >= reportLinkUntil(life.end_ms)) return json({ error: "This report is not ready, or the link has closed and the participants' details are being or have been deleted (that happens within 24 hours of the game ending, as promised). Details of winners are the exception: they are kept 365 days.", code: "gone" }, 404);
  await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`rptopen/${eid}`, String(now)).run();
  const part = url.searchParams.get("part");
  if (part === "people") {
    const i = Number(url.searchParams.get("i"));
    if (!Number.isInteger(i) || i < 0 || i >= st.chunks) return json({ people: [] });
    const t = await openText(env, (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`rptc/${eid}/${i}`).first<{ v: string }>())?.v);
    return json({ people: t ? (JSON.parse(t) as ReportPerson[]) : [] });
  }
  const sch = await schedule(env, e);
  const contact = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`contact/${eid}`).first<{ v: string }>();
  const email = contact ? (JSON.parse(contact.v).email as string) : "";
  const base = await baseData(env, e, sch.cfg, sch, st, email, now, life.end_ms, roundMs(sch.start));
  return json({ base, totalPeople: st.total, chunks: st.chunks, chunkSize: CHUNK, partSize: PART });
}

async function attachNames(_env: LifeEnv, _d: ReportData, _people: ReportPerson[]) { /* names are already inside the sealed chunks */ }

/** How the game ended, in the words every report uses: whether it was held back, how many numbers were really called and the plain end sentence. `wrows` = the winner rows, when the caller already has them. */
async function endFactsOf(env: LifeEnv, e: any, cfg: EngagementCfg, sch: Awaited<ReturnType<typeof schedule>>, endMs: number, wrows?: any[]): Promise<{ held: boolean; endReason: string; numbersCalled: number }> {
  const rows = wrows ?? (await env.DB.prepare("SELECT round, idx FROM winner WHERE eid=?").bind(e.id).all<any>()).results ?? [];
  const held = e.pack === 0;
  const early = !held && endMs < (await endBoundMs(env, e)) - 5 * 60_000;
  // How many numbers were really called in the last round: counted on the clock the phones used (pauses, breaks and the organizer's presses applied), never assumed to be 90.
  let called = 0;
  if (!held) for (let k = 0; k < 90; k++) { const r = callRoundR(sch.st, sch.start, sch.stride, cfg.breaks, cfg.rounds, k); if (r === null || !Number.isFinite(r) || roundMs(r) > endMs) break; called = k + 1; }
  const won = Math.max(0, ...rows.filter((w: any) => (w.round ?? 1) === cfg.rounds).map((w: any) => (w.idx ?? -1) + 1));
  const numbersCalled = held ? 0 : Math.min(90, Math.max(called, won));
  const stoppedByOrganizer = !!sch.st && sch.st.stopRound !== null && roundMs(sch.st.stopRound) <= endMs + 60_000;
  const endReason = held ? "The game did not start." : numbersCalled >= 90 && !stoppedByOrganizer ? "All 90 numbers were called." : stoppedByOrganizer ? `The organizer ended the game after ${numbersCalled} numbers.` : early ? `All prizes were awarded after ${numbersCalled} numbers.` : `The game ended after ${numbersCalled} numbers.`;
  return { held, endReason, numbersCalled };
}
/** The game log is saved once the game has ended, on its own: it does not wait for the report e-mail (which is skipped when the organizer has no address on file, can wait several passes, or can fail to send). The report pass still refreshes it. */
async function saveEndLog(env: LifeEnv, e: any, endMs: number, now: number): Promise<void> {
  try {
    if (await readSavedGameLog(env, e.id)) return;
    const cfg = cfgOfRow(e), sch = await schedule(env, e), f = await endFactsOf(env, e, cfg, sch, endMs);
    await saveGameLog(env, d1kv(env), e, cfg, now, { endMs, endReason: f.endReason, numbersCalled: f.numbersCalled, firstNumberMs: roundMs(sch.start) });
  } catch { /* the report pass writes it again at its next step */ }
}
async function baseData(env: LifeEnv, e: any, cfg: EngagementCfg, sch: Awaited<ReturnType<typeof schedule>>, st: RptState, email: string, sentAt: number, endMs: number, first: number): Promise<ReportData> {
  const eid = e.id as string;
  const wrows = (await env.DB.prepare("SELECT round, pattern, ordinal, seat, idx, at_ms, src FROM winner WHERE eid=? ORDER BY round, pattern, ordinal, seat").bind(eid).all<any>()).results ?? [];
  const seatInfo = new Map<number, { name: string | null; phone: string | null; role: string | null }>();
  for (const sNo of new Set(wrows.map((w: any) => w.seat as number))) {
    const r = await env.DB.prepare("SELECT p.pii AS pii, s.role AS role FROM seat s JOIN participant p ON p.eid=s.eid AND p.pid=s.pid WHERE s.eid=? AND s.seq=?").bind(eid, sNo).first<{ pii: string | null; role: string | null }>();
    const o = await openPii(env, r?.pii); seatInfo.set(sNo, { name: o?.name ?? null, phone: o?.phone ?? null, role: r?.role ?? null });
  }
  const prow = new Map<string, any>();
  for (const r of (await env.DB.prepare("SELECT round, pattern, ordinal, seat, pii, orig, trail, confirmed_ms, given_ms FROM prize WHERE eid=?").bind(eid).all<any>()).results ?? []) prow.set(`${r.round}|${r.pattern}|${r.ordinal}|${r.seat}`, r);
  const pinfo = new Map<string, { name: string | null; phone: string | null; empId: string | null; confirmed: boolean; changedFrom: string | null; given: string | null }>();
  for (const [k, r] of prow) {
    const cur = await openPii(env, r.pii), orig = await openPii(env, r.orig);
    let trail: any[] = []; try { trail = JSON.parse((await openText(env, r.trail)) ?? "[]"); } catch { /* none */ }
    pinfo.set(k, { name: cur?.name ?? null, phone: cur?.phone ?? null, empId: cur?.empId ?? null, confirmed: !!r.confirmed_ms, changedFrom: trail.length ? `joined as ${orig?.name || "?"}, ${orig?.phone || "?"}` : null, given: r.given_ms ? istDate(r.given_ms) : null });
  }
  // MED-2 (WO-11, Housie 1.17.21): in an ID game the kept prize record holds the ID only (D-25). The report prints the ID where it printed the name, and no number;
  // a winner of an ID game who has no ID on record is shown by ticket number only. Every other game is unchanged.
  const idGameReport = cfg.verify === "id";
  const winnerOf = (w: any): ReportWinner => { const i = seatInfo.get(w.seat), pz = pinfo.get(`${w.round}|${w.pattern}|${w.ordinal}|${w.seat}`); if (idGameReport) return { seat: w.seat, name: pz?.empId || null, phone: null, role: i?.role ?? null, verified: w.src === "console" || w.src === "phones", callNo: w.idx === null ? null : w.idx + 1, atMs: w.at_ms, confirmed: pz?.confirmed ?? false, changedFrom: null, given: pz?.given ?? null }; return { seat: w.seat, name: pz?.name ?? i?.name ?? null, phone: pz?.phone ?? i?.phone ?? null, role: i?.role ?? null, verified: w.src === "console" || w.src === "phones", callNo: w.idx === null ? null : w.idx + 1, atMs: w.at_ms, confirmed: pz?.confirmed ?? false, changedFrom: pz?.changedFrom ?? null, given: pz?.given ?? null }; };
  const prizes: ReportPrize[] = [];
  for (let round = 1; round <= cfg.rounds; round++) for (const key of keysInPlay(cfg.rewards)) for (const line of linesFor(cfg.rewards, key)) prizes.push({ round, label: lineLabel(cfg, key, line.ordinal), text: line.text, winners: wrows.filter((w: any) => w.round === round && w.pattern === key && w.ordinal === line.ordinal).map(winnerOf) });
  const lucky = cfg.breaks.filter((b) => b.kind === "lucky").map((b, i) => ({ title: b.title, winners: wrows.filter((w: any) => w.pattern === "lucky" && w.ordinal === i + 1).map(winnerOf) }));
  // Work out how the game ended FIRST, so the log inside the report does not say a played game "did not start" with 0 numbers.
  const { held, endReason, numbersCalled } = await endFactsOf(env, e, cfg, sch, endMs, wrows);
  let logForPdf: ReportData["log"];
  let takenClaims: string[] = []; // claims that came in time but after the prize was already awarded: said in the owner's words in the report
  try { const gl = await buildGameLog(env, d1kv(env), e, cfg, endMs, { endMs, endReason, numbersCalled, firstNumberMs: held ? null : first }); logForPdf = { ties: gl.ties, people: gl.people, firstNumberMs: gl.firstNumberMs, endedAtMs: gl.endedAtMs, numbersCalled: gl.numbersCalled, claims: gl.claims, claimsMore: gl.claimsMore, prizes: gl.prizes, pauses: gl.pauses, changes: gl.changes }; takenClaims = gl.claims.filter((c) => c.outcome === "prize taken").map((c) => `Ticket ${c.ticket} claimed ${c.prize}. Prize already taken: this claim came at number ${c.afterNumber}, after the prize was already awarded at number ${c.takenAtNumber}.`).slice(0, 60); } catch { /* the report is still sent */ }
  return {
    winnerFixed: owner28On(e), // the report words follow the rules this game was made under
    engagementId: eid, organizerEmail: email, sentAtMs: sentAt, scheduledMs: roundMs(e.start_round), firstNumberMs: first, endMs, wasHeld: held,
    endReason,
    rounds: cfg.rounds, takenClaims, ...(logForPdf ? { log: logForPdf } : {}), callSeconds: e.call_seconds, hostCalled: cfg.callMode === "host", ticketsPerPerson: cfg.tickets, cap: e.cap, inviteOnly: !!e.closed, numbersCalled,
    agg: st.agg, people: [], prizes, lucky, timeline: st.tl, breaks: cfg.breaks.map((b) => ({ after: b.after, kind: b.kind, title: b.title })),
    personalDeleteAtMs: personalDeleteAt(endMs), fullDeleteAtMs: fullDeleteAt(endMs),
    ...(cfg.brand ? { brand: { name: cfg.brand.name, color: cfg.brand.color, ...(cfg.brand.logo ? { logo: cfg.brand.logo } : {}) } } : {}),
  };
}

/** Six hours before the report link closes: if it has not been opened yet, one reminder. */
async function remindReport(env: LifeEnv, e: any, life: any, now: number) {
  const eid = e.id as string;
  if (await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k IN (?,?)").bind(`rptopen/${eid}`, `rptremind/${eid}`).first()) return;
  const contact = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`contact/${eid}`).first<{ v: string }>();
  const email = contact ? (JSON.parse(contact.v).email as string) : null;
  const claim = await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`rptremind/${eid}`, String(now)).run(); // claim first: only the tick that wrote the flag sends
  if (!email || !(claim.meta?.changes ?? 0)) return;
  await sendReportMail(env, email, `Reminder: open your Corporate Housie (Tambola) report ${eid} before ${istFull(reportLinkUntil(life.end_ms))}`, `Hello,\n\nYour game ${eid} report has not been opened yet. The link closes at ${istFull(reportLinkUntil(life.end_ms))} and the participants' details are permanently deleted at ${istFull(personalDeleteAt(life.end_ms))}, and the report cannot be made after that. Details of winners are the exception: they are kept 365 days.\n\nOpen it here and save the PDF:\n${await reportLink(env, eid)}\n\nCorporate Housie (Tambola)`, []);
}

// ------------------------------------------------------------------------------------------------ games that did not start
/**
 * A game that was never paid for (so its first number was never called). Its guests' names and numbers, people lists, waiting requests, personal links and Co-host details are auto-deleted
 * 20 hours after its scheduled END (the same end estimate a played game uses), following the NEWEST schedule: a reschedule moves the clock. Organizer and Host data, payments and invoices stay.
 * A published game is then CLOSED (`unplayed_ms`): nobody can join or pay. Six hours before, the Organizer and Hosts get a heads-up (once per erasure time); right after, an "it did not start" mail.
 * A draft nobody published is auto-deleted the same way but is not "closed" (it is forgotten after 30 days as before). Safe to repeat.
 */
export async function unplayedPass(env: LifeEnv, now: number): Promise<number> {
  let purged = 0;
  const roundAtMs = (ms: number) => Math.floor((ms / 1000 - GENESIS) / 3) + 1;
  const rows = (await env.DB.prepare("SELECT e.* FROM engagement e LEFT JOIN life l ON l.eid=e.id WHERE e.pack IS 0 AND e.cancelled_ms IS NULL AND e.unplayed_ms IS NULL AND l.purged_ms IS NULL AND e.start_round <= ? ORDER BY e.start_round LIMIT 25").bind(roundAtMs(now - PURGE_AFTER_MS + UNPLAYED_WARN_MS)).all<any>()).results ?? [];
  for (const e of rows) {
    try {
      const purgeAt = personalDeleteAt(await endBoundMs(env, e));
      const published = !!(await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`pub/${e.id}`).first());
      if (published && now >= purgeAt - UNPLAYED_WARN_MS && now < purgeAt) { // one heads-up per erasure time (a reschedule is a new time, so it is a new heads-up)
        const flag = `unplayed-warn/${e.id}`, seen = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(flag).first<{ v: string }>();
        if (seen?.v !== String(purgeAt)) { const claim = await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE kv.v <> excluded.v").bind(flag, String(purgeAt)).run(); if (claim.meta?.changes ?? 0) await mailErasureHeadsUp(env as any, e, purgeAt, now); } // the write is the claim: a second tick changes nothing and sends nothing
      }
      if (now >= purgeAt && !(await isHeld(env.DB, e.id))) {
        await erasePersonal(env, e.id, now, "unplayed", published ? { didNotStart: true } : undefined);
        if (published) {
          await env.DB.prepare("UPDATE engagement SET unplayed_ms=? WHERE id=? AND unplayed_ms IS NULL AND pack=0").bind(now, e.id).run();
          if ((await env.DB.prepare("SELECT pack FROM engagement WHERE id=?").bind(e.id).first<{ pack: number }>())?.pack === 0) await restoreCreditUses(env.DB, e.id, now); // a game that never started and closed: credit applied to it comes back
          await env.DB.prepare("DELETE FROM kv WHERE k=? OR k=?").bind(`ann/${e.id}`, `unplayed-warn/${e.id}`).run();
          await mailDataDeleted(env as any, e, now, { didNotStart: true });
        }
        purged++;
      }
    } catch { /* this game is tried again at the next tick */ }
  }
  return purged;
}

// ------------------------------------------------------------------------------------------------ the scheduled tick
/** Runs the lifecycle for engagements that still hold personal data. Bounded: at most 25 engagements, one report step each. */
export async function lifecycleTick(env: LifeEnv, now: number): Promise<{ checked: number; reportSteps: number; reportsDone: number; purged: number }> {
  const out = { checked: 0, reportSteps: 0, reportsDone: 0, purged: 0 };
  // paid (or cancelled) games that still hold personal data: guests, people on a list, waiting requests. A game nobody paid for is the "did not start" pass below.
  // 25 games per call, taken round and round by start time (a cursor in kv): when more than 25 games hold personal data at once, no game waits behind the same 25 for ever
  const SEL = "SELECT e.*, (SELECT COUNT(*) FROM participant p WHERE p.eid=e.id) AS npart FROM engagement e LEFT JOIN life l ON l.eid=e.id WHERE l.purged_ms IS NULL AND (e.pack IS NOT 0 OR e.cancelled_ms IS NOT NULL) AND (EXISTS (SELECT 1 FROM participant p WHERE p.eid=e.id) OR EXISTS (SELECT 1 FROM person q WHERE q.eid=e.id) OR EXISTS (SELECT 1 FROM waiting w WHERE w.eid=e.id))";
  const cv = String((await env.DB.prepare("SELECT v FROM kv WHERE k='life_cursor'").first<{ v: string }>())?.v ?? ""), cut = cv.indexOf("|"), cursorRound = cut > 0 ? Number(cv.slice(0, cut)) || 0 : Number(cv) || 0, cursorId = cut > 0 ? cv.slice(cut + 1) : ""; // where the last call stopped: (start round, game id), so games that start in the same round are all reached
  let rows: any[] = (await env.DB.prepare(SEL + " AND (e.start_round > ? OR (e.start_round = ? AND e.id > ?)) ORDER BY e.start_round, e.id LIMIT 25").bind(cursorRound, cursorRound, cursorId).all<any>()).results ?? [];
  if (rows.length < 25) rows = rows.concat((await env.DB.prepare(SEL + " AND (e.start_round < ? OR (e.start_round = ? AND e.id <= ?)) ORDER BY e.start_round, e.id LIMIT ?").bind(cursorRound, cursorRound, cursorId, 25 - rows.length).all<any>()).results ?? []);
  if (rows.length) await env.DB.prepare("INSERT INTO kv(k,v) VALUES('life_cursor',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(rows.length >= 25 ? `${rows[rows.length - 1].start_round}|${rows[rows.length - 1].id}` : "0").run();
  for (const e of rows) {
    out.checked++;
    await keepGameRecord(env.DB, e, now); // the game's settings, kept for ever without any personal data; refreshed at each pass so a later change of a rule is kept too
    try {
      if (e.cancelled_ms) { // a cancelled game: no report; the 20-hour clock runs from the cancel time
        await env.DB.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES(?,?,'cancel') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms, end_src='cancel' WHERE life.purged_ms IS NULL").bind(e.id, e.cancelled_ms).run();
        if (now >= personalDeleteAt(e.cancelled_ms) && !(await isHeld(env.DB, e.id))) { await erasePersonal(env, e.id, now, "cancel", { didNotStart: false }); out.purged++; await mailDataDeleted(env as any, e, now); }
        continue;
      }
      let life = await env.DB.prepare("SELECT * FROM life WHERE eid=?").bind(e.id).first<any>();
      if (!life || life.end_src !== "phones") { // until phones confirm the end, the scheduled end (with the organizer's pauses) is the end, and is re-read each time
        const end = await endBoundMs(env, e);
        await env.DB.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES(?,?,'schedule') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms WHERE life.end_src='schedule' AND life.purged_ms IS NULL").bind(e.id, end).run();
        life = await env.DB.prepare("SELECT * FROM life WHERE eid=?").bind(e.id).first<any>();
      }
      if (!life || now < life.end_ms + REPORT_AFTER_MS) continue; // still being played
      await saveEndLog(env, e, life.end_ms, now); // the game is over: its log is kept now, whatever happens to the report e-mail
      const delEnd = await deleteClockEndMs(env, e, life.end_ms, now); // the 20-hour deletion clock counts from the earlier of the stored end and the real end (never later than 24 hours after the game really ended)
      if (!e.npart) { // a game that was played with nobody joined (only a people list): no report to make; the list goes 20 hours after the end like everyone's data
        if (now >= personalDeleteAt(delEnd) && !(await isHeld(env.DB, e.id))) { await erasePersonal(env, e.id, now, "auto", { didNotStart: false }); out.purged++; await mailDataDeleted(env as any, e, now); }
        continue;
      }
      // 28 Dec 2026: in a newer game the report e-mail is tried again only while its link still works.
      if (!life.report_ms && life.report_state !== "no-email" && !(owner28On(e) && now >= reportLinkUntil(life.end_ms))) {
        out.reportSteps++;
        if (await reportStep(env, e, life, now)) { await env.DB.prepare("UPDATE life SET report_ms=?, report_state=COALESCE(report_state,'sent') WHERE eid=?").bind(now, e.id).run(); out.reportsDone++; }
        else await env.DB.prepare("UPDATE life SET tries=tries+1 WHERE eid=?").bind(e.id).run();
      }
      if (life.report_ms && now >= reportLinkUntil(life.end_ms) - 6 * 3_600_000 && now < reportLinkUntil(life.end_ms)) await remindReport(env, e, life, now);
      if (now >= personalDeleteAt(delEnd) && !(await isHeld(env.DB, e.id))) { await erasePersonal(env, e.id, now, "auto", { didNotStart: false }); out.purged++; await mailDataDeleted(env as any, e, now); } // an owner-set legal hold suspends this too
    } catch { /* this engagement is tried again at the next tick; the others still run */ }
  }
  // the permanent settings record (gamerecord.ts) also for the games the pass above does not look at (free and demo games), and for any game that has no record yet or whose ending is not in its record yet
  try {
    await ensureGameRecordTable(env.DB);
    const more = (await env.DB.prepare("SELECT e.*, (SELECT COUNT(*) FROM participant p WHERE p.eid=e.id) AS npart FROM engagement e LEFT JOIN game_record g ON g.eid=e.id LEFT JOIN life l ON l.eid=e.id WHERE e.pack IS NOT NULL AND (g.eid IS NULL OR (g.outcome IS NULL AND l.eid IS NOT NULL)) ORDER BY e.start_round DESC LIMIT 25").all<any>()).results ?? [];
    for (const e of more) await keepGameRecord(env.DB, e, now);
  } catch { /* tried again at the next tick */ }
  // games that did not start (nobody paid, or still a draft): guest data goes 20 hours after the game was MEANT to end; a published one is then closed ("This game did not start")
  try { out.purged += await unplayedPass(env, now); } catch { /* tried again at the next tick */ }
  if (!payViaConsoleOn(env as any)) try { const c = await creditTick(env as any, now); (out as any).creditLapsed = c.lapsed; (out as any).creditMails = c.mailed; } catch { /* tried again at the next tick */ }
  // a game's Co-hosts (name + mobile) go 20 hours after it ends even when nobody ever joined, so no participant erasure ever ran for it
  try {
    const open = (await env.DB.prepare("SELECT DISTINCT eid FROM organizer_key WHERE kind='cohost' AND revoked=0 AND eid IS NOT NULL LIMIT 25").all<{ eid: string }>()).results ?? [];
    for (const k of open) {
      const g = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(k.eid).first<any>();
      const l = await env.DB.prepare("SELECT end_ms, purged_ms FROM life WHERE eid=?").bind(k.eid).first<any>();
      const endMs = !g ? 0 : g.cancelled_ms ? g.cancelled_ms : l?.end_ms ?? (await endBoundMs(env, g));
      if ((!g || l?.purged_ms || now >= personalDeleteAt(endMs)) && !(await isHeld(env.DB, k.eid))) await env.DB.prepare(eraseCohostsSql).bind(k.eid).run();
    }
  } catch { /* tried again at the next tick */ }
  // engagements whose participant rows are already gone (organizer erased early, or a hold was lifted since) but whose participants' audit part is still sealed: shred it once the 20 hours are over
  try {
    const late = (await env.DB.prepare("SELECT DISTINCT p.eid AS eid FROM audit_pii p JOIN life l ON l.eid=p.eid WHERE l.end_ms + ? <= ? AND NOT EXISTS (SELECT 1 FROM legal_hold h WHERE h.eid=p.eid) LIMIT 25").bind(PURGE_AFTER_MS, now).all<{ eid: string }>()).results ?? [];
    for (const x of late) await shredParticipantAudit(env as any, x.eid, now);
  } catch { /* tried again at the next tick */ }
  // a paid game that was played with nobody in it (no guests, no people list, nobody waiting) has no personal data to delete, but it still gets its end record, so the 365-day clock has a start
  try {
    const bare = (await env.DB.prepare("SELECT e.* FROM engagement e LEFT JOIN life l ON l.eid=e.id WHERE l.eid IS NULL AND e.pack IS NOT 0 AND e.cancelled_ms IS NULL AND NOT EXISTS (SELECT 1 FROM participant p WHERE p.eid=e.id) AND NOT EXISTS (SELECT 1 FROM person q WHERE q.eid=e.id) AND NOT EXISTS (SELECT 1 FROM waiting w WHERE w.eid=e.id) ORDER BY e.start_round LIMIT 25").all<any>()).results ?? [];
    for (const e of bare) { const end = await endBoundMs(env, e); if (now >= end) await env.DB.prepare("INSERT OR IGNORE INTO life(eid,end_ms,end_src,purged_ms,report_state) VALUES(?,?,'schedule',?,'no-guests')").bind(e.id, end, now).run(); }
  } catch { /* tried again at the next tick */ }
  // the mail log (recipient address and subject of mail sent) keeps nothing older than 3 days: forgotten every hour from THIS clock, not only when an organizer happens to visit; unsent mail gets one more try a day
  try {
    const h = new Date(now).toISOString().slice(0, 13), lastH = await env.DB.prepare("SELECT v FROM kv WHERE k='outbox_sweep_hour'").first<{ v: string }>();
    if (lastH?.v !== h) { await env.DB.prepare("INSERT INTO kv(k,v) VALUES('outbox_sweep_hour',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(h).run(); (out as any).outboxDropped = await purgeOutbox(env.DB, now); }
    if (lastH?.v !== h) { try { await env.DB.prepare("DELETE FROM presence WHERE minute < ?").bind(Math.floor(now / 60_000) - 24 * 60).run(); } catch { /* no phone has reported yet: no table */ } } // "phones listening" counters older than a day go every hour, not only when somebody opens the console
    const d = h.slice(0, 10), lastD = await env.DB.prepare("SELECT v FROM kv WHERE k='outbox_retry_day'").first<{ v: string }>();
    if (lastD?.v !== d) { await env.DB.prepare("INSERT INTO kv(k,v) VALUES('outbox_retry_day',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(d).run(); (out as any).outboxRetried = (await retryOutbox(env, now)).retried; }
  } catch { /* tried again at the next tick */ }
  // public-page visit records older than 365 days: rolled into anonymous per-day totals, then deleted (once a day, a few days of catch-up at a time)
  try {
    const d = new Date(now).toISOString().slice(0, 10), last = await env.DB.prepare("SELECT v FROM kv WHERE k='visit_sweep_day'").first<{ v: string }>();
    if (last?.v !== d) { await env.DB.prepare("INSERT INTO kv(k,v) VALUES('visit_sweep_day',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(d).run(); await sweepVisits(env, now); }
  } catch { /* tried again at the next tick */ }
  // a game already marked as deleted can receive new rows (someone opens the link later): each goes once it is as old as the deletion wait
  try {
    const late = (await env.DB.prepare("SELECT l.eid AS eid FROM life l WHERE l.purged_ms IS NOT NULL AND (EXISTS (SELECT 1 FROM participant p WHERE p.eid=l.eid AND p.joined_ms > l.purged_ms AND p.joined_ms <= ?1) OR EXISTS (SELECT 1 FROM waiting w WHERE w.eid=l.eid AND w.at_ms > l.purged_ms AND w.at_ms <= ?1) OR EXISTS (SELECT 1 FROM person q WHERE q.eid=l.eid AND q.added_ms > l.purged_ms AND q.added_ms <= ?1)) LIMIT 25").bind(now - PURGE_AFTER_MS).all<{ eid: string }>()).results ?? [];
    for (const x of late) if (!(await isHeld(env.DB, x.eid))) { await erasePersonal(env, x.eid, now, "auto"); out.purged++; }
  } catch { /* tried again at the next tick */ }
  // last: a deletion e-mail the mail service did not take is tried again (deletion.ts)
  try { await noticePass(env as any, now); } catch { /* tried again at the next tick */ }
  return out;
}

export { INVITE_CATEGORIES };
