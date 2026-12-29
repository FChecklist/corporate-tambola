// Project CORP_TAMBOLA, Housie 1.17.24, 24 Dec 2026 (REG-S1203 audit findings 2 and 3): the hold waits for each claim by itself.
// Claim hold (owner order, 1 Nov 2026): while a claim is being checked the game waits for everyone, then goes on for everyone.
// The hold is written here as plain pause intervals (beacon rounds) and published with the control file every phone already polls,
// so every phone and the server work out the same call times (identical logs). It starts a few rounds after the claim (the same lead the
// Organizer's pause has, so no phone shows a number the hold should have stopped), ends when the claim is decided (a winner settled or a false claim
// recorded) or after 60 seconds at most, and never stays stuck. Off unless env.CLAIM_HOLD === "1". The Organizer's and Hosts' Pause / Resume is untouched.
import { MAX_HOLD_ROUNDS, MAX_HOLDS_PER_GAME, readPublished, type PauseInterval } from "../../../packages/beacon/src/control";
import { roundAt } from "../../../packages/beacon/src/index";

/** A claim a hold is waiting for. `n` is how many prize positions its house has. */
export interface Waiting { pid: string; pattern: string; round: number; n: number; at?: number }
interface Hold { start: number; cap: number; w?: Waiting[]; end?: number }
interface Rec { iv: Hold[] }
const key = (eid: string) => `chold/${eid}`;
export const claimHoldOn = (env: any) => env?.CLAIM_HOLD === "1";

async function load(db: any, eid: string): Promise<Rec> {
  // A failed read must fail the request, never read as "no holds": the next save would then replace the stored holds and the claims they wait for.
  const r = await db.prepare("SELECT v FROM kv WHERE k=?").bind(key(eid)).first(); return r ? (JSON.parse(r.v) as Rec) : { iv: [] };
}
const save = (db: any, eid: string, rec: Rec) => db.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(key(eid), JSON.stringify({ iv: rec.iv }) /* keep EVERY hold of the game: dropping old ones moved already-called numbers on phones (1.17.12) */).run();
/** The claims still unchecked. Each claim is matched to its OWN decision, so another claim's or prize's decision never counts for it.
 *  Checked means: its ticket is among the winners of that house, or every position of the house is taken, or its own false claim was recorded after it.
 *  Two reads in all, however many claims wait. */
async function unchecked(db: any, eid: string, w: Waiting[]): Promise<Waiting[]> {
  const won = ((await db.prepare("SELECT round,pattern,pids FROM settled WHERE eid=?").bind(eid).all()).results ?? []) as { round: number; pattern: string; pids: string }[];
  const bad = ((await db.prepare("SELECT pid,pattern,round,at_ms FROM bogey WHERE eid=? AND at_ms>=?").bind(eid, Math.min(...w.map((c) => c.at ?? 0))).all()).results ?? []) as { pid: string; pattern: string; round: number; at_ms: number }[];
  return w.filter((c) => {
    const rows = won.filter((x) => x.round === c.round && x.pattern === c.pattern);
    return !(rows.length >= c.n || rows.some((x) => (JSON.parse(x.pids) as string[]).includes(c.pid)) || bad.some((x) => x.pid === c.pid && x.pattern === c.pattern && x.round === c.round && x.at_ms >= (c.at ?? 0)));
  });
}
const asIv = (rec: Rec): PauseInterval[] => rec.iv.map((h) => ({ start: h.start, end: h.end ?? h.cap })).filter((i) => i.end > i.start);

/** Claims were stored: open a hold that waits for each of them (or, if one is open, queue them behind it). */
export async function startClaimHold(env: any, eid: string, nowMs: number, claims: Waiting[]): Promise<boolean> {
  if (!claimHoldOn(env) || !claims.length) return false;
  const f = await readPublished({ get: async (k) => (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first())?.v ?? null, put: async () => {} }, eid);
  if (!f || (f as any).startOnly) return false; // phones can hear a hold only through the control file, and a big game has none
  const waiting = await unchecked(env.DB, eid, claims.map((c) => ({ ...c, at: nowMs })));
  if (!waiting.length) return false; // every one of these prizes is already decided: nothing to wait for
  const rec = await load(env.DB, eid), r = roundAt(nowMs), lead = f.leadRounds || 10;
  let open = rec.iv.find((h) => h.end === undefined);
  if (open && r >= open.cap) { open.end = open.cap; delete open.w; open = undefined; } // its 60 seconds are over although no phone has asked since: these claims need a hold of their own
  if (open) { (open.w ??= []).push(...waiting); open.cap = Math.min(Math.max(open.cap, r + lead + MAX_HOLD_ROUNDS - 1), open.start + MAX_HOLD_ROUNDS); } // queue: the hold waits for every claim, but never more than 60 s in all
  else if (rec.iv.length >= MAX_HOLDS_PER_GAME) { return false; } // 1.17.12: at 500 holds a game stops opening new holds (the claim is still stored, the game does not pause for it)
  else { const start = r + lead; rec.iv.push({ start, cap: start + MAX_HOLD_ROUNDS, w: waiting }); }
  await save(env.DB, eid, rec);
  return true;
}

/** Closes a hold whose claims are all decided (the game goes on, for everyone, after the same lead) or whose 60 seconds are up. Returns the hold intervals now in force. */
export async function claimHolds(env: any, eid: string, nowMs: number): Promise<PauseInterval[]> {
  const rec = await load(env.DB, eid); if (!rec.iv.length) return [];
  const open = rec.iv.find((h) => h.end === undefined);
  if (open) {
    const r = roundAt(nowMs), lead = (await readPublished({ get: async (k) => (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first())?.v ?? null, put: async () => {} }, eid))?.leadRounds ?? 10;
    const done = !!open.w && !(await unchecked(env.DB, eid, open.w)).length; /* a hold stored without its claim list just runs to its cap */
    if (done) { delete open.w; open.end = Math.min(open.cap, Math.max(open.start + 1, roundAt(nowMs + 2400) + 1)); await save(env.DB, eid, rec); }
    else if (r >= open.cap) { delete open.w; open.end = open.cap; await save(env.DB, eid, rec); }
  }
  return asIv(rec);
}
/** The holds as last stored (no clock): what the server's own call times use. */
export async function storedHolds(env: any, eid: string): Promise<PauseInterval[]> { return asIv(await load(env.DB, eid)); }
