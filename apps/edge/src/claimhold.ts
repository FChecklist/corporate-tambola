/* Version 1.17.18 (PR 78, change CHG-CORP-20261214-72, 18 Dec 2026): changed in this release. */
// Claim hold (owner order, 1 Nov 2026): while a claim is being checked the game waits for everyone, then goes on for everyone.
// The hold is written here as plain pause intervals (beacon rounds) and published with the control file every phone already polls,
// so every phone and the server work out the same call times (identical logs). It starts a few rounds after the claim (the same lead the
// Organizer's pause has, so no phone shows a number the hold should have stopped), ends when the claim is decided (a winner settled or a false claim
// recorded) or after 60 seconds at most, and never stays stuck. Off unless env.CLAIM_HOLD === "1". The Organizer's and Hosts' Pause / Resume is untouched.
import { MAX_HOLD_ROUNDS, MAX_HOLDS_PER_GAME, readPublished, type PauseInterval } from "../../../packages/beacon/src/control";
import { roundAt } from "../../../packages/beacon/src/index";

interface Hold { start: number; cap: number; base: number; k: number; tLast: number; end?: number }
interface Rec { iv: Hold[] }
const key = (eid: string) => `chold/${eid}`;
export const claimHoldOn = (env: any) => env?.CLAIM_HOLD === "1";

// 18 Dec 2026 (PM, PR 78): a record that cannot be READ is an error, never "no holds". Before, a database error returned an empty record:
// a read failure reported no holds, and a claim then wrote back a record that kept only its own hold (every stored hold was lost).
// No record stored yet is still "no holds" (that is a normal game); only a failed read or an unreadable record throws.
async function load(db: any, eid: string): Promise<Rec> {
  const r = await db.prepare("SELECT v FROM kv WHERE k=?").bind(key(eid)).first();
  if (!r) return { iv: [] };
  let rec: Rec;
  try { rec = JSON.parse(r.v) as Rec; } catch { throw new HoldsUnavailable("the stored claim holds cannot be read"); }
  if (!rec || !Array.isArray(rec.iv)) throw new HoldsUnavailable("the stored claim holds have an unexpected shape");
  return rec;
}
/** The claim-hold record could not be read (database error or unreadable content). Callers answer with a plain error, never with "no holds". */
export class HoldsUnavailable extends Error {
  readonly code = "holds-unavailable";
  constructor(detail: string) { super("The game's claim holds could not be read right now (" + detail + "). Please try again in a moment."); }
}
const save = (db: any, eid: string, rec: Rec) => db.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(key(eid), JSON.stringify({ iv: rec.iv }) /* keep EVERY hold of the game: dropping old ones moved already-called numbers on phones (1.17.12) */).run();
async function decidedCount(db: any, eid: string): Promise<number> {
  const a = (await db.prepare("SELECT COUNT(*) AS c FROM settled WHERE eid=?").bind(eid).first())?.c ?? 0, b = (await db.prepare("SELECT COUNT(*) AS c FROM bogey WHERE eid=?").bind(eid).first())?.c ?? 0;
  return Number(a) + Number(b);
}
const asIv = (rec: Rec): PauseInterval[] => rec.iv.map((h) => ({ start: h.start, end: h.end ?? h.cap })).filter((i) => i.end > i.start);

/** A claim was stored: open a hold (or, if one is open, queue this claim behind it). */
export async function startClaimHold(env: any, eid: string, nowMs: number): Promise<boolean> {
  if (!claimHoldOn(env)) return false;
  const f = await readPublished({ get: async (k) => (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first())?.v ?? null, put: async () => {} }, eid);
  if (!f || (f as any).startOnly) return false; // phones can hear a hold only through the control file, and a big game has none
  const rec = await load(env.DB, eid), r = roundAt(nowMs), lead = f.leadRounds || 10, open = rec.iv.find((h) => h.end === undefined);
  if (open) { open.k++; open.tLast = nowMs; open.cap = Math.min(Math.max(open.cap, r + lead + MAX_HOLD_ROUNDS - 1), open.start + MAX_HOLD_ROUNDS); } // queue: the hold waits for every claim, but never more than 60 s in all
  else if (rec.iv.length >= MAX_HOLDS_PER_GAME) { return false; } // 1.17.12: at 500 holds a game stops opening new holds (the claim is still stored, the game does not pause for it)
  else { const start = r + lead; rec.iv.push({ start, cap: start + MAX_HOLD_ROUNDS, base: await decidedCount(env.DB, eid), k: 1, tLast: nowMs }); }
  await save(env.DB, eid, rec);
  return true;
}

/** Closes a hold whose claims are all decided (the game goes on, for everyone, after the same lead) or whose 60 seconds are up. Returns the hold intervals now in force. */
export async function claimHolds(env: any, eid: string, nowMs: number): Promise<PauseInterval[]> {
  const rec = await load(env.DB, eid); if (!rec.iv.length) return [];
  const open = rec.iv.find((h) => h.end === undefined);
  if (open) {
    const r = roundAt(nowMs), lead = (await readPublished({ get: async (k) => (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first())?.v ?? null, put: async () => {} }, eid))?.leadRounds ?? 10;
    const done = (await decidedCount(env.DB, eid)) - open.base >= open.k;
    if (done) { open.end = Math.min(open.cap, Math.max(open.start + 1, roundAt(nowMs + 2400) + 1)); await save(env.DB, eid, rec); }
    else if (r >= open.cap) { open.end = open.cap; await save(env.DB, eid, rec); }
  }
  return asIv(rec);
}
/** The holds as last stored (no clock): what the server's own call times use. */
export async function storedHolds(env: any, eid: string): Promise<PauseInterval[]> { return asIv(await load(env.DB, eid)); }
