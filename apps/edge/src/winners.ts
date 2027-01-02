// CORP_TAMBOLA Housie 1.17.21 (WO-11, 2026-12-24; AUD-HSE-01, AUD-HSE-02, REG-S0291, D-25): who wins, and what the winner record keeps.
// Games made from 28 Dec 2026, 20:00 IST follow the newer winner rule in owner28.ts; the text below describes games made before that.
// The software works out the winners; the organizer (or a Host) has the final say on who RECEIVES a prize.
//   - Every phone works out the winners from the public numbers and the public seat list, and reports them here (`vote`).
//   - A result is accepted only when `quorumFor(people)` DIFFERENT phones (one ticket per phone) reported exactly the same winners. No co-host and no AI can post, change or
//     remove a winner. The organizer or a Host can only move a prize to another ticket that CLAIMED it, or to nobody (`overridePrize`). Each change writes a note with who
//     made it and when (kv override/...; not shown anywhere yet), and the winners record, the saved game log's prize lines and the report follow it (AUD-HSE-01: before
//     1.17.21 they still showed the first ticket). The report marks a moved prize only by "-" where a phone-agreed one says "phones".
//   - Each accepted winner gets a prize record: the winner confirms their details on their own phone after the game (every change is kept as an audit trail and shown to the
//     organizer / co-host), and the organizer / co-host ticks "prize given" with the date.
//   - D-25 (owner answer A, 23 Dec 2026): in a game joined by ID, the kept prize record holds the ID only: no name, no mobile number, no e-mail is asked or kept.
//   - Every call the organizer's external AI makes is written to an audit trail with where it came from.
import { keysInPlay, linesFor, quorumFor } from "../../../packages/beacon/src/config";
import { seatOfPid } from "../../../packages/beacon/src/unique-ticket";
import { openPii, openText, sealPii, sealText, type PiiEnv } from "./pii";
import { callTimeMs, cfgOfRow, recordWinners } from "./lifecycle";
import { prizeLinesOf, readSavedGameLog } from "./gamelog";
import { transientDb } from "./transient";
import { ticketDeviceOk } from "./checkin";
import type { D1, D1Stmt, Env } from "./worker";
import { cleanPhone, keptFromClean, keptPhone } from "./phonekit";

export const WINNERS_SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS rvote (eid TEXT NOT NULL, round INTEGER NOT NULL, pattern TEXT NOT NULL, ordinal INTEGER NOT NULL, seat INTEGER NOT NULL, digest TEXT NOT NULL, PRIMARY KEY (eid, round, pattern, ordinal, seat))`,
  `CREATE TABLE IF NOT EXISTS rcand (eid TEXT NOT NULL, round INTEGER NOT NULL, pattern TEXT NOT NULL, ordinal INTEGER NOT NULL, digest TEXT NOT NULL, idx INTEGER NOT NULL, pids TEXT NOT NULL, PRIMARY KEY (eid, round, pattern, ordinal, digest))`,
  `CREATE TABLE IF NOT EXISTS prize (eid TEXT NOT NULL, round INTEGER NOT NULL, pattern TEXT NOT NULL, ordinal INTEGER NOT NULL, seat INTEGER NOT NULL, pii TEXT, orig TEXT, trail TEXT, confirmed_ms INTEGER, given_ms INTEGER, given_by TEXT, PRIMARY KEY (eid, round, pattern, ordinal, seat))`,
  `CREATE TABLE IF NOT EXISTS ai_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, org TEXT NOT NULL, eid TEXT, at_ms INTEGER NOT NULL, key_id TEXT, method TEXT NOT NULL, path TEXT NOT NULL, status INTEGER, ip TEXT, ua TEXT, country TEXT)`,
  // one ticket per phone per engagement: finding a phone's seat must not read the whole seat list (a free database counts rows read)
  `CREATE INDEX IF NOT EXISTS seat_dev ON seat (eid, dev)`,
];

type Spend = (env: Env, now: number, n?: number) => Promise<boolean>;
type Json = (o: unknown, s?: number) => Response;
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const PID = /^[0-9]{1,6}x[0-9a-f]{12}$/;
const cleanName = (n: unknown) => (typeof n === "string" ? n.replace(/[<>`]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) : "");

/** A phone reports the winners it worked out. Several different phones must report exactly the same before the result is accepted. */
export async function acceptVotes(env: Env & PiiEnv, e: any, eid: string, b: any, now: number, json: Json, spend: Spend): Promise<Response> {
  const seat = typeof b?.pid === "string" ? seatOfPid(b.pid) : null;
  if (!b || seat === null || !Array.isArray(b.results) || b.results.length < 1 || b.results.length > 3) return json({ error: "Bad report." }, 400);
  const who = await env.DB.prepare("SELECT 1 AS x FROM participant WHERE eid=? AND pid=?").bind(eid, b.pid).first();
  if (!who) return json({ error: "Not a participant of this game." }, 403);
  if (!(await ticketDeviceOk(env, e, eid, b.pid, b.device))) return json({ error: "This ticket belongs to another phone.", code: "other-phone" }, 403); // the participant id is public: a report counts only from the phone that holds the ticket, so strangers cannot invent a result
  const cfg = cfgOfRow(e), valid = new Set<string>(keysInPlay(cfg.rewards)), luckyCount = cfg.breaks.filter((x) => x.kind === "lucky").length;
  const people = (await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 1;
  const need = quorumFor(people);
  let accepted = 0, counted = 0; const done: string[] = [];
  for (const x of b.results) {
    const lucky = x?.pattern === "lucky";
    if ((!lucky && !valid.has(x?.pattern)) || (lucky && (!Number.isInteger(x?.ordinal) || x.ordinal < 1 || x.ordinal > luckyCount)) || !Number.isInteger(x?.ordinal) || x.ordinal < 1 || (!lucky && !linesFor(cfg.rewards, x.pattern).some((l) => l.ordinal === x.ordinal))
      || !Number.isInteger(x?.round) || x.round < 1 || x.round > cfg.rounds || (lucky && x.round !== 1) || !Number.isInteger(x?.idx) || x.idx < 0 || x.idx > 89
      || !Array.isArray(x?.pids) || x.pids.length < 1 || x.pids.length > (lucky ? 10 : 500) || x.pids.some((p: unknown) => typeof p !== "string" || !PID.test(p))) continue;
    if (await env.DB.prepare("SELECT 1 AS x FROM settled WHERE eid=? AND round=? AND pattern=? AND ordinal=?").bind(eid, x.round, x.pattern, x.ordinal).first()) { done.push(`${x.round}:${x.pattern}:${x.ordinal}`); continue; }
    const pids: string[] = [...new Set<string>(x.pids)].sort();
    const digest = (await sha(JSON.stringify([x.pattern, x.ordinal, x.round, x.idx, pids]))).slice(0, 32);
    const mine = await env.DB.prepare("SELECT digest FROM rvote WHERE eid=? AND round=? AND pattern=? AND ordinal=? AND seat=?").bind(eid, x.round, x.pattern, x.ordinal, seat).first<{ digest: string }>();
    const repeat = !!mine; if (mine && mine.digest !== digest) continue; // F-03: this phone already reported this prize: a repeat costs nothing (reads only), so one phone cannot use up the shared daily write allowance by repeating itself; the SAME report repeated may still finish a settlement a passing database hiccup left open
    if (!repeat) {
      // Plausibility (audit HSE-09): nobody can have won on a number that the server's own clock and saved schedule say is not called yet. Checked only for a new report, so repeats stay cheap.
      if (!lucky) { const at = await callTimeMs(env, e, x.round, x.idx); if (at === null || at > now) continue; }
      if (!(await spend(env, now, 3))) return json({ error: "Busy day. Your report is kept on your phone and will be sent again.", counted }, 503);
      const v = await env.DB.prepare("INSERT OR IGNORE INTO rvote(eid,round,pattern,ordinal,seat,digest) VALUES(?,?,?,?,?,?)").bind(eid, x.round, x.pattern, x.ordinal, seat, digest).run();
      if (!(v.meta?.changes ?? 0)) continue; // this phone already reported this prize
      counted++;
      await env.DB.prepare("INSERT OR IGNORE INTO rcand(eid,round,pattern,ordinal,digest,idx,pids) VALUES(?,?,?,?,?,?,?)").bind(eid, x.round, x.pattern, x.ordinal, digest, x.idx, JSON.stringify(pids)).run();
    }
    const n = (await env.DB.prepare("SELECT COUNT(*) AS c FROM rvote WHERE eid=? AND round=? AND pattern=? AND ordinal=? AND digest=?").bind(eid, x.round, x.pattern, x.ordinal, digest).first<{ c: number }>())?.c ?? 0;
    if (n < need) continue;
    // The winner record and the prize rows are written BEFORE the prize is marked settled (both are safe to write twice): a passing database hiccup in between leaves the prize unsettled, so the next report repairs it, not settled with no winner record (5 Nov 2026 audit).
    await recordWinners(env, e, eid, [{ pattern: x.pattern, ordinal: x.ordinal, round: x.round, idx: x.idx, pids }], now, "phones", true);
    await makePrizeRows(env, eid, x.round, x.pattern, x.ordinal, pids.slice(0, 100), true);
    const ins = await env.DB.prepare("INSERT OR IGNORE INTO settled(eid,pattern,ordinal,round,idx,pids) VALUES(?,?,?,?,?,?)").bind(eid, x.pattern, x.ordinal, x.round, x.idx, JSON.stringify(pids.slice(0, 500))).run();
    // Audit HSE-10: two different results can reach the quorum at once. Only one is marked settled; the loser writes the settled one back over the records it had just written.
    if (!(ins.meta?.changes ?? 0)) { await restoreSettled(env, e, eid, x.round, x.pattern, x.ordinal, now); continue; }
    accepted++;
  }
  return json({ ok: true, counted, accepted, done, need });
}

/** Makes the winners record and the prize rows agree with the result marked settled. Rows the organizer or winner has already acted on are never removed. */
async function restoreSettled(env: Env & PiiEnv, e: any, eid: string, round: number, pattern: string, ordinal: number, now: number): Promise<void> {
  const s = await env.DB.prepare("SELECT idx, pids FROM settled WHERE eid=? AND round=? AND pattern=? AND ordinal=?").bind(eid, round, pattern, ordinal).first<{ idx: number; pids: string }>();
  if (!s) return;
  const pids: string[] = JSON.parse(s.pids);
  await recordWinners(env, e, eid, [{ pattern, ordinal, round, idx: s.idx, pids }], now, "phones", true);
  const seats = pids.slice(0, 100).map((p) => seatOfPid(p)).filter((n): n is number => n !== null);
  await env.DB.prepare(`DELETE FROM prize WHERE eid=? AND round=? AND pattern=? AND ordinal=? AND confirmed_ms IS NULL AND given_ms IS NULL AND seat NOT IN (${seats.map(() => "?").join(",") || "-1"})`).bind(eid, round, pattern, ordinal, ...seats).run();
  await makePrizeRows(env, eid, round, pattern, ordinal, pids.slice(0, 100), true);
}

/** D-25: is this a game joined by ID only? Then nothing but the ID is asked of, or kept about, a winner. */
export async function idOnlyGame(env: Env, eid: string): Promise<boolean> {
  try { return JSON.parse(((await env.DB.prepare("SELECT config FROM engagement WHERE id=?").bind(eid).first<{ config: string | null }>())?.config) || "{}").verify === "id"; } catch { return false; }
}

/** One record per winning seat, holding the sealed details the person joined with (they are asked to confirm them after the game). In an ID game: the ID only (D-25). */
/** The sealed details a new prize row keeps for this ticket. Why: the prize record is kept 365 days; in an ID game it must not carry a name or a number from the people list into that year (D-25), so it is sealed again with the ID alone. */
async function keptPiiOf(env: Env & PiiEnv, eid: string, pid: string, idOnly: boolean): Promise<string | null> {
  const row = await env.DB.prepare("SELECT pii FROM participant WHERE eid=? AND pid=?").bind(eid, pid).first<{ pii: string | null }>();
  const kept = row?.pii ?? null;
  if (!idOnly || !kept) return kept;
  const o = await openPii(env, kept);
  return sealPii(env, { phone: "", name: "", ...(o?.empId ? { empId: o.empId } : {}) });
}
async function makePrizeRows(env: Env & PiiEnv, eid: string, round: number, pattern: string, ordinal: number, pids: string[], strict = false) {
  try {
    const idOnly = await idOnlyGame(env, eid);
    for (const pid of pids) {
      const seat = seatOfPid(pid);
      if (seat === null) continue;
      const kept = await keptPiiOf(env, eid, pid, idOnly);
      await env.DB.prepare("INSERT OR IGNORE INTO prize(eid,round,pattern,ordinal,seat,pii,orig) VALUES(?,?,?,?,?,?,?)").bind(eid, round, pattern, ordinal, seat, kept, kept).run();
    }
  } catch (err) { if (strict && transientDb(err)) throw err; /* the winner record itself already stands; the prize list is filled the next time */ }
}

/** The winner, on their own phone, confirms (or corrects) the name and mobile number the prize goes to. The phone proves it is the one that holds the ticket. Every change is kept. */
export async function confirmPrize(env: Env & PiiEnv, eid: string, b: any, now: number, json: Json, spend: Spend): Promise<Response> {
  const seat = typeof b?.pid === "string" ? seatOfPid(b.pid) : null;
  if (!b || seat === null || typeof b.device !== "string" || !/^[0-9a-f]{16,64}$/.test(b.device)) return json({ error: "Bad request." }, 400);
  const dev = (await sha(`dev|${eid}|${b.device}`)).slice(0, 32);
  const mine = await env.DB.prepare("SELECT 1 AS x FROM seat WHERE eid=? AND pid=? AND dev=?").bind(eid, b.pid, dev).first();
  if (!mine) return json({ error: "This is not the phone that holds this ticket." }, 403);
  const rows = (await env.DB.prepare("SELECT round, pattern, ordinal, pii, orig, trail FROM prize WHERE eid=? AND seat=?").bind(eid, seat).all<any>()).results ?? [];
  if (!rows.length) return json({ error: "No reward recorded for this ticket." }, 404);
  const idGame = await idOnlyGame(env, eid); // 1 Nov 2026: a game joined by ID never asks for or keeps a mobile number, also not for the prize hand-over
  const cur = await openPii(env, rows[0].pii);
  if (idGame) { // D-25 (owner answer A, 23 Dec 2026): ID only. The winner confirms with the button alone; a name or number sent anyway is not kept.
    if (!(await spend(env, now, rows.length + 1))) return json({ error: "Busy day. Please try again after midnight UTC." }, 503);
    const sealedId = await sealPii(env, { phone: "", name: "", ...(cur?.empId ? { empId: cur.empId } : {}) });
    // the first copy (orig) and the change list (trail) are rewritten too: a prize row made before 1.17.21 may still hold a name there (audit Minor 4)
    for (const r of rows) await env.DB.prepare("UPDATE prize SET pii=?, orig=?, trail=NULL, confirmed_ms=? WHERE eid=? AND round=? AND pattern=? AND ordinal=? AND seat=?").bind(sealedId, sealedId, now, eid, r.round, r.pattern, r.ordinal, seat).run();
    return json({ ok: true, changed: false });
  }
  const name = cleanName(b.name), typed = !idGame && String(b.phone ?? "").trim() ? cleanPhone(b.phone) : null;
  if (!name) return json({ error: "Please write your name." }, 400);
  if (typed && !typed.ok) return json({ error: typed.why }, 400); // from any country: the page sends +<country code><number>
  if (!idGame && !typed && !cur?.empId) return json({ error: "Please enter your mobile number." }, 400); // a winner who came in by employee ID may be found by the ID: the number is then welcome, not needed
  if (!(await spend(env, now, rows.length + 1))) return json({ error: "Busy day. Please try again after midnight UTC." }, 503);
  const phone = idGame ? "" : typed && typed.ok ? keptFromClean(typed.digits) : cur?.phone ?? "";
  const changed = !cur || keptPhone(cur.phone ?? "") !== phone || (cur.name ?? "") !== name;
  const sealed = await sealPii(env, { phone, name, ...(cur?.empId ? { empId: cur.empId } : {}) }); // the employee ID stays with the record
  for (const r of rows) {
    let trail: any[] = []; try { trail = JSON.parse((await openText(env, r.trail)) ?? "[]"); } catch { /* none yet */ }
    if (changed) trail.push({ at: now, name, phone });
    await env.DB.prepare("UPDATE prize SET pii=?, trail=?, confirmed_ms=? WHERE eid=? AND round=? AND pattern=? AND ordinal=? AND seat=?").bind(sealed, await sealText(env, JSON.stringify(trail)), now, eid, r.round, r.pattern, r.ordinal, seat).run();
  }
  return json({ ok: true, changed });
}

/** What a winner's own phone needs: which of its rewards are recorded and the details currently on file (only to the phone that holds the ticket). */
export async function myPrizes(env: Env & PiiEnv, eid: string, url: URL, json: Json): Promise<Response> {
  const pid = url.searchParams.get("pid") ?? "", device = url.searchParams.get("device") ?? "";
  const seat = seatOfPid(pid);
  if (seat === null || !/^[0-9a-f]{16,64}$/.test(device)) return json({ error: "Bad request." }, 400);
  const dev = (await sha(`dev|${eid}|${device}`)).slice(0, 32);
  if (!(await env.DB.prepare("SELECT 1 AS x FROM seat WHERE eid=? AND pid=? AND dev=?").bind(eid, pid, dev).first())) return json({ error: "This is not the phone that holds this ticket." }, 403);
  const rows = (await env.DB.prepare("SELECT round, pattern, ordinal, pii, confirmed_ms FROM prize WHERE eid=? AND seat=? ORDER BY round, pattern, ordinal").bind(eid, seat).all<any>()).results ?? [];
  const cur = rows.length ? await openPii(env, rows[0].pii) : null;
  return json({ prizes: rows.map((r: any) => ({ round: r.round, pattern: r.pattern, ordinal: r.ordinal })), name: cur?.name ?? "", phone: cur?.phone ?? "", confirmed: rows.some((r: any) => r.confirmed_ms) });
}

/** The organizer's / co-host's list of winners with the details they confirmed, whether anything was changed after the game, and whether the prize has been given. */
/** `outside` = an outside AI is asking: mobile numbers are cut to their last two digits and the change history is left out, so a full number never travels through a chat. */
export async function listPrizes(env: Env & PiiEnv, eid: string, json: Json, outside = false, canOverride = false, winnerFixed = false): Promise<Response> {
  const rows = (await env.DB.prepare("SELECT prize.round AS round, prize.pattern AS pattern, prize.ordinal AS ordinal, prize.seat AS seat, prize.pii AS pii, prize.orig AS orig, prize.trail AS trail, prize.confirmed_ms AS confirmed_ms, prize.given_ms AS given_ms, prize.given_by AS given_by, COALESCE(s.blocked,0) AS removed FROM prize LEFT JOIN seat s ON s.eid=prize.eid AND s.seq=prize.seat WHERE prize.eid=? ORDER BY prize.round, prize.pattern, prize.ordinal, prize.seat LIMIT 400").bind(eid).all<any>()).results ?? [];
  const out = [];
  for (const r of rows) {
    const cur = await openPii(env, r.pii), orig = await openPii(env, r.orig);
    let trail: any[] = []; try { trail = JSON.parse((await openText(env, r.trail)) ?? "[]"); } catch { /* none */ }
    const hide = (ph: string | undefined) => (outside ? (ph ? "XXXXXXXX" + ph.slice(-2) : "") : ph ?? "");
    if (outside) out.push({ round: r.round, pattern: r.pattern, ordinal: r.ordinal, seat: r.seat, confirmed: !!r.confirmed_ms, changed: trail.length > 0, given: !!r.given_ms, givenMs: r.given_ms ?? null, givenBy: r.given_by ?? null, ...(r.removed && !winnerFixed ? { notGiven: "removed" } : {}) });
    else out.push({ round: r.round, pattern: r.pattern, ordinal: r.ordinal, seat: r.seat, name: cur?.name ?? "", phone: cur?.phone ?? "", ...(cur?.empId ? { empId: cur.empId } : {}), confirmed: !!r.confirmed_ms, confirmedMs: r.confirmed_ms ?? null,
      changed: trail.length > 0, joinedWithName: orig?.name ?? "", joinedWithPhone: orig?.phone ?? "", trail, given: !!r.given_ms, givenMs: r.given_ms ?? null, givenBy: r.given_by ?? null, ...(r.removed && !winnerFixed ? { notGiven: "removed" } : {}) }); // a person removed during the game keeps the win, but the prize is not given
  }
  if (canOverride && !outside) { // the organizer has the final say: each row tells which tickets claimed this prize, so the console can offer them as choices
    const cl = (await env.DB.prepare("SELECT DISTINCT round, pattern, pid FROM claim WHERE eid=? LIMIT 3000").bind(eid).all<{ round: number; pattern: string; pid: string }>()).results ?? [];
    for (const o of out as any[]) { o.canOverride = true; o.claimants = cl.filter((c) => c.round === o.round && c.pattern === o.pattern).slice(0, 60).map((c) => { const s = seatOfPid(c.pid); return { seat: s, label: s === null ? c.pid : "Ticket " + String(s).padStart(4, "0") }; }).filter((c) => c.seat !== null); }
  }
  return json({ prizes: out });
}

/** The organizer / co-host ticks "prize given" (with the date) or takes the tick back. */
export async function markGiven(env: Env, eid: string, b: any, kind: string | null, now: number, json: Json, spend: Spend, winnerFixed = false): Promise<Response> {
  if (!b || !Number.isInteger(b.round) || !Number.isInteger(b.ordinal) || !Number.isInteger(b.seat) || typeof b.pattern !== "string" || typeof b.given !== "boolean") return json({ error: "Bad request." }, 400);
  // winnerFixed (games from 28 Dec 2026): removing a person does not take away a prize already recorded for their ticket
  if (!winnerFixed && b.given && (await env.DB.prepare("SELECT 1 AS x FROM seat WHERE eid=? AND seq=? AND blocked=1").bind(eid, b.seat).first())) return json({ error: "Not given: this person was removed from the game.", code: "removed" }, 409);
  if (!(await spend(env, now))) return json({ error: "Busy day. Please try again after midnight UTC." }, 503);
  const r = await env.DB.prepare("UPDATE prize SET given_ms=?, given_by=? WHERE eid=? AND round=? AND pattern=? AND ordinal=? AND seat=?").bind(b.given ? now : null, b.given ? (kind === "host" ? "co-host" : kind === "ai" ? "organizer's AI" : "organizer") : null, eid, b.round, b.pattern, b.ordinal, b.seat).run();
  return (r.meta?.changes ?? 0) > 0 ? json({ ok: true, givenMs: b.given ? now : null }) : json({ error: "No such reward." }, 404);
}

// ---------------------------------------------------------------------------------------------------- the external AI's audit trail
/** Writes one line for a call made with an organizer's AI key: when, which key, what was asked, the answer's status, and where the call came from (network address, program and country). */
export async function auditAi(db: D1, org: string, req: Request, keyId: string, status: number, now: number, label: string | null = null) {
  try {
    const u = new URL(req.url);
    const m = u.pathname.match(/^\/api\/z\/([A-Za-z0-9_-]{4,40})\//);
    await db.prepare("INSERT INTO ai_audit(org,eid,at_ms,key_id,method,path,status,ip,ua,country,label) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(org, m ? m[1] : null, now, keyId, req.method, u.pathname.slice(0, 120), status, (req.headers.get("cf-connecting-ip") ?? "").slice(0, 64), (req.headers.get("user-agent") ?? "").slice(0, 200), (req.headers.get("cf-ipcountry") ?? "").slice(0, 8), label).run();
  } catch { /* the trail must never break the work */ }
}
export async function listAiAudit(db: D1, org: string | null, json: Json): Promise<Response> {
  const r = org
    ? await db.prepare("SELECT at_ms, eid, key_id, label, method, path, status, ip, ua, country FROM ai_audit WHERE org=? ORDER BY id DESC LIMIT 300").bind(org).all<any>()
    : await db.prepare("SELECT org, at_ms, eid, key_id, label, method, path, status, ip, ua, country FROM ai_audit ORDER BY id DESC LIMIT 300").all<any>();
  return json({ trail: r.results ?? [] });
}

/**
 * AUD-HSE-01 (WO-11): the organizer's change of who receives a prize is written to the winners record and to the SAVED game log too, not only to the prize hand-over rows.
 * Why: the report, the game log and the certificates read the winners record (lifecycle.ts baseData, gamelog.ts), and after the game the log page shows the log saved at the
 * end (worker.ts gamelog route); before 1.17.21 they still named the ticket the phones chose. The prize keeps the number and time it was won at; `src` = "organizer" says a
 * person moved it (the report shows "-" where it shows "phones" for a phone-agreed result).
 * Audit MED-1: every write of one change goes in ONE database batch (all or nothing, as lifecycle.ts erasePersonal does): the prize rows, the winners row, the saved log's prize
 * lines, the check-in evidence and the change note. A failed write changes nothing, and a retry still finds the number and time. Two changes at the same moment cannot leave
 * two winners rows: each batch first deletes every winners row of the prize.
 * Only the prize lines of the saved log are refreshed: the log is never rebuilt after the 24-hour deletion (its join and claim lines would be lost). Its claim lines
 * ("prize taken") stay as they were saved.
 */
async function moveStatements(env: Env & PiiEnv, e: any, eid: string, b: { round: number; pattern: string; ordinal: number; seat: number | null }, pid: string | null, had: number[], note: { k: string; v: string }): Promise<D1Stmt[]> {
  const { round, pattern, ordinal, seat } = b;
  const was = await env.DB.prepare("SELECT idx, at_ms FROM winner WHERE eid=? AND round=? AND pattern=? AND ordinal=? ORDER BY at_ms LIMIT 1").bind(eid, round, pattern, ordinal).first<{ idx: number | null; at_ms: number | null }>();
  let idx: number | null = was?.idx ?? null, atMs: number | null = was?.at_ms ?? null;
  if (pid && idx === null) { // no winners row to copy from (a row lost before 1.17.21): the number the new ticket claimed at, and its call time
    const c = await env.DB.prepare("SELECT idx FROM claim WHERE eid=? AND pid=? AND round=? AND (pattern=? OR pattern LIKE ?) ORDER BY at_ms DESC LIMIT 1").bind(eid, pid, round, pattern, `${pattern}~%`).first<{ idx: number | null }>();
    idx = c?.idx ?? null;
    if (idx !== null && atMs === null) { try { atMs = await callTimeMs(env, e, round, idx); } catch { atMs = null; } }
  }
  const st: D1Stmt[] = [env.DB.prepare("DELETE FROM prize WHERE eid=? AND round=? AND pattern=? AND ordinal=?").bind(eid, round, pattern, ordinal)];
  if (pid && seat !== null) { const kept = await keptPiiOf(env, eid, pid, await idOnlyGame(env, eid)); st.push(env.DB.prepare("INSERT INTO prize(eid,round,pattern,ordinal,seat,pii,orig) VALUES(?,?,?,?,?,?,?)").bind(eid, round, pattern, ordinal, seat, kept, kept)); }
  st.push(env.DB.prepare("DELETE FROM winner WHERE eid=? AND round=? AND pattern=? AND ordinal=?").bind(eid, round, pattern, ordinal));
  if (seat !== null) st.push(env.DB.prepare("INSERT INTO winner(eid,round,pattern,ordinal,seat,idx,at_ms,src) VALUES(?,?,?,?,?,?,?,?)").bind(eid, round, pattern, ordinal, seat, idx, atMs, "organizer"));
  // the winners record as it will be after this change: for the check-in evidence and the saved log
  const rows = ((await env.DB.prepare("SELECT round, pattern, ordinal, seat, idx, at_ms FROM winner WHERE eid=? ORDER BY round, at_ms, pattern, ordinal, seat").bind(eid).all<any>()).results ?? [])
    .filter((w: any) => !(Number(w.round) === round && w.pattern === pattern && Number(w.ordinal) === ordinal));
  if (seat !== null) rows.push({ round, pattern, ordinal, seat, idx, at_ms: atMs });
  rows.sort((x: any, y: any) => x.round - y.round || (x.at_ms ?? 0) - (y.at_ms ?? 0) || String(x.pattern).localeCompare(String(y.pattern)) || x.ordinal - y.ordinal || x.seat - y.seat);
  const still = new Set(rows.map((w: any) => Number(w.seat)));
  if (seat !== null) { // the new winner's check-in time is kept with the winners record, as for any winner (checkin.ts keepWinnerEvidence)
    const pr = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`present/${eid}/${seat}`).first<{ v: string }>();
    let t: unknown = null; try { t = pr ? JSON.parse(pr.v).t : null; } catch { t = null; }
    if (typeof t === "number") st.push(env.DB.prepare("INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)").bind(`wev/${eid}/${seat}`, JSON.stringify({ t })));
  }
  const before = ((await env.DB.prepare("SELECT seat FROM winner WHERE eid=? AND round=? AND pattern=? AND ordinal=?").bind(eid, round, pattern, ordinal).all<{ seat: number }>()).results ?? []).map((w) => Number(w.seat));
  for (const s of new Set([...had, ...before])) if (!still.has(s)) st.push(env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`wev/${eid}/${s}`)); // a ticket that no longer wins anything keeps no check-in evidence
  const log = await readSavedGameLog(env, eid);
  if (log) { const lines = prizeLinesOf(cfgOfRow(e), rows); log.prizes = lines.prizes; log.lucky = lines.lucky; st.push(env.DB.prepare("UPDATE kv SET v=? WHERE k=?").bind(JSON.stringify(log), `glog/${eid}`)); }
  st.push(env.DB.prepare("INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)").bind(note.k, note.v));
  return st;
}

/** The organizer (or a Host) has the final say on who receives a prize: the software's result stands unless they change it here. Choose one of the tickets that claimed this prize, or nobody. Every change is kept with who made it and when. */
export async function overridePrize(env: Env & PiiEnv, eid: string, b: any, kind: string | null, now: number, json: Json, spend: Spend): Promise<Response> {
  if (!b || !Number.isInteger(b.round) || b.round < 1 || !Number.isInteger(b.ordinal) || b.ordinal < 1 || typeof b.pattern !== "string" || !/^[a-z0-9]{2,12}(@[12])?$/.test(b.pattern) || !(b.seat === null || (Number.isInteger(b.seat) && b.seat >= 1))) return json({ error: "Choose the prize and who gets it.", code: "bad-override" }, 400);
  const had = (await env.DB.prepare("SELECT seat FROM prize WHERE eid=? AND round=? AND pattern=? AND ordinal=?").bind(eid, b.round, b.pattern, b.ordinal).all<{ seat: number }>()).results ?? [];
  if (!had.length) return json({ error: "That prize has no winner recorded yet, so there is nothing to change.", code: "no-prize" }, 404);
  let pid: string | null = null;
  if (b.seat !== null) {
    const claims = (await env.DB.prepare("SELECT pid FROM claim WHERE eid=? AND round=? AND pattern=? LIMIT 3000").bind(eid, b.round, b.pattern).all<{ pid: string }>()).results ?? [];
    pid = claims.map((c) => c.pid).find((p) => seatOfPid(p) === b.seat) ?? null;
    if (!pid) return json({ error: "Only a ticket that claimed this prize can be given it.", code: "not-a-claimant" }, 409);
    if (await env.DB.prepare("SELECT 1 AS x FROM seat WHERE eid=? AND seq=? AND blocked=1").bind(eid, b.seat).first()) return json({ error: "That person was removed from the game.", code: "removed" }, 409);
  }
  if (!(await spend(env, now, 4))) return json({ error: "Busy day. Please try again after midnight UTC." }, 503);
  const e = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(eid).first<any>();
  const from = had.map((h) => Number(h.seat));
  const note = { k: `override/${eid}/${b.round}/${b.pattern}/${b.ordinal}/${now}`, v: JSON.stringify({ by: kind, at: now, from, to: b.seat }) };
  // one batch: all of this change is written, or none of it (audit MED-1); a database error is answered as an error by the worker, and the organizer can press again
  await env.DB.batch(await moveStatements(env, e, eid, { round: b.round, pattern: b.pattern, ordinal: b.ordinal, seat: b.seat }, pid, from, note));
  return json({ ok: true, seat: b.seat, message: b.seat === null ? "Nobody gets this prize now." : "The prize now goes to the ticket you chose." });
}
