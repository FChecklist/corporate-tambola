// What an organizer can set for a phone-run engagement, beyond the start time and speed: how many tickets each participant has (1, 2 or 3),
// the reward lines (what each house wins), and brand breaks (up to 3 scheduled pauses showing the company's own message or video).
// Pure and shared: the Worker validates with it, the organizer page edits it, every phone and the organizer's settlement read it identically.
import type { PatternId, Scope } from "../../shared/src/ticket";

/** The houses added after the first seven. `unlucky` is not about a pattern on a ticket: it goes to the ticket with the fewest numbers marked (see `unluckyPick` in game.ts). */
export type NewHouseId = "early7" | "early10" | "twolines" | "plus" | "frame" | "topbottom" | "midcorners" | "odd5" | "even5" | "low5" | "high5" | "unlucky";
/** Every house an organizer can reward (the seven original ones, the newer ones, and Unlucky). */
export type HouseId = PatternId | NewHouseId;
export type PatternKey = HouseId | "full2" | `${HouseId}@1` | `${HouseId}@2`; // "full2" = Super Bumper House (all 30 numbers across both tickets); "top@1" = the Top Line of Ticket 1 only (1.9.0)
/** The house of a key without the ticket ("top@2" -> "top"). */
export const baseKey = (k: string): string => { const i = k.indexOf("@"); return i < 0 ? k : k.slice(0, i); };
/** The ticket (1 or 2) a key belongs to, 0 for every other key. */
export const ticketOfKey = (k: string): number => { const i = k.indexOf("@"); return i < 0 ? 0 : Number(k.slice(i + 1)) === 2 ? 2 : Number(k.slice(i + 1)) === 1 ? 1 : 0; };
/** One planned prize: id "<ticket>:<pattern>:<ordinal>" (ticket 0 = a 1-ticket game or a prize of both tickets), a whole-unit amount, an optional gift name (organizer only). */
export interface PlannedPrize { id: string; amount: number; gift?: string }
export interface PrizePlan { mode: "auto" | "manual"; currency: string; budget: number; count: number; prizes: PlannedPrize[] }
export const MAX_PLANNED_PRIZES = 30;
const cleanPlan = (raw: unknown): PrizePlan | null | "bad" => {
  if (raw === null) return null;
  const r = raw as any;
  if (!r || typeof r !== "object" || (r.mode !== "auto" && r.mode !== "manual")) return "bad";
  const currency = typeof r.currency === "string" && /^[A-Z]{3}$/.test(r.currency) ? r.currency : "INR";
  const budget = Number.isInteger(r.budget) && r.budget >= 0 && r.budget <= 1e10 ? r.budget : "bad";
  const count = Number.isInteger(r.count) && r.count >= 1 && r.count <= MAX_PLANNED_PRIZES ? r.count : "bad";
  if (budget === "bad" || count === "bad" || !Array.isArray(r.prizes) || r.prizes.length < 1 || r.prizes.length > MAX_PLANNED_PRIZES) return "bad";
  const seen = new Set<string>(), prizes: PlannedPrize[] = [];
  for (const p of r.prizes) {
    if (!p || typeof p.id !== "string" || !/^[0-2]:[a-z0-9]{3,12}:[1-9][0-9]?$/.test(p.id) || seen.has(p.id) || !Number.isInteger(p.amount) || p.amount < 1 || p.amount > 1e10) return "bad";
    seen.add(p.id);
    const gift = typeof p.gift === "string" ? p.gift.replace(/[<>`]/g, "").replace(/\s+/g, " ").trim().slice(0, 60) : "";
    prizes.push({ id: p.id, amount: p.amount, ...(gift ? { gift } : {}) });
  }
  return { mode: r.mode, currency, budget, count, prizes };
};
export interface RewardLine { pattern: HouseId; scope: Scope; ordinal: number; text: string; /** 1.8.0, optional: the prize when Ticket B wins (a two-ticket game only); `text` is then the prize for Ticket A. Absent = one prize whichever ticket wins. */ textB?: string }
/**
 * THE one table of houses: id, label, a short plain "how to win", and the most winners (reward lines: 1st, 2nd, ...) the organizer may give it. The server validates with it, the phone page and the
 * console read it (window.ZG.PRIZE_HOUSES), the AI manual lists it. `kind`: set = every number of a fixed shape, any = any N numbers of a kind, lines = any two of the three lines, global = decided
 * over the whole game, not on one ticket (Unlucky). `legacy` houses are the seven every game had before; they are the default for a new game.
 */
export interface PrizeHouse { id: PatternKey; label: string; how: string; max: number; kind: "set" | "any" | "lines" | "global"; legacy?: true; scope?: Scope }
/** The organizer decides how many winners each house has; this is only the safety ceiling for one house (and for the Bumper, the Super Bumper House). */
export const MAX_WINNERS_PER_HOUSE = 100;
/** What happens when two or more people complete a house on the same number: `share` = they share that winner position (the older rule); `next` = they take the next open positions one after the other, the order decided by a public, fixed tie-break everybody can recompute. The organizer picks one for each game. */
export type TieMode = "share" | "next";
export const PRIZE_HOUSES: readonly PrizeHouse[] = [
  { id: "early5", label: "Early Five", how: "Be the first to mark any 5 of your numbers.", max: MAX_WINNERS_PER_HOUSE, kind: "any", legacy: true },
  { id: "early7", label: "Early Seven", how: "Be the first to mark any 7 of your numbers.", max: MAX_WINNERS_PER_HOUSE, kind: "any" },
  { id: "early10", label: "Early Ten", how: "Be the first to mark any 10 of your numbers.", max: MAX_WINNERS_PER_HOUSE, kind: "any" },
  { id: "top", label: "Top Line", how: "Mark all 5 numbers of the top line.", max: MAX_WINNERS_PER_HOUSE, kind: "set", legacy: true },
  { id: "mid", label: "Middle Line", how: "Mark all 5 numbers of the middle line.", max: MAX_WINNERS_PER_HOUSE, kind: "set", legacy: true },
  { id: "bot", label: "Bottom Line", how: "Mark all 5 numbers of the bottom line.", max: MAX_WINNERS_PER_HOUSE, kind: "set", legacy: true },
  { id: "twolines", label: "Two Lines", how: "Be the first to complete any two of your three lines.", max: MAX_WINNERS_PER_HOUSE, kind: "lines" },
  { id: "corners", label: "Four Corners", how: "Mark the first and last number of the top and bottom lines.", max: MAX_WINNERS_PER_HOUSE, kind: "set", legacy: true },
  { id: "star", label: "Star", how: "Mark the four corners and the centre number of the middle line.", max: MAX_WINNERS_PER_HOUSE, kind: "set", legacy: true },
  { id: "plus", label: "Plus", how: "Mark the whole middle line and the middle number of the top and bottom lines.", max: MAX_WINNERS_PER_HOUSE, kind: "set" },
  { id: "frame", label: "Frame", how: "Mark the top line, the bottom line and the first and last number of the middle line.", max: MAX_WINNERS_PER_HOUSE, kind: "set" },
  { id: "topbottom", label: "Top and Bottom", how: "Mark both the top line and the bottom line.", max: MAX_WINNERS_PER_HOUSE, kind: "set" },
  { id: "midcorners", label: "Middle and Corners", how: "Mark the whole middle line and the four corners.", max: MAX_WINNERS_PER_HOUSE, kind: "set" },
  { id: "odd5", label: "Odd Five", how: "Be the first to mark any 5 odd numbers.", max: MAX_WINNERS_PER_HOUSE, kind: "any" },
  { id: "even5", label: "Even Five", how: "Be the first to mark any 5 even numbers.", max: MAX_WINNERS_PER_HOUSE, kind: "any" },
  { id: "low5", label: "Low Five", how: "Be the first to mark 5 numbers from 1 to 30.", max: MAX_WINNERS_PER_HOUSE, kind: "any" },
  { id: "high5", label: "High Five", how: "Be the first to mark 5 numbers from 61 to 90.", max: MAX_WINNERS_PER_HOUSE, kind: "any" },
  { id: "full", label: "Full House", how: "Mark all 15 numbers of your ticket.", max: MAX_WINNERS_PER_HOUSE, kind: "set", legacy: true },
  { id: "full2", label: "Super Bumper House", how: "Mark all 30 numbers of your two tickets together.", max: MAX_WINNERS_PER_HOUSE, kind: "set", scope: "two_ticket" },
  { id: "unlucky", label: "Unlucky", how: "Goes to the ticket with the fewest numbers marked when the first Full House is completed (or when the game ends). A tie is settled fairly by the game's public random number.", max: 1, kind: "global" },
];
/** REG-S1437 (rule of 30 Oct): "Unlucky" is not offered to a new game (a second Early Five takes its place). Games made with it keep it, so the house itself stays in PRIZE_HOUSES. */
export const NEW_GAME_HOUSES: readonly PrizeHouse[] = PRIZE_HOUSES.filter((h) => h.id !== "unlucky");
export const UNLUCKY_GONE_MSG = "Unlucky is no longer offered as a prize. Choose another prize, for example a second Early Five.";
/** True when a save would ADD Unlucky: the wanted rewards name it and the game (`had`) did not already. */
export const addsUnlucky = (want: readonly { pattern: string }[], had: readonly { pattern: string }[] = []): boolean =>
  want.some((l) => l.pattern === "unlucky") && !had.some((l) => l.pattern === "unlucky");
/** REG-S1437 (rule of 30 Oct): in a two-ticket game Early Five is a Ticket 1 prize only. Lines written for "either ticket" or for Ticket 2 become Ticket 1 lines, numbered in order. */
export function earlyFiveOnTicketOne(rewards: readonly RewardLine[], tickets: number): RewardLine[] {
  if (tickets !== 2) return [...rewards];
  const early = rewards.filter((l) => l.pattern === "early5").sort((a, b) => a.ordinal - b.ordinal);
  if (early.every((l) => l.scope === "ticket_1")) return [...rewards];
  const ones: RewardLine[] = early.slice(0, maxWinnersFor("early5")).map((l, i) => ({ pattern: "early5", scope: "ticket_1", ordinal: i + 1, text: l.text }));
  const at = rewards.findIndex((l) => l.pattern === "early5"), rest = rewards.filter((l) => l.pattern !== "early5");
  return [...rest.slice(0, at), ...ones, ...rest.slice(at)];
}
/** One plain line naming every house and its maximum winners, for the AI manual and the choices list. The two-ticket house is the Full House with scope two_ticket. */
export const HOUSES_LINE: string = NEW_GAME_HOUSES.filter((h) => h.id !== "full2").map((h) => `${h.id} = ${h.label} (${h.max === 1 ? "1 winner" : `up to ${h.max} winners`})`).join(", ");
/** The same houses with how to win each, one per line (AI manual, organizer guide). */
export const HOUSES_HELP_LIST: string[] = NEW_GAME_HOUSES.map((h) => `${h.id}: ${h.label}. ${h.how} ${h.max === 1 ? "1 winner." : `Up to ${h.max} winners.`}`);
export const HOUSES_HELP: string = HOUSES_HELP_LIST.join(String.fromCharCode(10));
/** Display order of every house (keysInPlay and the engines follow it). */
export const HOUSE_ORDER: readonly PatternKey[] = PRIZE_HOUSES.map((h) => h.id);
const HOUSE_BY_ID = new Map<string, PrizeHouse>(PRIZE_HOUSES.map((h) => [h.id, h]));
export const houseLabel = (id: string): string => { const t = ticketOfKey(id), b = baseKey(id); return (t ? `Ticket ${t}: ` : "") + (HOUSE_BY_ID.get(b)?.label ?? b); };
/** The most winners (reward lines) a house may have. Games saved before this limit existed may hold up to LEGACY_MAX_ORDINAL; they stay valid (see `validateCfg`'s `stored`). */
export const maxWinnersFor = (id: string): number => HOUSE_BY_ID.get(baseKey(id))?.max ?? 1;
export const LEGACY_MAX_ORDINAL = 5;
export interface BreakCfg { after: number; seconds: number; kind: "file" | "youtube" | "slides" | "speech" | "lucky"; title: string; mediaUrl?: string; winners?: 1 | 3 | 5 | 10; /** How a lucky draw is shown on phones. The winners are drawn the same way either way; a scratch card only changes the reveal. */ style?: "draw" | "scratch";
  /** True when the software placed this break (evenly spread among the automatic ones) instead of the organizer typing a number. Saving again re-spreads every automatic break. */ auto?: true }
/** A brand moment that is not a pause in the numbers: an OPENING plays while guests wait for the first number, a CLOSING plays on the final screen. */
export interface BrandSlot { kind: "file" | "youtube" | "slides" | "speech"; title: string; mediaUrl?: string; seconds?: number }
/** Who a participant may invite. The organizer switches this on and picks the kinds of guests; each participant may invite at most `per` people (the organizer, hosts and co-hosts any number), and the invitees may invite in turn. */
export const INVITE_CATEGORIES: ReadonlyArray<{ id: string; label: string }> = [
  { id: "family", label: "Family members" }, { id: "colleagues", label: "Colleagues" }, { id: "friends", label: "Friends" }, { id: "dealers", label: "Dealers" }, { id: "vendors", label: "Vendors" },
  { id: "customers", label: "Customers" }, { id: "partners", label: "Business partners" }, { id: "franchisees", label: "Franchisees" }, { id: "neighbours", label: "Neighbours and community" }, { id: "guests", label: "Other guests" },
];
export interface InviteCfg { on: boolean; per: number; cats: string[] }
/** The company's own mark on every ticket: a name, one of 8 fixed colours and, optionally, a small logo kept INSIDE the game's settings as a data URL (nothing is ever fetched from outside). */
export interface BrandCfg { name: string; color: string; logo?: string; /** optional team name, shown under the company name (REG-S1420) */ team?: string; /** the ticket look the organizer picked; absent = Retro. A player can still change it on their own phone. */ look?: "modern" }
export const BRAND_COLORS: readonly string[] = ["#0B3D91", "#1B7F5C", "#B3261E", "#6A1B9A", "#C26A00", "#00798C", "#37474F", "#AD1457"];
export const BRAND_NAME_MAX = 40;
/** A logo is a PNG, JPEG or WebP of at most 30 KB (decoded). It is checked by its first bytes, not by what the sender called it. */
export const BRAND_LOGO_MAX_BYTES = 30 * 1024;
/** The logo rules, shown to the Organizer and enforced by the page and by the server alike.
 *  Upload: PNG, JPEG or WebP, at most 5 MB, at least 64 x 64 pixels, no wider than 4 times its height (or the other way round).
 *  Kept with the game: a PNG, JPEG or WebP of at most 30 KB whose longest side is 48 to 192 pixels (the page shrinks the upload to fit).
 *  On the ticket it is drawn at most 30 pixels high and 96 wide, on a white tile, so it reads on every brand colour, in the browser and in the installed app. */
export const LOGO_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const LOGO_MIN_SIDE = 64;
export const LOGO_MAX_RATIO = 4;
export const LOGO_STORED_MIN_SIDE = 48;
export const LOGO_STORED_MAX_SIDE = 192;
export const LOGO_RULES_TEXT = "PNG, JPEG or WebP, up to 5 MB, at least 64 x 64 pixels, square or wide (at most 4 times wider than tall). Best: a square 256 x 256 picture with a white or see-through background. It is shrunk to fit (30 KB, 192 pixels) and show it 30 pixels high on every ticket, in the browser and in the installed app.";
/** Width and height of a PNG, JPEG or WebP from its first bytes (a string of raw characters), or null when they cannot be read. */
export function logoSize(raw: string, kind: string): { w: number; h: number } | null {
  const b = (i: number) => raw.charCodeAt(i);
  if (kind === "png") return raw.length >= 24 ? { w: ((b(16) << 24) | (b(17) << 16) | (b(18) << 8) | b(19)) >>> 0, h: ((b(20) << 24) | (b(21) << 16) | (b(22) << 8) | b(23)) >>> 0 } : null;
  if (kind === "jpeg") { let i = 2; while (i + 9 < raw.length) { if (b(i) !== 0xff) { i++; continue; } const m = b(i + 1); if (m === 0xff) { i++; continue; } if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (b(i + 5) << 8) | b(i + 6), w: (b(i + 7) << 8) | b(i + 8) }; i += 2 + ((b(i + 2) << 8) | b(i + 3)); } return null; }
  if (kind === "webp") {
    const t = raw.slice(12, 16);
    if (t === "VP8 " && raw.length >= 30) return { w: (b(26) | (b(27) << 8)) & 0x3fff, h: (b(28) | (b(29) << 8)) & 0x3fff };
    if (t === "VP8L" && raw.length >= 25) { const v = b(21) | (b(22) << 8) | (b(23) << 16) | (b(24) * 16777216); return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 }; }
    if (t === "VP8X" && raw.length >= 30) return { w: (b(24) | (b(25) << 8) | (b(26) << 16)) + 1, h: (b(27) | (b(28) << 8) | (b(29) << 16)) + 1 };
  }
  return null;
}
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
/** Returns the decoded size and true type of a logo data URL, or a plain reason it cannot be used. */
export function checkBrandLogo(v: unknown): { ok: true; bytes: number } | { ok: false; error: string } {
  if (typeof v !== "string" || v.length > Math.ceil(BRAND_LOGO_MAX_BYTES / 3) * 4 + 40) return { ok: false, error: `The logo must be a PNG, JPEG or WebP picture of at most ${BRAND_LOGO_MAX_BYTES / 1024} KB.` };
  const m = LOGO_RE.exec(v);
  if (!m || m[2]!.length % 4 !== 0) return { ok: false, error: "The logo must be a PNG, JPEG or WebP picture." };
  let raw: string;
  try { raw = atob(m[2]!); } catch { return { ok: false, error: "The logo picture could not be read." }; }
  if (raw.length > BRAND_LOGO_MAX_BYTES) return { ok: false, error: `The logo is too big. Keep it under ${BRAND_LOGO_MAX_BYTES / 1024} KB.` };
  const b = (i: number) => raw.charCodeAt(i);
  const real = raw.length >= 12 && b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47 ? "png" : raw.length >= 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff ? "jpeg" : raw.length >= 12 && raw.slice(0, 4) === "RIFF" && raw.slice(8, 12) === "WEBP" ? "webp" : "";
  if (!real || real !== m[1]) return { ok: false, error: "The logo must really be a PNG, JPEG or WebP picture." };
  const d = logoSize(raw, real);
  if (!d || !d.w || !d.h) return { ok: false, error: "The logo picture could not be read." };
  const long = Math.max(d.w, d.h), short = Math.min(d.w, d.h);
  if (long > LOGO_STORED_MAX_SIDE) return { ok: false, error: `The logo is too large. Its longest side may be at most ${LOGO_STORED_MAX_SIDE} pixels.` };
  if (long < LOGO_STORED_MIN_SIDE) return { ok: false, error: `The logo is too small. Its longest side must be at least ${LOGO_STORED_MIN_SIDE} pixels.` };
  if (long > short * LOGO_MAX_RATIO) return { ok: false, error: `The logo is too long and thin. It may be at most ${LOGO_MAX_RATIO} times wider than tall.` };
  return { ok: true, bytes: raw.length };
}
export const MAX_INVITES_PER_PERSON = 10; // 20 Nov 2026 (owner): each invited person may invite 1 to 10; the default stays 4
export const defaultInvites = (): InviteCfg => ({ on: false, per: 4, cats: ["family", "colleagues"] });
/** Who calls the numbers: `auto` = the software, one number every callSeconds (the default); `host` = a Host presses a button for each number. The order of the numbers comes from the public beacon either way (see control.ts, "next"). */
export type CallMode = "auto" | "host";
/** How the game begins: by itself at the scheduled time (auto, the default) or when the Host / Organizer presses Start, which is only possible from the scheduled time on (manual). */
export type StartMode = "auto" | "manual";
/**
 * How every game is played (real housie, the owner's rule, 2026-10-22): the ticket never marks itself. The player taps each number as it is called and, when their marks complete a prize,
 * presses Claim. A prize is won ONLY by a claim that stands up against the public numbers (the phone checks it, never a person) and arrives before the next number is called.
 * A wrong claim is a Bogey: it does not count, the player fixes the marks and may claim again. Every phone works out the winners from the public numbers and the public claims alike.
 */
/** 1.13.0: the organizer may allow a few more calls (1..MAX_CLAIM_WINDOW); absent = CLAIM_WINDOW_CALLS (today). */
export const MAX_CLAIM_WINDOW = 10;
export const claimWindowOf = (cfg?: { claimWindow?: number } | null): number => { const w = cfg?.claimWindow; return Number.isInteger(w) && (w as number) >= 1 && (w as number) <= MAX_CLAIM_WINDOW ? (w as number) : CLAIM_WINDOW_CALLS; };
export const CLAIM_WINDOW_CALLS = 1; // a claim counts when it arrives before this many more numbers are called (one: before the next number)
export const CLAIM_RULE_TEXT = "Press Claim before the next number is called.";
/** The prize rule line of the reports and the game log, from the game's REAL tie setting (TA19). "next": people who finish on the same number take the next prizes one after the other; "share": they share that prize; unknown (a log saved before the setting was kept): only what is true for every game. */
export const claimRuleText = (ties?: string | null, window = 1, noUnlucky = false): string => {
  const text = claimRuleWords(ties, window);
  return noUnlucky ? text.replace(" Unlucky is awarded automatically.", "") : text; // a game without that prize never mentions it
};
const claimRuleWords = (ties: string | null | undefined, window: number): string => window > 1 ? claimRuleTextWindow(ties, window) : ties === "share"
  ? "Rule: everyone who claims before the next number is called wins that prize together. If there are more winners than prizes, the organizer or host decides how to share. Unlucky is awarded automatically."
  : ties === "next"
    ? "Rule: a prize goes to a claim made before the next number is called. If several people finish on the same number, they take the next prizes one after the other, in a fixed public order. Unlucky is awarded automatically."
    : "Rule: a prize is won by pressing Claim before the next number is called. Unlucky is awarded automatically.";
/** 1.13.0: the same rule line for a game whose organizer gave a longer claim time (window 2..10); the default wording above is untouched. */
const claimRuleTextWindow = (ties: string | null | undefined, w: number): string => {
  const by = `within ${w} numbers of the winning number`;
  return ties === "share" ? `Rule: everyone who claims ${by} wins that prize together. If there are more winners than prizes, the organizer or host decides how to share. Unlucky is awarded automatically.`
    : ties === "next" ? `Rule: a prize goes to a claim made ${by}. If several people finish on the same number, they take the next prizes one after the other, in a fixed public order. Unlucky is awarded automatically.`
    : `Rule: a prize is won by pressing Claim ${by}. Unlucky is awarded automatically.`;
};
export const PLAYER_TIP = "Tap each number as it is called. When a prize is complete, press Claim before the next number is called. A wrong claim is a Bogey: it does not count.";
/** A DEMO GAME: a real game on the real server, free, for at most this many people; every screen says DEMO GAME. The organizer can make it a real game (choose a pack and pay) at any time. */
export const DEMO_CAP = 10;
export type VerifyMode = "mobile" | "id" | "either" | "both";
export const VERIFY_MODES: VerifyMode[] = ["mobile", "id", "either", "both"];
/**
 * CORP_TAMBOLA Housie 1.17.21 (WO-11, 2026-12-24; REG-S0315, decision D-25 owner answer A): what a NEW game asks when its creator does not say. ID only: a person types one ID;
 * no name, mobile number or e-mail is asked. Why: the owner's 20 Nov 2026 rule keeps personal data at zero; the console already sent "id", but a game made through the API
 * (an organizer's AI, a script) still fell back to asking for a mobile number. A game stored without `verify` (every older game) keeps its old meaning (mobile number).
 */
export const NEW_GAME_VERIFY: VerifyMode = "id";
export interface EngagementCfg { /** What a person must give to get in: their ID (every new game, NEW_GAME_VERIFY), or in an older game their mobile number (stored without `verify`), either, or both. */ verify?: VerifyMode; /** Only the people on my list may play, and nobody may invite anyone. */ employeesOnly?: true; /** What the ID of this game is: absent = an employee ID (every older game), "email" = an Email ID. One criterion for the whole game; the list decides who is in. */ idKind?: "email"; /** 1.9.0, organizer only (never sent to players): the prize plan = what each prize is worth and, optionally, what is given. Players see prize NAMES only. */ prizePlan?: PrizePlan; /** A friendly name the organizer gives the game (optional, up to 60 characters). */ name?: string; /** Absent = auto. */ callMode?: CallMode; /** Absent = auto: the game starts by itself at the scheduled time. */ startMode?: StartMode; /** true = keep calling until all 90 numbers even when every prize has been won; absent = the game ends when the last prize is awarded (older games). */ keepCalling?: true; /** A free demo game (up to DEMO_CAP people). Cleared by a paid conversion. */ demo?: true; /** 1.13.0: how many calls after the completing call a claim is still accepted (1..10). Absent = 1 (before the next number), as every game before 1.13.0. */ claimWindow?: number; /** 1, 2 or 3 per participant (3 since 1.14.0; there is no strip of 6 and none is planned). Prizes for ONE ticket and the Super Bumper exist for 2 only. */ tickets: 1 | 2 | 3; /** What happens when people complete a house on the same number (absent in an older game = they share). */ ties?: TieMode; rewards: RewardLine[]; breaks: BreakCfg[]; rounds: number; invites?: InviteCfg; /** Before the first number (at most one per ticket). Always present after validateCfg. */ opening?: BrandSlot[]; /** On the final screen (at most one per ticket). Always present after validateCfg. */ closing?: BrandSlot[]; /** The company's mark on the ticket (name, colour, optional logo). Absent = the plain ticket. */ brand?: BrandCfg }
/**
 * Who decides the winners: the software, never a person. Every phone works out the winners from the public numbers and reports them; our store accepts a result
 * only when this many DIFFERENT phones (one ticket per phone) reported exactly the same winners. Tiny games need half their people; larger ones 5% (3 to 25).
 */
export const quorumFor = (people: number): number => (people <= 6 ? Math.max(1, Math.ceil(people / 2)) : Math.min(25, Math.max(3, Math.ceil(people * 0.05))));
/** How many phones report each result (the rest stay quiet, to keep the free request allowance): everyone in a small game, four times the quorum in a big one. Silent phones step in if no result appears. */
export const votersFor = (people: number): number => (people <= 12 ? people : 4 * quorumFor(people));
export const MAX_ROUNDS = 5;
/** The game starts this many 3 s beacon rounds (2 minutes) after the time the organizer gave: the last 2 minutes are "setting up, waiting for everyone to join". */
export const GRACE_ROUNDS = 40;
/** Someone who joins after the game began only sees numbers called from this many rounds (90 s) after joining, so every phone has heard about them before their first number counts. */
export const LATE_LAG_ROUNDS = 30;
/** Between two rounds everyone waits this many 3 s beacon rounds (90 s) before the next round's first number. */
export const INTERMISSION_ROUNDS = 30;
/** Round 1 keeps the engagement's own id; later rounds use a derived id, so each round has its own numbers and its own tickets. */
export const roundEid = (eid: string, round: number): string => (round <= 1 ? eid : `${eid}~r${round}`);

/** The seven original houses, in order: what a new game rewards until the organizer says otherwise. (All houses, in order: HOUSE_ORDER.) */
export const PATTERN_ORDER: readonly PatternId[] = ["early5", "top", "mid", "bot", "corners", "star", "full"];
/** Brand moments are allowed PER TICKET each participant holds: 1 opening, 3 during the game and 1 closing for every ticket (5 with one ticket, 10 with two). */
export const MAX_MID_PER_TICKET = 3;
export const MAX_BREAKS = MAX_MID_PER_TICKET; // the allowance with one ticket; use maxMidFor(tickets) for the real limit
export const maxMidFor = (tickets: number): number => MAX_MID_PER_TICKET * tickets;
export const maxEdgeFor = (tickets: number): number => tickets; // openings, and separately closings
export const brandMomentsFor = (tickets: number): number => 5 * tickets;
/** Every opening has to fit inside the 2 minutes the game waits for everyone before its first number. */
export const OPENING_WINDOW_SECONDS = GRACE_ROUNDS * 3;
/** Even spread: with `n` during-the-game moments, the k-th (1-based) goes after number round(90 x k / (n + 1)), so the gaps from the start, between moments and to the end are equal. */
export const autoAfter = (n: number, k: number): number => Math.min(89, Math.max(1, Math.round((90 * k) / (n + 1))));
/** Room for every house at its own maximum (stays at least 30, the old limit). */
export const MAX_REWARD_LINES = 300; // at most this many winner positions in one game, over all houses together
export const MAX_ORDINAL = Math.max(LEGACY_MAX_ORDINAL, ...PRIZE_HOUSES.map((h) => h.max));
const KINDS = new Set(["file", "youtube", "slides", "speech", "lucky"]);
export const LUCKY_WINNERS = [1, 3, 5, 10] as const;

/** One reward line for each house, no text: what an engagement has until the organizer says otherwise. */
export const defaultRewards = (): RewardLine[] => PATTERN_ORDER.map((pattern) => ({ pattern, scope: "ticket", ordinal: 1, text: "" }));
export const defaultCfg = (): EngagementCfg => ({ tickets: 1, ties: "next", rewards: defaultRewards(), breaks: [], rounds: 1, invites: defaultInvites(), opening: [], closing: [] });

export const keyOfLine = (l: Pick<RewardLine, "pattern" | "scope">): PatternKey => (l.scope === "two_ticket" ? "full2" : l.scope === "ticket_1" ? (`${l.pattern}@1` as PatternKey) : l.scope === "ticket_2" ? (`${l.pattern}@2` as PatternKey) : l.pattern);
export const lineKey = (l: RewardLine) => `${keyOfLine(l)}#${l.ordinal}`;
/** The distinct houses in play, in a stable order. */
export const keysInPlay = (rewards: readonly RewardLine[]): PatternKey[] => {
  const seen = new Set<PatternKey>();
  const order: readonly PatternKey[] = HOUSE_ORDER;
  for (const l of rewards) seen.add(keyOfLine(l));
  const plain = order.filter((k) => seen.has(k));
  const perTicket = [...seen].filter((k) => ticketOfKey(k) > 0).sort((a, b) => ticketOfKey(a) - ticketOfKey(b) || order.indexOf(baseKey(a) as PatternKey) - order.indexOf(baseKey(b) as PatternKey)); // 1.9.0: Ticket 1 prizes, then Ticket 2 prizes, in the usual house order
  return perTicket.length ? [...perTicket, ...plain] : plain;
};
export const linesFor = (rewards: readonly RewardLine[], key: PatternKey) => rewards.filter((l) => keyOfLine(l) === key).sort((a, b) => a.ordinal - b.ordinal);

/** Rounds (3 s each) a break adds before call index `k`: every break that starts at or before it. */
export const breakShift = (breaks: readonly BreakCfg[], k: number): number => breaks.reduce((s, b) => s + (b.after <= k ? b.seconds / 3 : 0), 0);

const cleanText = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/[<>`]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");
const YT = /^https:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i; // a phone copies m.youtube.com or music.youtube.com links; any other address (youtube.com.evil.example) is still refused
/** A media file kept on our own site (for example the demo's built-in video): a path with no folders, and only a media file type. */
export const SITE_MEDIA = /^\/[A-Za-z0-9._-]{1,80}\.(mp4|webm|m4a|mp3)$/i;

/** Validates what the organizer sent. `opts.stored`: this is a game read back from storage, not new input, so a house may keep up to LEGACY_MAX_ORDINAL winners even where today's limit is lower (old games stay valid). Returns the cleaned config, or a plain-English reason. Missing parts keep their defaults. */
export function validateCfg(input: { tickets?: unknown; ties?: unknown; rewards?: unknown; breaks?: unknown; rounds?: unknown; invites?: unknown; opening?: unknown; closing?: unknown; name?: unknown; brand?: unknown; callMode?: unknown; startMode?: unknown; afterPrizes?: unknown; claimWindow?: unknown; demo?: unknown; verify?: unknown; employeesOnly?: unknown; idKind?: unknown; prizePlan?: unknown }, base: EngagementCfg = defaultCfg(), opts: { stored?: boolean } = {}): { ok: true; cfg: EngagementCfg } | { ok: false; error: string } {
  const cfg: EngagementCfg & { opening: BrandSlot[]; closing: BrandSlot[] } = { tickets: base.tickets, ...(base.ties ? { ties: base.ties } : {}), rewards: base.rewards, breaks: base.breaks, rounds: base.rounds ?? 1, invites: base.invites ?? defaultInvites(), opening: base.opening ?? [], closing: base.closing ?? [], ...(base.name ? { name: base.name } : {}), ...(base.brand ? { brand: base.brand } : {}), ...(base.callMode === "host" ? { callMode: "host" as const } : {}), ...(base.startMode === "manual" ? { startMode: "manual" as const } : {}), ...(base.keepCalling ? { keepCalling: true as const } : {}), ...(base.claimWindow && base.claimWindow > 1 ? { claimWindow: base.claimWindow } : {}), ...(base.demo ? { demo: true as const } : {}), ...(base.verify ? { verify: base.verify } : {}), ...(base.employeesOnly ? { employeesOnly: true as const } : {}), ...(base.idKind === "email" ? { idKind: "email" as const } : {}), ...(base.prizePlan ? { prizePlan: base.prizePlan } : {}) }; /* a later save that does not mention them keeps what a person must give and employees-only */
  if (input.callMode !== undefined) {
    if (input.callMode !== "auto" && input.callMode !== "host") return { ok: false, error: "Who calls the numbers: choose the software (auto) or a Host pressing a button for each number (host)." };
    if (input.callMode === "host") cfg.callMode = "host"; else delete cfg.callMode;
  }
  if (input.startMode !== undefined) {
    if (input.startMode !== "auto" && input.startMode !== "manual") return { ok: false, error: "How does the game start: by itself at the time (auto) or when you press Start (manual)." };
    if (input.startMode === "manual") cfg.startMode = "manual"; else delete cfg.startMode;
  }
  if (input.afterPrizes !== undefined) {
    if (input.afterPrizes !== "keep" && input.afterPrizes !== "end") return { ok: false, error: "When every prize is won: keep calling until all 90 numbers (keep), or end the game (end)." };
    if (input.afterPrizes === "keep") cfg.keepCalling = true; else delete cfg.keepCalling;
  }
  if (input.claimWindow !== undefined) {
    if (!Number.isInteger(input.claimWindow) || (input.claimWindow as number) < 1 || (input.claimWindow as number) > MAX_CLAIM_WINDOW) return { ok: false, error: `Claim time: choose from 1 to ${MAX_CLAIM_WINDOW} numbers after the winning number.` };
    if (input.claimWindow === 1) delete cfg.claimWindow; else cfg.claimWindow = input.claimWindow as number; // 1 = today's rule, kept as "absent" so older stored games and new default games are identical
  }
  if (input.demo !== undefined) { if (input.demo === true || input.demo === 1 || input.demo === "1" || input.demo === "yes") cfg.demo = true; else delete cfg.demo; } // a demo game, or not; the size rule (DEMO_CAP) is the caller's, since the cap is not part of this config
  if (input.rounds !== undefined) {
    if (!Number.isInteger(input.rounds) || (input.rounds as number) < 1 || (input.rounds as number) > MAX_ROUNDS) return { ok: false, error: `A game has 1 to ${MAX_ROUNDS} rounds.` };
    cfg.rounds = input.rounds as number;
  }
  if (input.ties !== undefined) {
    if (input.ties !== "share" && input.ties !== "next") return { ok: false, error: "Choose how people who finish on the same number are handled: share the winner position, or take the next positions one after the other." };
    cfg.ties = input.ties;
  } else if (opts.stored) cfg.ties = "share"; // a game saved before this setting existed keeps the older rule
  if (input.tickets !== undefined) {
    if (input.tickets !== 1 && input.tickets !== 2 && input.tickets !== 3) return { ok: false, error: "Each participant gets 1, 2 or 3 tickets." }; // 1.14.0: 3 added (3 is the most: there is no strip of 6)
    cfg.tickets = input.tickets;
  }
  if (input.rewards !== undefined) {
    if (!Array.isArray(input.rewards) || input.rewards.length < 1 || input.rewards.length > MAX_REWARD_LINES) return { ok: false, error: `Add between 1 and ${MAX_REWARD_LINES} rewards.` };
    const out: RewardLine[] = []; const seen = new Set<string>();
    for (const r of input.rewards as any[]) {
      const pattern = r?.pattern as HouseId; const scope: Scope = r?.scope === "two_ticket" ? "two_ticket" : r?.scope === "ticket_1" ? "ticket_1" : r?.scope === "ticket_2" ? "ticket_2" : "ticket"; const ordinal = r?.ordinal === undefined ? 1 : r.ordinal;
      if (!HOUSE_ORDER.includes(pattern) || (pattern as string) === "full2") return { ok: false, error: "Unknown house in the rewards." };
      if (scope === "two_ticket" && pattern !== "full") return { ok: false, error: "Only the Full House can be won across two tickets." };
      if ((scope === "ticket_1" || scope === "ticket_2") && (pattern === "unlucky" || (input.tickets ?? cfg.tickets) !== 2)) return { ok: false, error: "A prize for one ticket needs two tickets per participant." };
      if (!Number.isInteger(ordinal) || ordinal < 1) return { ok: false, error: "A winner number must be 1 or more." };
      const most = Math.max(maxWinnersFor(scope === "two_ticket" ? "full2" : pattern), opts.stored ? LEGACY_MAX_ORDINAL : 0);
      const kept = base.rewards.some((x) => x.pattern === pattern && x.scope === scope && x.ordinal === ordinal); // already saved in this game: it stays
      if (ordinal > most && !kept) return { ok: false, error: `${houseLabel(scope === "two_ticket" ? "full2" : pattern)} can have ${most === 1 ? "only 1 winner" : `at most ${most} winners`}. Please remove the extra ones.` };
      const id = `${scope}:${pattern}#${ordinal}`;
      if (seen.has(id)) return { ok: false, error: "The same reward is listed twice." };
      seen.add(id);
      const textB = scope === "ticket" ? cleanText(r?.textB, 80) : "";
      out.push({ pattern, scope, ordinal, text: cleanText(r?.text, 80), ...(textB ? { textB } : {}) });
    }
    for (const l of out) if (l.ordinal > 1 && !out.some((x) => x.pattern === l.pattern && x.scope === l.scope && x.ordinal === l.ordinal - 1)) return { ok: false, error: "A 2nd, 3rd... reward needs the one before it. Note that sending rewards REPLACES the whole list, so send every reward line each time, with ordinals starting at 1 for each house." };
    if (out.some((l) => l.scope === "two_ticket") && (input.tickets ?? cfg.tickets) !== 2) return { ok: false, error: "A Super Bumper House needs two tickets per participant." };
    cfg.rewards = out;
  }
  if (cfg.tickets !== 2 && cfg.rewards.some((l) => l.scope === "two_ticket" || l.scope === "ticket_1" || l.scope === "ticket_2")) cfg.rewards = cfg.rewards.filter((l) => l.scope === "ticket"); // 1.14.0: "!== 2" (was "=== 1"): the Super Bumper and one-ticket prizes exist for two tickets only, so 3 tickets drops them exactly as 1 ticket does
  if (cfg.tickets !== 2 && cfg.rewards.some((l) => l.textB)) cfg.rewards = cfg.rewards.map((l) => { const { textB: _drop, ...rest } = l; return rest; }); // a Ticket B prize needs two tickets
  if (cfg.rewards.length === 0) cfg.rewards = defaultRewards();
  if (input.breaks !== undefined) {
    if (!Array.isArray(input.breaks) || input.breaks.length > maxMidFor(cfg.tickets)) return { ok: false, error: `At most ${maxMidFor(cfg.tickets)} brand moments during the game with ${cfg.tickets} ticket${cfg.tickets === 1 ? "" : "s"} per person (lucky draws count too).` };
    const out: BreakCfg[] = [];
    for (const b of input.breaks as any[]) {
      // No number typed (or `auto: true` from an earlier save): the software places it, evenly spread among the automatic ones, and it lasts 60 s unless told otherwise.
      const auto = b?.auto === true || b?.after === undefined || b?.after === null || b?.after === "";
      const after = auto ? 0 : b?.after, seconds = auto && (b?.seconds === undefined || b?.seconds === null || b?.seconds === "") ? 60 : b?.seconds, kind = b?.kind;
      if (!auto && (!Number.isInteger(after) || after < 1 || after > 89)) return { ok: false, error: "A break starts after 1 to 89 numbers have been called." };
      if (!Number.isInteger(seconds) || seconds < 15 || seconds > 600 || seconds % 3) return { ok: false, error: "A moment during the game lasts 15 to 600 seconds, in steps of 3 (for example 30, 45, 60 or 90)." };
      if (!KINDS.has(kind)) return { ok: false, error: "A break is a file, a YouTube link, slides, a speech or a lucky draw." };
      const winners = kind === "lucky" ? (b?.winners === undefined ? 3 : b.winners) : undefined;
      if (kind === "lucky" && !(LUCKY_WINNERS as readonly number[]).includes(winners)) return { ok: false, error: "A lucky draw picks 1, 3, 5 or 10 people." };
      const style = kind === "lucky" ? (b?.style === undefined || b.style === "" ? "draw" : b.style) : undefined;
      if (kind === "lucky" && style !== "draw" && style !== "scratch") return { ok: false, error: "A lucky draw is shown as a draw or as a scratch card." };
      if (kind !== "lucky" && b?.style !== undefined && b.style !== "") return { ok: false, error: "Only a lucky draw has a style." };
      const title = cleanText(b?.title, 80);
      if (title.length < 2) return { ok: false, error: "Give each break a short title." };
      let mediaUrl: string | undefined;
      if (b?.mediaUrl !== undefined && b.mediaUrl !== "") {
        if (typeof b.mediaUrl !== "string" || b.mediaUrl.length > 300 || !(/^https:\/\/[^\s<>"'`]+$/i.test(b.mediaUrl) || SITE_MEDIA.test(b.mediaUrl))) return { ok: false, error: "The link must start with https:// and have no spaces." };
        if (kind === "youtube" && !YT.test(b.mediaUrl)) return { ok: false, error: "That is not a YouTube video link (a youtube.com or youtu.be address). Copy it again from the YouTube Share button, or use a video file link instead." };
        mediaUrl = b.mediaUrl;
      }
      if ((kind === "file" || kind === "youtube") && !mediaUrl) return { ok: false, error: "This kind of break needs a link." };
      if (kind === "lucky" && mediaUrl) return { ok: false, error: "A lucky draw has no link." };
      out.push({ after, seconds, kind, title, ...(mediaUrl ? { mediaUrl } : {}), ...(winners ? { winners } : {}), ...(style === "scratch" ? { style } : {}), ...(auto ? { auto: true as const } : {}) });
    }
    { const nAuto = out.filter((x) => x.auto).length; let k = 0; for (const x of out) if (x.auto) x.after = autoAfter(nAuto, ++k); }
    out.sort((a, b) => a.after - b.after);
    for (let i = 1; i < out.length; i++) if (out[i]!.after === out[i - 1]!.after) return { ok: false, error: "Two breaks cannot start at the same number." };
    cfg.breaks = out;
  }
  if (input.name !== undefined) { const nm = cleanText(input.name, 60); if (nm) cfg.name = nm; else delete cfg.name; }
  if (input.brand !== undefined) { // null (or an empty object) removes the brand; otherwise the whole brand is replaced
    const bd = input.brand as any;
    if (bd === null || (typeof bd === "object" && !Array.isArray(bd) && Object.keys(bd).length === 0)) delete cfg.brand;
    else {
      if (typeof bd !== "object" || Array.isArray(bd)) return { ok: false, error: "The brand needs a name and a colour." };
      for (const k of Object.keys(bd)) if (!["name", "color", "logo", "team", "look"].includes(k)) return { ok: false, error: "The brand has only a name, a colour, a logo, a team name and a ticket look." };
      const nm = typeof bd.name === "string" ? bd.name.replace(/[<>`"'&\\]/g, "").replace(/\s+/g, " ").trim() : "";
      if (nm.length < 1 || nm.length > BRAND_NAME_MAX) return { ok: false, error: `The brand name is 1 to ${BRAND_NAME_MAX} characters.` };
      const color = typeof bd.color === "string" ? bd.color.trim().toUpperCase() : "";
      if (!BRAND_COLORS.includes(color)) return { ok: false, error: "Pick one of the brand colours from the list." };
      let logo: string | undefined;
      if (bd.logo !== undefined && bd.logo !== null && bd.logo !== "") { const lg = checkBrandLogo(bd.logo); if (!lg.ok) return lg; logo = bd.logo as string; }
      const team = typeof bd.team === "string" ? bd.team.replace(/[<>`"'&\\]/g, "").replace(/\s+/g, " ").trim() : "";
      if (team.length > BRAND_NAME_MAX) return { ok: false, error: `The team name is up to ${BRAND_NAME_MAX} characters.` };
      if (bd.look !== undefined && bd.look !== "" && bd.look !== "retro" && bd.look !== "modern") return { ok: false, error: "The ticket look is Retro or Modern." };
      cfg.brand = { name: nm, color, ...(logo ? { logo } : {}), ...(team ? { team } : {}), ...(bd.look === "modern" ? { look: "modern" as const } : {}) };
    }
  }
  for (const [field, label, max, isOpening] of [["opening", "before the game starts", maxEdgeFor(cfg.tickets), true], ["closing", "at the end of the game", maxEdgeFor(cfg.tickets), false]] as const) {
    const raw = (input as any)[field];
    if (raw === undefined) continue;
    if (!Array.isArray(raw) || raw.length > max) return { ok: false, error: `At most ${max} brand moment${max === 1 ? "" : "s"} ${label} with ${cfg.tickets} ticket${cfg.tickets === 1 ? "" : "s"} per person.` };
    const slots: BrandSlot[] = [];
    for (const b of raw as any[]) {
      const kind = b?.kind;
      if (kind === "lucky") return { ok: false, error: "A lucky draw can only be placed during the game." };
      if (!KINDS.has(kind)) return { ok: false, error: "A brand moment is a message, slides, a YouTube link or a video or audio file." };
      const title = cleanText(b?.title, 80);
      if (title.length < 2) return { ok: false, error: "Give each brand moment a short message or title." };
      let mediaUrl: string | undefined;
      if (b?.mediaUrl !== undefined && b.mediaUrl !== "") {
        if (typeof b.mediaUrl !== "string" || b.mediaUrl.length > 300 || !(/^https:\/\/[^\s<>"'`]+$/i.test(b.mediaUrl) || SITE_MEDIA.test(b.mediaUrl))) return { ok: false, error: "The link must start with https:// and have no spaces." };
        if (kind === "youtube" && !YT.test(b.mediaUrl)) return { ok: false, error: "That is not a YouTube video link (a youtube.com or youtu.be address). Copy it again from the YouTube Share button, or use a video file link instead." };
        mediaUrl = b.mediaUrl;
      }
      if ((kind === "file" || kind === "youtube") && !mediaUrl) return { ok: false, error: "This kind of brand moment needs a link." };
      let seconds: number | undefined;
      if (isOpening) {
        seconds = b?.seconds === undefined || b?.seconds === null || b?.seconds === "" ? 60 : b.seconds;
        if (!Number.isInteger(seconds) || (seconds as number) < 15 || (seconds as number) > OPENING_WINDOW_SECONDS || (seconds as number) % 3) return { ok: false, error: `An opening lasts 15 to ${OPENING_WINDOW_SECONDS} seconds, in steps of 3 (for example 30, 60 or 90). A time left empty counts as 60.` };
      }
      slots.push({ kind, title, ...(mediaUrl ? { mediaUrl } : {}), ...(seconds !== undefined ? { seconds } : {}) });
    }
    if (isOpening && slots.reduce((t, x) => t + (x.seconds ?? 0), 0) > OPENING_WINDOW_SECONDS) return { ok: false, error: `Openings must fit together in the ${OPENING_WINDOW_SECONDS / 60} minutes before the first number. An opening with no time counts as 60 seconds.` };
    if (isOpening) cfg.opening = slots; else cfg.closing = slots;
  }
  { // the allowance follows the tickets: changing from 2 tickets to 1 must not leave more than one ticket's worth switched on
    const t = cfg.tickets;
    if (cfg.breaks.length > maxMidFor(t) || cfg.opening.length > maxEdgeFor(t) || cfg.closing.length > maxEdgeFor(t))
      return { ok: false, error: `With ${t} ticket${t === 1 ? "" : "s"} per person you can use ${brandMomentsFor(t)} brand moments: ${maxEdgeFor(t)} before the game, ${maxMidFor(t)} during it and ${maxEdgeFor(t)} at the end. Please switch some off.` };
  }
  if (input.verify !== undefined) {
    if (!VERIFY_MODES.includes(input.verify as VerifyMode)) return { ok: false, error: "What a person must give: choose mobile number, employee ID, mobile number or employee ID, or both." };
    if (input.verify === "mobile") delete cfg.verify; else cfg.verify = input.verify as VerifyMode;
  }
  if (input.employeesOnly !== undefined) {
    if (typeof input.employeesOnly !== "boolean") return { ok: false, error: "Employees only: say yes or no." };
    if (input.employeesOnly) cfg.employeesOnly = true; else delete cfg.employeesOnly;
  }
  if (input.prizePlan !== undefined) {
    const pp = cleanPlan(input.prizePlan);
    if (pp === "bad") return { ok: false, error: "The prize plan needs a budget, a prize count and, for each prize, a whole amount above 0 (at most 30 prizes)." };
    if (pp === null) delete cfg.prizePlan; else cfg.prizePlan = pp;
  }
  if (input.idKind !== undefined) {
    if (input.idKind !== "email" && input.idKind !== "emp") return { ok: false, error: "Choose an Employee ID or an Email ID." };
    if (input.idKind === "email") cfg.idKind = "email"; else delete cfg.idKind;
  }
  if (input.invites !== undefined) {
    const v = input.invites as any;
    if (!v || typeof v !== "object" || typeof v.on !== "boolean") return { ok: false, error: "Invites: say whether they are on or off." };
    const per = v.per === undefined ? cfg.invites!.per : v.per;
    if (!Number.isInteger(per) || per < 1 || per > MAX_INVITES_PER_PERSON) return { ok: false, error: `You and up to ${MAX_INVITES_PER_PERSON} family members. Please choose a number from 1 to ${MAX_INVITES_PER_PERSON}.` };
    const cats = v.cats === undefined ? cfg.invites!.cats : v.cats;
    if (!Array.isArray(cats) || cats.some((c: unknown) => !INVITE_CATEGORIES.some((k) => k.id === c))) return { ok: false, error: "Pick the kinds of guests from the list." };
    const uniq = [...new Set(cats as string[])];
    if (v.on && uniq.length < 1) return { ok: false, error: "Pick at least one kind of guest people may invite." };
    cfg.invites = { on: v.on, per, cats: uniq };
  }
  if (cfg.employeesOnly) cfg.invites = { on: false, per: cfg.invites!.per, cats: cfg.invites!.cats }; // employees only: nobody invites anyone
  return { ok: true, cfg };
}

/** What a player is told when a claim came after the next number was announced (the phone and the Worker use these very words). */
/** 1.13.0: the late-claim words for a game with a longer claim time (window 1 returns CLAIM_LATE_TEXT exactly). */
export const claimLateText = (window = 1): string => window <= 1 ? CLAIM_LATE_TEXT : `Ohooo! \u{1F60A} Sorry, you pressed Claim after ${window} more numbers had been announced. This claim cannot be made.`;
export const CLAIM_LATE_TEXT = "Ohooo! \u{1F60A} Sorry, you pressed Claim after the next number was announced. This claim cannot be made.";
