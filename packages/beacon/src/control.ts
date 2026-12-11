// Signed organizer control messages (pause / resume / extend / stop) for the zero-server design.
//
// No server pushes anything to phones. The organizer's console signs a tiny message with an Ed25519 key whose PUBLIC half is fixed
// at engagement creation. Phones fetch the whole (tiny) log from one cached static file, verify every signature themselves, and
// apply it with a pure function. Because the beacon round (not any clock) is the only time reference, every phone that holds the
// same log computes the same call rounds, hence the same numbers.
//
// This file has no dependency on the beacon/BLS code so it can be bundled alone for the organizer console and the phone.
import { ed25519 } from "@noble/curves/ed25519";

export const PERIOD_SEC = 3; // drand quicknet period; the unit of every "round" below

/**
 * "next" = the Host's button in host mode ("A Host presses a button for each number"). The ORDER of the numbers is still fixed by the public beacon:
 * a press only decides WHEN the next number is released. It is signed `NEXT_LEAD_ROUNDS` rounds before the beacon round whose randomness makes the
 * number, so the randomness is still unknown to everybody (the Host included) at the moment of the press. Nobody can choose a number.
 */
export type ControlAction = "pause" | "resume" | "extend" | "stop" | "next" | "go";
/**
 * "go" = the Start button of a game whose start is manual (startMode "manual"). It is signed like every other message, `leadRounds` (or more) before the round it names, so every
 * phone has it before that round arrives. The named round is the moment the game begins: with the software calling, number 1 is called in exactly that round and the rest follow at the
 * chosen speed; with a Host calling, the Host's first press may come from that round on. Before the Start nothing at all is called, and the randomness of every later round is still
 * unknown to everybody when Start is pressed, so no number can be chosen or predicted. It can only be pressed once, and not before the scheduled time.
 */
export const NEXT_LEAD_ROUNDS = 2; // 6 s: the round a press names is not published yet when the press is signed
/** At most this many Hosts' console keys may sign beside the organizer's own (the team has at most 5 Hosts). */
export const MAX_HOST_KEYS = 5;

export interface UnsignedControl {
  engagementId: string;
  /** 1, 2, 3 ... with no gaps. Replays and reordering cannot change the result (see acceptLog). */
  seq: number;
  action: ControlAction;
  /** Beacon round at which the action takes effect. */
  atBeaconRound: number;
  /** Latest beacon round the organizer's console had seen when signing. Used to enforce the safety lead below. */
  signedAtRound: number;
  /** pause/extend only: beacon round at which the pause ends by itself (a timed break). Omit for an open-ended pause. */
  untilRound?: number;
}
export interface ControlMsg extends UnsignedControl { sig: string }

/** A gap the Host must leave before press number `at` (0-based call index over all rounds): a brand break, or the intermission before a later round. */
export interface HostGap { at: number; rounds: number }
export interface ControlConfig {
  /** Ed25519 public key (raw, 32 bytes, hex), fixed at engagement creation. */
  pubKey: string;
  /** An open-ended pause ends by itself after this many rounds, so a lost organizer cannot freeze a room forever. */
  maxPauseRounds: number;
  /** Minimum distance, in rounds, between signing and a pause/stop/extend taking effect. See deriveSafety. */
  leadRounds: number;
  /** The Hosts' own console keys (each registered once, from the Host's own browser): they may sign like the organizer's key. */
  hostKeys?: string[];
  /** Who calls the numbers: the software at the chosen speed (auto, the default) or a Host pressing a button for each number (host). */
  callMode?: "auto" | "host";
  /** How the game begins: by itself at the scheduled time (auto, the default) or when a Host / the organizer presses Start (manual: nothing is called before a "go" message). */
  startMode?: "auto" | "manual";
  /** Manual start: the scheduled start round; a Start signed before it is refused (to start earlier, change the start time first). */
  startNotBefore?: number;
  /** A big game (above PAUSE_MAX_PARTICIPANTS): only Start exists. Pause, resume, extend and end are refused: phones ask too rarely for them to be safe. */
  startOnly?: boolean;
  /** The first number after a Resume comes a full gap later (owner ruling Q2, 2026-10-29). Set in the control file when the key is registered, so a game whose key was registered earlier keeps the schedule its players already saw and its log still reproduces. */
  fullGap?: boolean;
  /** Host mode: the breaks and intermissions a press has to wait for, and how many presses there can be at most (90 per round). From the game's public settings, see hostGapsFor. */
  hostGaps?: HostGap[];
  maxNexts?: number;
}
/** The gaps for host mode from the game's public settings: every brand break (after N numbers, for its seconds) and the intermission before each later round. Every phone and the store compute the same list. */
export function hostGapsFor(breaks: readonly { after: number; seconds: number }[], rounds = 1, intermissionRounds = 30): HostGap[] {
  const out: HostGap[] = breaks.map((b) => ({ at: b.after, rounds: b.seconds / PERIOD_SEC }));
  for (let r = 2; r <= rounds; r++) out.push({ at: (r - 1) * 90, rounds: intermissionRounds });
  return out.sort((a, b) => a.at - b.at);
}

export const MAX_TIMED_PAUSE_ROUNDS = 28_800; // 24 h

/* ---------------- keys and signatures (WebCrypto Ed25519, noble as the fallback) ---------------- */

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h: string) => { if (!/^([0-9a-f]{2})+$/i.test(h)) throw new Error("bad hex"); return Uint8Array.from(h.match(/../g)!, (x) => parseInt(x, 16)); };
const subtle = (): SubtleCrypto | null => (globalThis.crypto && "subtle" in globalThis.crypto ? globalThis.crypto.subtle : null);

export function canonicalBytes(m: UnsignedControl): Uint8Array {
  if (/[|\s]/.test(m.engagementId) || !m.engagementId) throw new Error("engagementId must be non-empty with no spaces or |");
  return new TextEncoder().encode(`CTCTL1|${m.engagementId}|${m.seq}|${m.action}|${m.atBeaconRound}|${m.signedAtRound}|${m.untilRound ?? "-"}`);
}

/** The private key is a non-extractable CryptoKey by default: the browser can sign with it but nothing can read it out. */
export async function generateOrganizerKey(extractable = false): Promise<{ publicKeyHex: string; privateKey: CryptoKey }> {
  const s = subtle();
  if (!s) throw new Error("WebCrypto is not available here.");
  const pair = (await s.generateKey({ name: "Ed25519" } as any, extractable, ["sign", "verify"])) as CryptoKeyPair;
  return { publicKeyHex: hex(new Uint8Array(await s.exportKey("raw", pair.publicKey))), privateKey: pair.privateKey };
}

export async function signControl(privateKey: CryptoKey, m: UnsignedControl): Promise<ControlMsg> {
  const s = subtle();
  if (!s) throw new Error("WebCrypto is not available here.");
  const sig = new Uint8Array(await s.sign({ name: "Ed25519" } as any, privateKey, canonicalBytes(m) as BufferSource));
  return { ...m, sig: hex(sig) };
}

/** Sign with a raw 32-byte secret (tests, and browsers without WebCrypto Ed25519). */
export function signControlWithSecret(secretHex: string, m: UnsignedControl): ControlMsg {
  return { ...m, sig: hex(ed25519.sign(canonicalBytes(m), unhex(secretHex))) };
}

/** Public key for a raw 32-byte secret (tests and sims). */
export const publicKeyFromSecret = (secretHex: string): string => hex(ed25519.getPublicKey(unhex(secretHex)));

/** True when the message was signed by the organizer's key or by one of the registered Host keys. */
export async function verifyAnySig(cfg: Pick<ControlConfig, "pubKey" | "hostKeys">, m: ControlMsg): Promise<boolean> {
  for (const k of [cfg.pubKey, ...(cfg.hostKeys ?? [])]) if (await verifyControlSig(k, m)) return true;
  return false;
}
export async function verifyControlSig(pubKeyHex: string, m: ControlMsg): Promise<boolean> {
  try {
    if (!/^[0-9a-f]{128}$/i.test(m.sig)) return false;
    const msg = canonicalBytes(m), sig = unhex(m.sig), pub = unhex(pubKeyHex);
    const s = subtle();
    if (s) {
      try {
        const k = await s.importKey("raw", pub as BufferSource, { name: "Ed25519" } as any, false, ["verify"]);
        return await s.verify({ name: "Ed25519" } as any, k, sig as BufferSource, msg as BufferSource);
      } catch { /* this browser has no Ed25519 in WebCrypto: use the bundled implementation */ }
    }
    return ed25519.verify(sig, msg, pub);
  } catch {
    return false;
  }
}

/* ---------------- shape check ---------------- */

const isInt = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
export function wellFormed(x: any): x is ControlMsg {
  return !!x && typeof x === "object" && typeof x.engagementId === "string" && isInt(x.seq) && x.seq >= 1
    && ["pause", "resume", "extend", "stop", "next", "go"].includes(x.action) && isInt(x.atBeaconRound) && isInt(x.signedAtRound)
    && (x.untilRound === undefined || isInt(x.untilRound)) && typeof x.sig === "string";
}

/* ---------------- accepting a log from an untrusted place ---------------- */

/**
 * Turns whatever a CDN / mirror returned into the longest prefix of the real log it proves.
 *  - Messages with a bad signature, wrong engagement or malformed shape are dropped (a lying endpoint cannot invent anything).
 *  - Duplicates and replays are harmless: one message per seq, the first valid one seen wins.
 *  - Order does not matter: messages are sorted by seq. Applying stops at the first missing seq (a gap), so a truncated or
 *    selectively-withheld response can only make a phone know LESS, never something false.
 * `known` lets a phone merge a new response into what it already holds (an old, stale response never undoes anything).
 */
export async function acceptLogDetailed(cfg: ControlConfig, engagementId: string, incoming: unknown, known: readonly ControlMsg[] = []): Promise<{ log: ControlMsg[]; forged: number }> {
  const bySeq = new Map<number, ControlMsg>();
  for (const m of known) bySeq.set(m.seq, m);
  const list = Array.isArray(incoming) ? incoming : [];
  let forged = 0;
  for (const raw of list.slice(0, 500)) {
    if (!wellFormed(raw) || raw.engagementId !== engagementId) { forged++; continue; }
    const have = bySeq.get(raw.seq);
    if (have) { if (have.sig !== raw.sig) forged++; continue; } // a different message under a used seq is not believed
    if (await verifyAnySig(cfg, raw)) bySeq.set(raw.seq, raw); else forged++;
  }
  const log: ControlMsg[] = [];
  for (let s = 1; bySeq.has(s); s++) log.push(bySeq.get(s)!);
  return { log, forged };
}
export async function acceptLog(cfg: ControlConfig, engagementId: string, incoming: unknown, known: readonly ControlMsg[] = []): Promise<ControlMsg[]> {
  return (await acceptLogDetailed(cfg, engagementId, incoming, known)).log;
}

/* ---------------- applying a verified log: a pure function ---------------- */

export interface PauseInterval { start: number; end: number }
export interface ControlState {
  /** Disjoint, sorted: beacon rounds [start, end) during which no call is made. */
  intervals: PauseInterval[];
  /** After this beacon round no call is made (engagement stopped). null = not stopped. */
  stopRound: number | null;
  /** Messages that were validly signed but break a rule (too little lead, wrong state ...). They take no effect but still use their seq. */
  ignored: { seq: number; why: string }[];
  applied: number;
  /** Host mode: the beacon round of each number released so far, in order (call k over all rounds uses nextRounds[k]). Empty in auto mode. */
  nextRounds: number[];
  /** True when this game's numbers are released by a Host's presses (callMode "host"). */
  host: boolean;
  /** True when this game begins only when somebody presses Start (startMode "manual"). */
  manualStart: boolean;
  /** Manual start: the beacon round the Start named (the game begins in that round), or null while nobody has pressed Start. Always null in an automatic-start game. */
  goRound: number | null;
  /** True when the first number after a Resume waits a full gap (see ControlConfig.fullGap). Absent = the older rule: a pause pushes the later calls by exactly its length. */
  fullGap?: boolean;
}

interface Cur { start: number; until: number | null; endedAt: number | null }
const effEnd = (c: Cur, maxPause: number) => Math.min(c.endedAt ?? Infinity, c.until ?? c.start + maxPause);

/** The plain reasons a press is refused (shown to the Host as they are; the guide explains them). */
export const NEXT_REFUSALS = {
  auto: "In this game the software calls the numbers, so there is no button to press.",
  lead: "That press did not go through. Please press again.",
  paused: "The game is paused. Press Resume first, then the next number.",
  order: "One moment: the last number is still on its way to the phones.",
  gap: "Please wait: the break is still on. The next number can come when it ends.",
  done: "Every number has been called.",
  start: "Press Start first. The numbers begin after Start.",
  early: "Please wait a moment: the game is just starting.",
} as const;
/** The plain reason a pause, resume, extension or end is refused in a big game. */
export const BIG_GAME_REFUSAL = "Pause and End are available for games of up to 2,000 people. This game runs without them.";
/** The plain reasons a Start is refused. */
export const GO_REFUSALS = {
  auto: "This game starts by itself at the scheduled time, so there is no Start button. To start by pressing Start, change \"How does it start?\" first.",
  early: "The game cannot be started before its start time. To start earlier, change the start time first.",
  lead: "That press did not go through. Please press Start again.",
  again: "The game has already been started.",
} as const;

/** Why a message would take no effect, or null if it is valid in this state. Shared by the phone and the publisher. */
function check(m: ControlMsg, cfg: ControlConfig, cur: Cur | null, stopped: boolean, nexts: readonly number[], go: number | null, all: readonly Cur[] = cur ? [cur] : []): string | null {
  if (stopped) return "game already stopped";
  if (m.signedAtRound > m.atBeaconRound) return "takes effect before it was signed";
  if (cfg.startOnly && (m.action === "pause" || m.action === "resume" || m.action === "extend" || m.action === "stop")) return BIG_GAME_REFUSAL;
  const lead = m.atBeaconRound - m.signedAtRound;
  const paused = cur && cur.start <= m.atBeaconRound && m.atBeaconRound < effEnd(cur, cfg.maxPauseRounds);
  switch (m.action) {
    case "next": {
      if (cfg.callMode !== "host") return NEXT_REFUSALS.auto;
      if (lead !== NEXT_LEAD_ROUNDS || m.untilRound !== undefined) return NEXT_REFUSALS.lead; // exactly the lead: the round is still unknown when signed, and the number comes as soon as it can
      if (paused || all.some((c) => c.start <= m.atBeaconRound && m.atBeaconRound < effEnd(c, cfg.maxPauseRounds))) return NEXT_REFUSALS.paused; // inside ANY pause, not only the latest one (a second pause can begin exactly where the first ends, and a press named for a round of the first one must not be released)
      if (cfg.startMode === "manual") { if (go === null) return NEXT_REFUSALS.start; if (m.atBeaconRound < go) return NEXT_REFUSALS.early; } // a manual start: the Host's first press comes after Start, from the round Start named
      const k = nexts.length, prev = k ? nexts[k - 1]! : -1;
      if (k >= (cfg.maxNexts ?? 450)) return NEXT_REFUSALS.done;
      if (m.atBeaconRound <= prev) return NEXT_REFUSALS.order;
      const gap = (cfg.hostGaps ?? []).find((g) => g.at === k);
      if (gap && k > 0 && m.atBeaconRound < prev + 1 + gap.rounds) return NEXT_REFUSALS.gap; // the break (or intermission) shows after the previous number for its full length first
      return null;
    }
    case "go":
      if (cfg.startMode !== "manual") return GO_REFUSALS.auto;
      if (go !== null) return GO_REFUSALS.again;
      if (cfg.startNotBefore !== undefined && m.signedAtRound < cfg.startNotBefore) return GO_REFUSALS.early;
      if (lead < cfg.leadRounds || m.untilRound !== undefined) return GO_REFUSALS.lead;
      return null;
    case "pause":
      if (lead < cfg.leadRounds) return `pause needs at least ${cfg.leadRounds} rounds of lead`;
      if (cur && m.atBeaconRound < effEnd(cur, cfg.maxPauseRounds)) return "already paused";
      if (m.untilRound !== undefined && (m.untilRound <= m.atBeaconRound || m.untilRound - m.atBeaconRound > MAX_TIMED_PAUSE_ROUNDS)) return "bad pause end";
      return null;
    case "resume":
      if (!paused || !cur) return "not paused";
      if (lead < 1) return "resume must be after it was signed";
      return m.atBeaconRound > cur.start ? null : "resume before the pause began";
    case "extend":
      if (!cur || !paused) return "not paused";
      if (cur.endedAt !== null) return "pause already ending";
      if (lead < cfg.leadRounds) return `extend needs at least ${cfg.leadRounds} rounds of lead`;
      if (m.untilRound === undefined || m.untilRound - m.atBeaconRound > MAX_TIMED_PAUSE_ROUNDS) return "extend needs a sensible end round";
      return m.untilRound > effEnd(cur, cfg.maxPauseRounds) ? null : "extend must move the end later";
    case "stop":
      return lead >= cfg.leadRounds ? null : `stop needs at least ${cfg.leadRounds} rounds of lead`;
  }
}

/** Claim holds (the server's, not signed): the game waits while a claim is checked. They join the Organizer's pauses as ordinary pause intervals, so every phone and the server work out the same call times. */
export const MAX_HOLD_ROUNDS = 20; // 60 s: a hold can never keep a game stuck
// 1.17.12 audit decision (owner, 10 Dec 2026): at most 500 holds per game, the SAME number on the server and on the phone.
// The server stops opening new holds at 500 (claims are still stored); the phone keeps the first 500 it is sent. The server never stores more, so both see one list.
export const MAX_HOLDS_PER_GAME = 500;
export function cleanHolds(x: unknown): PauseInterval[] {
  if (!Array.isArray(x)) return [];
  const out: PauseInterval[] = [];
  for (const h of x.slice(0, MAX_HOLDS_PER_GAME)) { /* 1.17.12: the same cap as the server, so phones and server agree */ const a = (h as any)?.start, b = (h as any)?.end; if (Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b > a && b - a <= MAX_HOLD_ROUNDS + 1) out.push({ start: a, end: b }); }
  return out;
}
function withHolds(ivs: PauseInterval[], holds: readonly PauseInterval[]): PauseInterval[] {
  if (!holds.length) return ivs;
  const all = [...ivs, ...holds].sort((a, b) => a.start - b.start || a.end - b.end), out: PauseInterval[] = [];
  for (const i of all) { const l = out[out.length - 1]; if (l && i.start <= l.end) l.end = Math.max(l.end, i.end); else out.push({ ...i }); }
  return out;
}
export function resolveControl(cfg: ControlConfig, log: readonly ControlMsg[], holds: readonly PauseInterval[] = []): ControlState {
  const ivs: Cur[] = [];
  let cur: Cur | null = null, stop: number | null = null, applied = 0, goAt: number | null = null;
  const ignored: ControlState["ignored"] = [], nextRounds: number[] = [];
  for (const m of [...log].sort((a, b) => a.seq - b.seq)) {
    const why = check(m, cfg, cur, stop !== null, nextRounds, goAt, ivs);
    if (why) { ignored.push({ seq: m.seq, why }); continue; }
    applied++;
    if (m.action === "pause") { cur = { start: m.atBeaconRound, until: m.untilRound ?? null, endedAt: null }; ivs.push(cur); }
    else if (m.action === "resume") cur!.endedAt = m.atBeaconRound;
    else if (m.action === "extend") cur!.until = m.untilRound!;
    else if (m.action === "next") nextRounds.push(m.atBeaconRound);
    else if (m.action === "go") goAt = m.atBeaconRound;
    else stop = m.atBeaconRound;
  }
  return { intervals: withHolds(ivs.map((c) => ({ start: c.start, end: effEnd(c, cfg.maxPauseRounds) })), cfg.callMode === "host" ? [] : holds), stopRound: stop, ignored, applied, nextRounds, host: cfg.callMode === "host", manualStart: cfg.startMode === "manual", goRound: goAt, ...(cfg.fullGap ? { fullGap: true } : {}) };
}

/** 1.17.3: true when the game is waiting ONLY because a claim is being checked at this round (a claim hold covers it and no Organizer pause does). The big screen, the number board, the Organizer's screen and the game log use it to say "a claim is being checked" instead of "paused by the Organizer". Never in host-call mode (holds do not apply there). */
export function claimHoldNow(cfg: ControlConfig, log: readonly ControlMsg[], holds: readonly PauseInterval[], round: number | null): boolean {
  if (round === null || cfg.callMode === "host" || !holds.some((h) => round >= h.start && round < h.end)) return false;
  return !resolveControl(cfg, log).intervals.some((i) => round >= i.start && round < i.end);
}

/** True while a pause is in force at the given beacon round. */
export const pausedAt = (s: ControlState, round: number) => s.intervals.some((i) => round >= i.start && round < i.end);

/**
 * Host mode: the beacon round of call `k` (0-based, over all rounds) is the round of the k-th press. Infinity = not pressed yet (a round that never
 * arrives, so every "is it due?" check simply waits), null = the game was stopped before it.
 */
export function hostCallRound(s: ControlState, k: number): number | null {
  const r = s.nextRounds[k];
  if (r !== undefined) return s.stopRound !== null && r >= s.stopRound ? null : r;
  return s.stopRound !== null ? null : Infinity;
}

/** The most calls a game can have (5 rounds of 90): how far the full-gap search below ever has to look. */
const MAX_CALLS = 450;
const shiftCache = new Map<string, number[]>();
/**
 * How far each pause pushes the calls after it (owner ruling Q2, 2026-10-29): the length of the pause PLUS whatever is needed so that the first number after the
 * Resume comes a FULL gap (`stride` rounds, 12 s at the normal speed) after the Resume, not the part of a gap that was left when the pause began.
 * `base(k)` is call k's round before any pause (increasing in k). The pauses are applied in order, each to the calls already pushed by the earlier ones.
 * A pause that began long before the next call was due (a break, an intermission) needs no extra: that call was already more than a full gap away.
 */
export function pauseShifts(ivs: readonly PauseInterval[], stride: number, base: (k: number) => number, key: string, fullGap = true): number[] {
  if (!fullGap) return ivs.map((i) => i.end - i.start); // a game from before the full-gap rule: a pause pushes the later calls by exactly its length
  const ck = `${key}|${stride}|${ivs.map((i) => `${i.start}-${i.end}`).join(",")}`;
  const hit = shiftCache.get(ck); if (hit) return hit;
  const sh: number[] = [];
  for (let j = 0; j < ivs.length; j++) {
    const s = ivs[j]!.start, len = ivs[j]!.end - s;
    let first = -1; // the first call this pause moves (the first one due at or after its start, after the earlier pauses)
    for (let k = 0; k < MAX_CALLS; k++) { let a = base(k); for (let m = 0; m < j; m++) if (a >= ivs[m]!.start) a += sh[m]!; if (a >= s) { first = a; break; } }
    sh.push(first < 0 ? len : len + Math.max(0, stride - (first - s)));
  }
  if (shiftCache.size > 200) shiftCache.clear();
  shiftCache.set(ck, sh);
  return sh;
}
/**
 * The pauses that can move a call. In a game with a manual start, a pause that was already over before the round Start named (it ended at or before that round) moves nothing:
 * number 1 comes in exactly the Start round, and the later calls follow at the chosen speed. A pause that is still in force at the Start round, or begins later, counts as usual.
 */
export function schedulePauses(s: Pick<ControlState, "intervals" | "manualStart" | "goRound">): readonly PauseInterval[] {
  const go = s.goRound;
  return s.manualStart && go !== null ? s.intervals.filter((i) => i.end > go) : s.intervals;
}
/** Applies `pauseShifts` to one call: its base round, pushed by every pause that starts at or before it. */
export function pushedByPauses(a: number, ivs: readonly PauseInterval[], shifts: readonly number[]): number {
  for (let j = 0; j < ivs.length; j++) if (a >= ivs[j]!.start) a += shifts[j]!;
  return a;
}

/**
 * The beacon round call k uses. Without control messages this is start + k*stride (the existing schedule). Every pause pushes all later calls later by its length, and
 * the first call after the Resume waits a full `stride` after it (see pauseShifts), so the gap between calls is still `stride` rounds (a multiple of 3 s) afterwards.
 * Returns null when the engagement was stopped before that call. In host mode the k-th press decides it (hostCallRound).
 */
export function callRound(s: ControlState, startRound: number, strideRounds: number, k: number): number | null {
  if (s.host) return hostCallRound(s, k);
  if (s.manualStart) { if (s.goRound === null) return s.stopRound !== null ? null : Infinity; startRound = s.goRound; } // nothing is called until somebody presses Start; then number 1 comes in the round Start named
  const base = (j: number) => startRound + j * strideRounds;
  const ivs = schedulePauses(s);
  const a = ivs.length ? pushedByPauses(base(k), ivs, pauseShifts(ivs, strideRounds, base, `L${startRound}`, s.fullGap === true)) : base(k);
  return s.stopRound !== null && a >= s.stopRound ? null : a;
}

/** All call rounds for calls 0..count-1 (null entries only at the end, after a stop). */
export function scheduleWithControl(s: ControlState, startRound: number, strideRounds: number, count: number): (number | null)[] {
  return Array.from({ length: count }, (_, k) => callRound(s, startRound, strideRounds, k));
}

/* ---------------- how fresh must a phone's view be? ---------------- */

export interface SafetyInput { pollMaxSec: number; cacheTtlSec: number; latencySec: number; missedPollsTolerated: number }
export interface Safety { holdAfterRounds: number; leadRounds: number; giveUpRounds: number; worstNormalAgeSec: number; pollMaxSec: number }

/**
 * The rule that makes a late discovery impossible. A phone reveals new calls only while its last good fetch is at most
 * `holdAfterRounds` old. A pause signed just after that fetch's snapshot takes effect `leadRounds` after signing, and
 * leadRounds*3 > holdAfter*3 + cacheTtl + margin, so any call that phone reveals is earlier than the pause. Hence nobody ever
 * shows a number that a pause (which they could not yet have seen) would have prevented.
 */
export function deriveSafety(i: SafetyInput): Safety {
  const ceil3 = (s: number) => Math.ceil(s / PERIOD_SEC);
  const worst = i.pollMaxSec + i.cacheTtlSec + i.latencySec;
  const holdAfter = ceil3(worst + i.missedPollsTolerated * i.pollMaxSec);
  const lead = holdAfter + ceil3(i.cacheTtlSec) + 2; // snapshot staleness + publish latency margin
  return { holdAfterRounds: holdAfter, leadRounds: lead, giveUpRounds: Math.max(holdAfter * 6, 60), worstNormalAgeSec: worst, pollMaxSec: i.pollMaxSec };
}
/** The two profiles we recommend. */
export const SAFETY_STANDARD = deriveSafety({ pollMaxSec: 12, cacheTtlSec: 3, latencySec: 3, missedPollsTolerated: 1 }); // poll 9 s +/- 3
export const SAFETY_FAST = deriveSafety({ pollMaxSec: 7, cacheTtlSec: 3, latencySec: 3, missedPollsTolerated: 1 }); // poll 6 s +/- 1

/**
 * The free plan allows about 100,000 Worker requests a day, and every phone asks "any pause?" on a timer. So the bigger the engagement, the slower
 * the timer, and the longer a pause takes to reach phones (it always takes effect `leadRounds` after signing, so nobody ever sees a number a pause
 * should have prevented). Planning figure: one engagement may use about 40,000 requests for this, over about 20 minutes.
 */
export const SAFETY_LEAN30 = deriveSafety({ pollMaxSec: 36, cacheTtlSec: 3, latencySec: 3, missedPollsTolerated: 1 }); // phones ask about every 27 to 36 s
export const SAFETY_LEAN60 = deriveSafety({ pollMaxSec: 72, cacheTtlSec: 3, latencySec: 3, missedPollsTolerated: 1 }); // about every 54 to 72 s
/**
 * BIG GAMES (above PAUSE_MAX_PARTICIPANTS): only a Start button exists (no pause, no end), so the control file is asked for rarely and the Start LEAD is long. The same maths as every profile above:
 *   a phone asks about every 0.75..1.0 x pollMaxSec, the shared copy is at most cacheTtlSec old, the answer takes latencySec, and one asked-for answer may be missed;
 *   holdAfterRounds = that whole worst age (a phone reveals numbers only while its last good answer is that fresh) and leadRounds = holdAfterRounds + cache + 2.
 * PROOF that no phone can show number 1 before it knows about Start: a manual-start game has NO call rounds at all until a verified "go" message is in the phone's log (callRound is Infinity), so a phone that has
 * not heard shows nothing. PROOF that they all begin together: Start names a round at least leadRounds after the round it was signed in, and leadRounds exceeds the slowest phone's asking cadence plus the cache and
 * the latency, so every phone that is online has the message before that round arrives; a phone that was offline or slow keeps "hold" (it reveals nothing without a fresh answer) and then catches up on the same
 * numbers like a late joiner. Nobody, the Host included, can know the randomness of the named round when signing: it is at least leadRounds in the future.
 */
export const SAFETY_BIG10K = deriveSafety({ pollMaxSec: 90, cacheTtlSec: 3, latencySec: 3, missedPollsTolerated: 1 }); // 2,001 to 10,000 people: about every 67 to 90 s, Start lead about 3.3 minutes
export const SAFETY_BIG = deriveSafety({ pollMaxSec: 120, cacheTtlSec: 3, latencySec: 3, missedPollsTolerated: 1 }); // above 10,000 people: about every 90 to 120 s, Start lead about 4.3 minutes
export const ALL_SAFETIES: Safety[] = [SAFETY_FAST, SAFETY_STANDARD, SAFETY_LEAN30, SAFETY_LEAN60, SAFETY_BIG10K, SAFETY_BIG];
export const PAUSE_MAX_PARTICIPANTS = 2000;
/** A Host calling the numbers and/or a Start button need signed control messages for every phone; above this size only Auto Start + Auto Play is allowed (phones work the numbers out from the public beacon with almost no server work). Pause keeps PAUSE_MAX_PARTICIPANTS. */
export const MANUAL_MAX_PARTICIPANTS = 1000;
/** The pause profile for an engagement of this size, or null when it is too large for a pause to be affordable on the free plan. */
export function safetyForCap(cap: number, fast = false): Safety | null {
  if (cap <= 250) return fast ? SAFETY_FAST : SAFETY_STANDARD;
  if (cap <= 1000) return SAFETY_LEAN30;
  if (cap <= PAUSE_MAX_PARTICIPANTS) return SAFETY_LEAN60;
  return null;
}

/**
 * The profile of the control file for a game that can press Start: up to PAUSE_MAX_PARTICIPANTS the same as the pause profile; above it the BIG profiles (Start only: `startOnly` in the file, no pause, resume, extend or end).
 */
export function startSafetyForCap(cap: number): { safety: Safety; startOnly: boolean } {
  const s = safetyForCap(cap);
  if (s) return { safety: s, startOnly: false };
  return { safety: cap <= 10_000 ? SAFETY_BIG10K : SAFETY_BIG, startOnly: true };
}

export type Mode = "live" | "hold" | "blind";

/**
 * The phone side. Holds the verified log and decides whether it may reveal new calls right now.
 *  live  - control state is fresh: reveal calls as their rounds arrive.
 *  hold  - the endpoint has been silent/lying too long: keep tracking the beacon but do NOT reveal new calls ("checking with the organizer").
 *  blind - every attempt failed for giveUpRounds in a row: assume no control messages exist and carry on, visibly flagged. If a pause turns out to have
 *          been issued meanwhile, the phone re-derives from the full log; its canonical log still equals everyone else's.
 */
export class ControlTracker {
  log: ControlMsg[] = [];
  lastGoodRound: number;
  /** Round of the first failed attempt in the current unbroken run of failures; null while attempts succeed or none were made. */
  failingSince: number | null = null;
  private resolved: ControlState;
  holds: PauseInterval[] = []; holdsVer = 0;
  constructor(public cfg: ControlConfig, public engagementId: string, public safety: Safety, joinedAtRound: number) {
    this.lastGoodRound = joinedAtRound - safety.holdAfterRounds - 1; // a fresh phone has heard nothing: it holds until its first good fetch (and goes blind only after giveUpRounds)
    this.resolved = resolveControl(cfg, []);
  }
  get state(): ControlState { return this.resolved; }
  /** The game's rules changed before the start (another mode or time): take them and work the log out again. */
  reconfigure(patch: Partial<ControlConfig>) { Object.assign(this.cfg, patch); this.resolved = resolveControl(this.cfg, this.log, this.holds); }
  /** `body` is the parsed JSON of the control endpoint (or anything at all if it lied). Returns true if it was a good, verifiable answer. */
  async ingest(nowRound: number, body: unknown): Promise<boolean> {
    const b = body as { engagementId?: unknown; messages?: unknown } | null;
    if (!b || typeof b !== "object" || b.engagementId !== this.engagementId || !Array.isArray(b.messages)) return this.failed(nowRound);
    const { log, forged } = await acceptLogDetailed(this.cfg, this.engagementId, b.messages, this.log);
    if (forged > 0) return this.failed(nowRound); // anything forged in the answer: treat the whole answer as a lie (nothing from it is applied)
    const holds = cleanHolds((b as any).holds), sameHolds = JSON.stringify(holds) === JSON.stringify(this.holds);
    if (log.length !== this.log.length || !sameHolds) { this.log = log; if (!sameHolds) { this.holds = holds; this.holdsVer++; } this.resolved = resolveControl(this.cfg, log, this.holds); }
    this.lastGoodRound = nowRound;
    this.failingSince = null;
    return true;
  }
  /** Call when a poll got no usable answer at all (network error, outage, bad status). Always returns false. */
  failed(nowRound: number): false { if (this.failingSince === null) this.failingSince = nowRound; return false; }
  mode(nowRound: number): Mode {
    if (nowRound - this.lastGoodRound <= this.safety.holdAfterRounds) return "live";
    // Blind only after a long unbroken run of FAILED attempts. A phone that was simply offline made no attempts, so it cannot go blind (it cannot reveal anything either).
    return this.failingSince !== null && nowRound - this.failingSince >= this.safety.giveUpRounds ? "blind" : "hold";
  }
  callRound(startRound: number, strideRounds: number, k: number) { return callRound(this.resolved, startRound, strideRounds, k); }
}

/* ---------------- publishing (shared by the local server and a Cloudflare Worker) ---------------- */

export interface KV { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<void> }
export interface PublishedFile { v: 1; /** The claim holds in force (server-written, see claimhold.ts). */ holds?: PauseInterval[]; engagementId: string; pubKey: string; maxPauseRounds: number; leadRounds: number; messages: ControlMsg[]; /** The Hosts' console keys that may sign too (see addHostKey). */ hostKeys?: string[]; /** A big game: only Start exists (no pause or end). */ startOnly?: boolean; /** Written when the key is registered: the first number after a Resume waits a full gap (see ControlConfig.fullGap). Absent in files registered before the rule. */ fullGap?: true }

const fileKey = (id: string) => `control/${id}.json`;
export async function readPublished(kv: KV, engagementId: string): Promise<PublishedFile | null> {
  const t = await kv.get(fileKey(engagementId));
  return t ? (JSON.parse(t) as PublishedFile) : null;
}
/** The game's public settings a control file needs beside the keys: who calls the numbers, and the breaks / rounds a press has to respect. */
export interface GameOpts { callMode?: "auto" | "host"; startMode?: "auto" | "manual"; /** the scheduled start round (a Start before it is refused) */ startNotBefore?: number; breaks?: readonly { after: number; seconds: number }[]; rounds?: number }
/** The host-mode part of a ControlConfig from the game's public settings (empty in auto mode). */
export const hostControlOf = (game?: GameOpts): Pick<ControlConfig, "callMode" | "hostGaps" | "maxNexts" | "startMode" | "startNotBefore"> => ({
  ...(game?.callMode === "host" ? { callMode: "host" as const, hostGaps: hostGapsFor(game.breaks ?? [], game.rounds ?? 1), maxNexts: 90 * (game.rounds ?? 1) } : { callMode: "auto" as const, hostGaps: [], maxNexts: 0 }),
  startMode: game?.startMode === "manual" ? "manual" as const : "auto" as const,
  startNotBefore: game?.startMode === "manual" ? game.startNotBefore : undefined,
});
export const cfgOf = (f: PublishedFile, game?: GameOpts): ControlConfig => ({
  pubKey: f.pubKey, maxPauseRounds: f.maxPauseRounds, leadRounds: f.leadRounds, ...(f.hostKeys?.length ? { hostKeys: f.hostKeys } : {}), ...(f.startOnly ? { startOnly: true } : {}), ...(f.fullGap ? { fullGap: true } : {}),
  ...(game?.callMode === "host" || game?.startMode === "manual" ? hostControlOf(game) : {}),
});

/** Adds a Host's own console key (registered from the Host's browser) as a second signer. Only the store's own access check decides WHO may call this. */
export async function addHostKey(kv: KV, engagementId: string, pubKeyHex: string): Promise<{ ok: true; added: boolean } | { ok: false; error: string }> {
  if (!/^[0-9a-f]{64}$/i.test(pubKeyHex)) return { ok: false, error: "The public key must be 32 bytes in hex." };
  const f = await readPublished(kv, engagementId);
  if (!f) return { ok: false, error: "No key is registered for this game." };
  const k = pubKeyHex.toLowerCase(), have = f.hostKeys ?? [];
  if (k === f.pubKey || have.includes(k)) return { ok: true, added: false };
  if (have.length >= MAX_HOST_KEYS) return { ok: false, error: `At most ${MAX_HOST_KEYS} Host keys can sign for one game.` };
  f.hostKeys = [...have, k];
  await kv.put(fileKey(engagementId), JSON.stringify(f));
  return { ok: true, added: true };
}

/** Registers the engagement's public key, once. Nobody (including the server) can swap it afterwards. */
export async function registerKey(kv: KV, engagementId: string, pubKeyHex: string, safety: Safety = SAFETY_STANDARD, maxPauseRounds = 600, opts: { startOnly?: boolean } = {}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!/^[0-9a-f]{64}$/i.test(pubKeyHex)) return { ok: false, error: "The public key must be 32 bytes in hex." };
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(engagementId)) return { ok: false, error: "Bad game id." };
  if (await readPublished(kv, engagementId)) return { ok: false, error: "A key is already registered for this game and cannot be changed." };
  const f: PublishedFile = { v: 1, engagementId, pubKey: pubKeyHex.toLowerCase(), maxPauseRounds, leadRounds: safety.leadRounds, messages: [], fullGap: true, ...(opts.startOnly ? { startOnly: true } : {}) };
  await kv.put(fileKey(engagementId), JSON.stringify(f));
  return { ok: true };
}

/**
 * Appends one signed message. Needs no login: the signature IS the authorisation, so a Worker in front of the store can be
 * completely open and still only ever accept the organizer's messages. Rejects (rather than silently ignoring) a message
 * that would take no effect, so the console tells the organizer immediately.
 */
export const STALE_ROUND_REFUSAL = "Not accepted: it names a round that has already begun, so its random number could already be known. Please press again.";
export async function publishControl(kv: KV, engagementId: string, msg: unknown, game?: GameOpts, nowRound?: number): Promise<{ ok: true; seq: number; duplicate?: boolean } | { ok: false; status: number; error: string }> {
  const f = await readPublished(kv, engagementId);
  if (!f) return { ok: false, status: 404, error: "No key is registered for this game." };
  if (!wellFormed(msg) || msg.engagementId !== engagementId) return { ok: false, status: 400, error: "Malformed control message." };
  const cfg = cfgOf(f, game);
  if (!(await verifyAnySig(cfg, msg))) return { ok: false, status: 403, error: "Signature does not match the organizer key." };
  const existing = f.messages.find((m) => m.seq === msg.seq);
  if (existing) return existing.sig === msg.sig ? { ok: true, seq: msg.seq, duplicate: true } : { ok: false, status: 409, error: "That sequence number is already used." };
  if (msg.seq !== f.messages.length + 1) return { ok: false, status: 409, error: `Next sequence number is ${f.messages.length + 1}.` };
  // FAIRNESS (250x10 game 4): `signedAtRound` is whatever the signer writes, so the lead rules above only compare a message with itself. The store knows the real clock: a message is accepted only if the round it
  // names has NOT begun yet (its beacon randomness is not published), or a signer who waited could look at the numbers the already-published rounds would give and name the round that gives the one they want.
  if (nowRound !== undefined && Number.isFinite(nowRound) && msg.atBeaconRound <= nowRound) return { ok: false, status: 422, error: msg.action === "next" || msg.action === "go" ? (msg.action === "next" ? NEXT_REFUSALS.lead : GO_REFUSALS.lead) : STALE_ROUND_REFUSAL };
  const after = resolveControl(cfg, [...f.messages, msg]);
  const bad = after.ignored.find((x) => x.seq === msg.seq);
  if (bad) return { ok: false, status: 422, error: msg.action === "next" || msg.action === "go" || bad.why === BIG_GAME_REFUSAL ? bad.why : `Not accepted: ${bad.why}.` }; // a press is refused in the Host's own words
  f.messages.push(msg);
  await kv.put(fileKey(engagementId), JSON.stringify(f));
  return { ok: true, seq: msg.seq };
}

/** What the console shows / what the AI link reads (no key material beyond the public key). */
export function describeControl(f: PublishedFile | null, nowRound?: number, game?: GameOpts) {
  if (!f) return { registered: false as const };
  const st = resolveControl(cfgOf(f, game), f.messages);
  return {
    registered: true as const, pubKey: f.pubKey, leadRounds: f.leadRounds, leadSeconds: f.leadRounds * PERIOD_SEC, maxPauseRounds: f.maxPauseRounds,
    messages: f.messages.map((m) => ({ seq: m.seq, action: m.action, atBeaconRound: m.atBeaconRound, untilRound: m.untilRound })),
    intervals: st.intervals, stopRound: st.stopRound, ignored: st.ignored, nextRounds: st.nextRounds, goRound: st.goRound,
    pausedNow: nowRound === undefined ? undefined : pausedAt(st, nowRound), stopped: nowRound === undefined || st.stopRound === null ? undefined : nowRound >= st.stopRound,
  };
}

/** Builds the next message for the console. `nowRound` must come from the beacon (utcNow), never the device clock. */
export function nextMessage(f: PublishedFile, nowRound: number, a: { action: ControlAction; inRounds?: number; pauseForRounds?: number; untilRound?: number; addRounds?: number }): UnsignedControl {
  const lead = a.action === "next" ? NEXT_LEAD_ROUNDS : a.action === "go" ? Math.max(f.leadRounds, a.inRounds ?? 0) : a.action === "resume" ? Math.max(1, a.inRounds ?? f.leadRounds) : Math.max(f.leadRounds, a.inRounds ?? 0);
  const at = nowRound + lead;
  const m: UnsignedControl = { engagementId: f.engagementId, seq: f.messages.length + 1, action: a.action, atBeaconRound: at, signedAtRound: nowRound };
  if (a.action === "pause" && a.pauseForRounds) m.untilRound = at + a.pauseForRounds;
  if (a.action === "extend") {
    const open = resolveControl(cfgOf(f), f.messages).intervals.at(-1);
    m.untilRound = a.untilRound ?? (open ? open.end : at) + (a.addRounds ?? a.pauseForRounds ?? 0);
  }
  return m;
}
