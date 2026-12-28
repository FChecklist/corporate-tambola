/**
 * Project CORP_TAMBOLA, Housie 1.17.32, 28 Dec 2026. Purpose: the owner's decisions of 28 Dec that change how a game behaves.
 * WHY a release time: a game already made keeps the rules it was made under. Only a game CREATED at or after OWNER28_FROM_MS follows these.
 *  - by invitation only, people give an ID only (the same rule Lucky Draw has had since 20 Nov 2026); an ID that is not on the list also gives a name and a location and waits for a yes;
 *  - nobody can change a winner;
 *  - the report e-mail is not retried after its link has stopped working.
 * Also here (not tied to the release time): "Sign out" cancels that one sign-in on the server.
 */
import type { D1 } from "./worker";

/** 2026-12-28 20:00 IST. */
export const OWNER28_FROM_MS = Date.UTC(2026, 11, 28, 14, 30);
/** The older tests were written for games made before these rules; only their preload sets this. Nothing a request, a setting or a secret can do sets it. */
const testOff = (): boolean => (globalThis as any).__OWNER28_OFF === true;
export const owner28On = (e: { created_ms?: number | null } | null | undefined): boolean => !testOff() && Number(e?.created_ms) >= OWNER28_FROM_MS;

export const INVITE_ONLY_MSG = "This game is by invitation only. Your ID list decides who can join, so \"anyone with the link\" is not available.";
export const ID_ONLY_MSG = "In this game people join with just the ID asked for: an Employee, Associate, Vendor or Member ID or an Email ID.";
export const NEED_NAME_LOCATION_MSG = "You are not on the list yet. Type your name and your location, so the Organizer can decide.";
export const WINNER_FIXED_MSG = "Nobody can change a winner.";

/** null when the request asks for nothing but an invitation-only, ID-only game; otherwise the refusal. */
export function inviteOnlyError(b: any): { error: string; code: string } | null {
  if (b?.whoCanJoin !== undefined && b.whoCanJoin !== "list") return { error: INVITE_ONLY_MSG, code: "invite-only" };
  if (b?.closed === false) return { error: INVITE_ONLY_MSG, code: "invite-only" };
  if (b?.verify !== undefined && b.verify !== "id") return { error: ID_ONLY_MSG, code: "id-only" };
  return null;
}

/** The owner's demo links (and prospect links) give a free "demo-pass" pack: such a game is exempt from the invitation rule. */
export async function demoPassGame(db: D1, org: string | null, eid: string | null): Promise<boolean> {
  if (!org) return false;
  return !!(await db.prepare("SELECT 1 AS x FROM entitlement WHERE org=? AND payment_id='demo-pass' AND (eid IS NULL OR eid=?) LIMIT 1").bind(org, eid ?? "").first());
}

/** What the server keeps from a location typed: one line, no markup, at most 60 characters. */
export const cleanLocation = (v: unknown): string => String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

/** The notice for joining by ID (new games). A new version of its own: the older wording and its records are left as they are. */
export const ID_JOIN_CONSENT_VERSION = "2026-12-28-id";
export const ID_JOIN_CONSENT_TEXT = "I agree that my ID, and also my name and location if I am not on the list, are used for this game only and deleted within 24 hours after it ends, except that a winner's ID is kept 365 days in the winners' record. I am 18 or older.";

/**
 * "Sign out": the one key presented stops working. Only keys a person can get again by signing in with their e-mail are cancelled:
 * an Organizer key of an account that has an e-mail on file, or a Host's device key. Never the Host's identity row, a Co-host's link, an AI key or a one-game work key.
 */
export async function cancelSignIn(db: D1, keyHash: string): Promise<boolean> {
  const r = await db.prepare("UPDATE organizer_key SET revoked=1 WHERE hash=? AND revoked=0 AND scope_eid IS NULL AND ((kind='master' AND org IN (SELECT org FROM organizer_email)) OR (kind='host' AND host_id IS NOT NULL AND host_id<>hash))").bind(keyHash).run();
  return (r.meta?.changes ?? 0) > 0;
}
