// The agreement record (AUD-HSE-06, WO-11, Housie 1.17.21: this header used to describe tick boxes, which no page has had since 1 Nov 2026).
// No page shows a tick box. Each point shows one notice line with three links (apps/web/public/consent.js `C.html`); going ahead (sign-in, publishing, joining, paying) is the
// agreement, and the page sends the payload by itself (consent.js `C.payload`). THIS file makes the server refuse a request without that payload, so a script cannot skip
// the notice, and keeps the proof of what was shown.
//   - the request carries   consent: { v: "<Terms version>", boxes: ["A", "B"] }   (the points the notice covers, sent by the page, never ticked by the person)
//   - without the current version and every point the answer is HTTP 400 { error, code: "consent-required", kind, version }: the page is out of date (reload it)
//   - every acceptance is one row in consent_log: who (an opaque id), which point, which game or payment, the Terms version, the boxes, a hash of the exact wording shown, the time.
//     No IP address, no browser details and no phone number are ever stored here.
//   - the rows of a participant (K4) are auto-deleted with the game's other participant data (lifecycle.ts); an organizer's rows are kept as the record of what they accepted.
import { TERMS_VERSION } from "./brand";
import TEXT from "./consent-text.json";
import { ID_JOIN_CONSENT_TEXT, ID_JOIN_CONSENT_VERSION } from "./owner28";
import type { D1, D1Stmt } from "./worker";

/** The notice, as shown on every page (the same sentence as NOTICE_TEXT in vendor/game-core wording/src/consent.ts of the games that vendor the core; this game has no vendored core). */
const NOTICE_TEXT = "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules.";
export type ConsentKind = "K1" | "K2" | "K3" | "K4" | "K5" | "K6" | "K9";
/** The current Terms version (one constant: brand.ts). */
export const CONSENT_VERSION = TERMS_VERSION;
export const CONSENT_TEXT = TEXT as Record<string, any>;

/** The box ids of a point in order, e.g. K1 -> ["A", "B"]. */
export const boxesOf = (kind: ConsentKind): string[] => Object.keys(CONSENT_TEXT[kind] ?? {});
/** The exact wording of a point's boxes, in order. */
export const wordingOf = (kind: ConsentKind): string[] => boxesOf(kind).map((id) => CONSENT_TEXT[kind][id] as string);

export const CONSENT_SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS consent_log (id TEXT PRIMARY KEY, subject TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT, version TEXT NOT NULL, boxes TEXT NOT NULL, text_hash TEXT NOT NULL, at_ms INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS consent_log_ref ON consent_log (kind, ref)`,
  `CREATE INDEX IF NOT EXISTS consent_log_subject ON consent_log (subject, kind, version)`,
];

const encoder = new TextEncoder();
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
/** The exact text a point shows that the proof is made of. K3 (payment) shows its approved sentence on the page (consent.js, data-cbc-text="K3"); every other point shows the notice line. */
export const shownText = (kind: ConsentKind): string => (kind === "K3" ? wordingOf("K3")[0] ?? NOTICE_TEXT : NOTICE_TEXT);
/** The proof of what was shown: sha256 of shownText(kind) (no tick-boxes since 1 Nov 2026: going ahead is the agreement). Hashes the same string the buyer sees. */
export const wordingHash = async (kind: ConsentKind): Promise<string> => hex(await crypto.subtle.digest("SHA-256", encoder.encode(shownText(kind))));

/** Joining by ID in a game made from 28 Dec 2026 has its own version and wording proof; the older records keep theirs. */
const idProof = async (): Promise<[string, string]> => [ID_JOIN_CONSENT_VERSION, hex(await crypto.subtle.digest("SHA-256", encoder.encode(NOTICE_TEXT + " " + ID_JOIN_CONSENT_TEXT)))];

/** REG-S0429: the sentence shown, and hashed, when a list of IDs (no names, no mobile numbers) is added to a game where people get in by ID (consent-text.json K6ID).
 *  The console sends this version only when it has shown that sentence. Lists with names or numbers, and every older record, keep the K6 wording. */
export const ID_LIST_CONSENT_VERSION = "2026-12-29-id";
export const idListHash = async (): Promise<string> => hex(await crypto.subtle.digest("SHA-256", encoder.encode(wordingOf("K6ID" as ConsentKind)[0]!)));
/** True only for a game where people get in by ID and a page that says it showed the ID sentence. */
export const isIdList = (b: any, mode: string): boolean => mode === "id" && b?.consent?.v === ID_LIST_CONSENT_VERSION;

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const STALE_PAGE_MESSAGE = "This page is out of date. Please reload it and try again. Sorry for the trouble.";
/** The answer to a request with no consent payload (or a missing box): the exact sentence the owner chose on 23 Dec 2026 (it used to ask for a tick). */
export const MISSING_CONSENT_MESSAGE = "This page is out of date. Please reload it and try again.";
/** null when the request carries the current Terms version and every box of this point; otherwise the answer to send (HTTP 400, code consent-required). */
export function consentMissing(b: any, kind: ConsentKind): Response | null {
  const c = b?.consent, need = boxesOf(kind);
  const given: unknown[] = Array.isArray(c?.boxes) ? c.boxes : [];
  if (c && typeof c === "object" && (c.v === CONSENT_VERSION || (kind === "K6" && c.v === ID_LIST_CONSENT_VERSION)) && need.length > 0 && need.every((id) => given.includes(id))) return null;
  // a page that was opened before a new Terms version (its cached script sends the old one): the person DID go ahead with the notice shown, so tell them to reload
  if (c && typeof c === "object" && typeof c.v === "string" && c.v !== CONSENT_VERSION) return json({ error: STALE_PAGE_MESSAGE, code: "consent-required", stale: true, kind, version: CONSENT_VERSION }, 400);
  // 23 Dec 2026 (Housie 1.17.19, tracker row REG-S0299, owner answer A): no page asks for a tick any more; every page sends the
  // notice payload by itself, so a request without it comes from a page that is out of date. The answer says so in plain words.
  // Same HTTP status (400), same code (consent-required), same fields; nothing about what is recorded changes.
  return json({ error: MISSING_CONSENT_MESSAGE, code: "consent-required", kind, version: CONSENT_VERSION }, 400);
}

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, "0")).join("");
/** Stores one acceptance. `subject` is an opaque id (the organizer, or the participant's seat), `ref` the game or payment it is about. */
export async function recordConsent(db: D1, o: { subject: string; kind: ConsentKind; ref: string | null; now: number; idJoin?: boolean; idList?: boolean }): Promise<void> {
  const put = db.prepare("INSERT INTO consent_log(id,subject,kind,ref,version,boxes,text_hash,at_ms) VALUES(?,?,?,?,?,?,?,?)");
  if (o.idList) { await put.bind(newId(), o.subject, o.kind, o.ref, ID_LIST_CONSENT_VERSION, boxesOf(o.kind).join(","), await idListHash(), o.now).run(); return; }
  if (o.idJoin) { const [v, h] = await idProof(); await put.bind(newId(), o.subject, o.kind, o.ref, v, boxesOf(o.kind).join(","), h, o.now).run(); return; }
  await db.prepare("INSERT INTO consent_log(id,subject,kind,ref,version,boxes,text_hash,at_ms) VALUES(?,?,?,?,?,?,?,?)")
    .bind(newId(), o.subject, o.kind, o.ref, CONSENT_VERSION, boxesOf(o.kind).join(","), await wordingHash(o.kind), o.now).run();
}

/** recordConsent as a statement that is NOT run yet, so a caller can put it in the same all-or-nothing batch as the thing the person agreed to (publish: the K1 record can no longer be lost between the publish and a repeat). */
export async function consentStatement(db: D1, o: { subject: string; kind: ConsentKind; ref: string | null; now: number }): Promise<D1Stmt> {
  return db.prepare("INSERT INTO consent_log(id,subject,kind,ref,version,boxes,text_hash,at_ms) VALUES(?,?,?,?,?,?,?,?)")
    .bind(newId(), o.subject, o.kind, o.ref, CONSENT_VERSION, boxesOf(o.kind).join(","), await wordingHash(o.kind), o.now);
}

/** The same record as recordConsent, as a statement that takes its subject (the participant id) from the seat just made, so a join can write it in the same batch as the seat. */
export async function consentFromSeat(db: D1, o: { kind: ConsentKind; ref: string; now: number; eid: string; ph: string; idJoin?: boolean }): Promise<D1Stmt> {
  const [version, hash] = o.idJoin ? await idProof() : [CONSENT_VERSION, await wordingHash(o.kind)];
  return db.prepare("INSERT INTO consent_log(id,subject,kind,ref,version,boxes,text_hash,at_ms) SELECT ?, pid, ?, ?, ?, ?, ?, ? FROM seat WHERE eid=? AND ph=?")
    .bind(newId(), o.kind, o.ref, version, boxesOf(o.kind).join(","), hash, o.now, o.eid, o.ph);
}

/** Has this subject ticked this point under the CURRENT Terms version? (Pass `anyVersion` to ask only whether they ever did.) */
export async function hasConsent(db: D1, subject: string, kind: ConsentKind, anyVersion = false): Promise<boolean> {
  const r = anyVersion
    ? await db.prepare("SELECT 1 AS x FROM consent_log WHERE subject=? AND kind=? LIMIT 1").bind(subject, kind).first()
    : await db.prepare("SELECT 1 AS x FROM consent_log WHERE subject=? AND kind=? AND version=? LIMIT 1").bind(subject, kind, CONSENT_VERSION).first();
  return !!r;
}
