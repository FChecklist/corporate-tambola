// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 14 Dec 2026.
// Version 1.17.16: per-network daily allowances for claims, vote and over (D2), the per-ticket claim bound, the vote charge by counted rows, and the purge of the wlim/ counters.
// Cloudflare-Workers-shaped store for the zero-server design. It keeps only what must outlive phones: who joined, which claims were made,
// and the settled results. It never draws numbers and never verifies BLS (a free Worker has ~10 ms CPU; one verify costs ~60 ms),
// so winners are never posted by a person: every phone works them out from the public numbers and reports them, and a result is accepted when several different phones agree (winners.ts).
// D1-compatible: env.DB only uses prepare/bind/run/all/first/batch.
//
// Who may do what:
//   platform key  (env.ORGANIZER_SECRET)  - us: issues organizer keys, runs the daily purge, and can act on any engagement (also single-tenant/local mode).
//   master key    - the organizer's own console: everything for that organizer's engagements, including publishing results, deleting, registering the pause key.
//   AI key        - the organizer's external AI assistant: everything a person could do in the console EXCEPT publishing results, deleting data and
//                   registering/using the pause signing key (pausing needs the organizer's own browser; the AI can only ask, see /control/request).
//                   So an AI can never decide who wins, and never change what the public beacon decides. Every AI call is written to an audit trail (winners.ts).
//   Winners: nobody posts them. Phones report what they worked out and a result is accepted when several different phones agree (winners.ts, quorumFor).
//   nobody        - phones: join, send claims, read results counts, read the engagement info and the signed control file.

import { sameSecret } from "./secret-compare";
import { DEMO_CAP, GRACE_ROUNDS, NEW_GAME_VERIFY, claimLateText, claimWindowOf, HOUSE_ORDER, PRIZE_HOUSES, NEW_GAME_HOUSES, addsUnlucky, UNLUCKY_GONE_MSG, earlyFiveOnTicketOne, brandMomentsFor, BRAND_COLORS, defaultCfg, validateCfg, type EngagementCfg } from "../../../packages/beacon/src/config";
import { openPii, openText, sealPii, sealText } from "./pii";
import { TEST_LOGINS, TEST_LOGIN_CODE, TEST_LOGINS_PER_IP_DAY } from "./testlogins";
import { checkinRequired, ticketDeviceOk, checkinRoute, presenceRoute, presentMsOf, seatOfPidText, splitPlace, withPlace } from "./checkin";
import { TERMS_VERSION } from "./brand";
import RELEASES from "./releases.json";
import { CONSENT_SCHEMA, consentMissing, consentStatement, recordConsent, isIdList, consentFromSeat, hasConsent, CONSENT_VERSION } from "./consent";
import { LINK_MAIL_TTL_MS, aiLinkMail, coHostLinkMail, draftReminderMail, hostLinkMail, newUseAlertMail, signInMail } from "./mails";
import { cancelGame, cancelPreview, entitlementWindowEndMs, paidWindowEndMs, reopenGame, teamEmails } from "./cancel";
import { LEGAL_SCHEMA } from "./legal";
import { GAME_RECORD_SCHEMA, readGameRecords } from "./gamerecord";
import { RIGHTS_SCHEMA, leaveRoute, requestRoute } from "./rights";
import { ADMIN_SCHEMA, adminRoute, adminTick, countError, maintenanceGate } from "./admin";
import { MAIL_LANES_SCHEMA } from "./mail-lanes";
import { ownerStatsRoute } from "./owner-stats";
import { getProspectLink, prospectLinksRoute } from "./prospect-links";
import { cancelSignIn, cleanLocation, demoPassGame, ID_JOIN_CONSENT_TEXT, inviteOnlyError, NEED_NAME_LOCATION_MSG, owner28On, WINNER_FIXED_MSG } from "./owner28";
import { recordServerError } from "./errorbox";
import { readPresence, reportPresence } from "./presence";
import { parseCompactClaim } from "../../../packages/beacon/src/opcodes";
import { LEDGER_SCHEMA } from "./ledger";
import { LEDGERC_SCHEMA, ledgerCTick, ownerLedger } from "./ledgerc";
import { ADJUST_SCHEMA, adjustAnyCur, payablePublic, adjustRoute, packOf } from "./price-adjust";
import { rehearsalBlock } from "./rehearsal-mail";
import { REHEARSAL_SCHEMA, closeRehearsal, listRehearsals, rehearsalFacts, startRehearsal, OVER_MSG, rehearsalFinished } from "./rehearsal";
import { CREDIT_SCHEMA, activeCreditSummary, creditAppliedFor, creditLastDay, creditRoute } from "./credit";
import { cloneGame } from "./clone";
import { acceptOver, acceptWon, endBoundMs, realEndMs, neverStarted, eraseEverything, erasePersonal, erasureOf, fullDeleteAt, lifecycleTick, MAX_AHEAD_MS, personalDeleteAt, SETTINGS_KEEP_MS, recordWinners, reportApi, reportLink } from "./lifecycle";
import { drainBulkMail, retryOutbox, retryRecentOutbox, sendMail } from "./mail";
import { PAY_SCHEMA, issueDueInvoices, payRoute, freeLaunch, payMode, FREE_CAP, MAX_DRAFTS, type PayEnv } from "./payments";
import { handleConsole } from "./console-bridge/bridge";
import { BRIDGE_SCHEMA } from "./console-bridge/schema";
import { consoleAdapter, CONSOLE_KEY_LABEL, REPORT_KEY_LABEL, consoleMade, keyGameEnded, reportUntil, reportKeyMayCall, scopedKeyMayCall, payViaConsoleBlock, upsizeRoute } from "./console-adapter";
import { PACKS, price } from "../../../packages/shared/src/pricing";
import { gamePayLink, payInfo } from "./pay-ai";
import { PARTNER_SCHEMA, partnerRoute } from "./partners";
import { HELPDESK_SCHEMA, HELPER_MANUAL_NOTE, helpdeskCloseStatements, helpdeskRoute, helpdeskSweep, isDeskKeyId, isHelperKey, noteHelperGame, deskGames, deskMayCall } from "./helpdesk";
import { prizesRefusal, prizesOn } from "./approvals";
import { strictAccountEmail, normIdFor, normEmail, normAccountEmail, badIdMessageFor, idWord, empCleanOn, legacyEmpFor } from "./empid";
import { cleanEmail, approvalRulesOn, EMAIL_ENABLED, EMAIL_UNUSABLE_MESSAGE, EMAIL_MISS_PER_10MIN } from "./approvals";
import { normEmp, empHashOf, verifyOf, keptPhone, phoneDigits, cleanName as cleanPersonName, PEOPLE_SCHEMA, COHOST_FROM, HOST_FROM, ORG_FROM, COHOST_LIMIT_DEFAULT, COHOST_LIMIT_MIN, COHOST_LIMIT_MAX, WAITING_MAX, addWaiting, chainOf, cleanPhone, fromCodeOf, inviterOf, joinLinkPage, limitOfInviter, listCount, parseFrom, peopleRoute, personByEmpId, personByPhone, personByToken, srcOf, waitingWho, type PersonRow } from "./people";
import { PAYLINK_SCHEMA, packFor } from "./paylink";
import { consolePayUrl } from "./console-pay";
import { purgePaytestCounters } from "./payfirst";
import { HOST_LINK_TTL_MS, HOST_SCHEMA, confirmHostEmail, emailHashOf, hostForEmail, hostKeyStatus, hostSetupRoute, hostStateRow, identityRow, maskEmail, maskMobile, mintDeviceKey, retireHost } from "./hostsetup";
import { googleClientId, verifyGoogleCredential } from "./google";
import { MODE_SCHEMA, modeRoute, orgIsTest, testFlag } from "./mode";
import { purgeTestData } from "./test-data";
import { frontDoorText, nextHint, GET_BODY_MAX, LINK_KEY, CONVERSATION, aiPaste, manualJson, manualText, type LinkRole } from "./ai-link";
import { factsText } from "./ai-facts";
import { helpFor, helpText } from "./ai-help";
import { HELD_CREDIT_LINE, CONSOLE_NO_PAYLINK, CONSOLE_PAY_NOTE, REFUND_LINE } from "./console-words"; // REFUND_LINE: the owner's one refund sentence (D-06 A)
import { mapJson, mapText } from "./ai-functions";
import { goScreen, screenJson, screenText } from "./ai-go";
import { AUDIT_SCHEMA, auditRequest, analyzeChain, loadRows, logAccess, setHold, isHeld, toCsv, verifyChain, closeAuditFor, sweepAudit, type AuditEnv } from "./audit";
import { VISIT_SCHEMA, beaconRoute, linkVisitor, parseRange, recordFunnelForOrg, visitsJourney, visitsSummary, type VisitEnv } from "./visits";
import { knownDial } from "./phonekit";
import { WINNERS_SCHEMA, acceptVotes, auditAi, confirmPrize, listAiAudit, listPrizes, markGiven, myPrizes, overridePrize } from "./winners";
import { PAUSE_MAX_PARTICIPANTS, addHostKey, safetyForCap, startSafetyForCap, publishControl, readPublished, registerKey, verifyControlSig, type KV } from "../../../packages/beacon/src/control";
import { hostGameOf } from "../../../packages/beacon/src/game";
import { buildGameLog, readSavedGameLog } from "./gamelog";
import { CLAIM_LATE_MSG } from "./modes";
import { callTimeMs } from "./lifecycle";
import { REPORT_NOT_SENT, REPORT_NOT_SENT_CLOSE, reportNotSentBody, reportNotSentSubject, reportStillOwed } from "./deletion";
import { V2_SCHEMA } from "./v2-schema";
import { v2Route, v2AiLabel, v2Purge } from "./v2";
import { claimHolds, startClaimHold, storedHolds, type Waiting } from "./claimhold";
import { linesFor } from "../../../packages/beacon/src/config";
import { NEEDS_CONSOLE_MSG, NOT_BEFORE_MSG, STARTED_MSG, modeTooBig, changesView, describeChanges, goRoundOf, liveOf, logChanges, needsControl, readChanges, whoLabel } from "./modes";
import { QUICKNET } from "../../../packages/beacon/src/index";

export interface D1Result<T = any> { results?: T[]; meta?: { changes?: number } }
export interface D1Stmt { bind(...v: unknown[]): D1Stmt; run(): Promise<D1Result>; all<T = any>(): Promise<D1Result<T>>; first<T = any>(): Promise<T | null> }
export interface D1 { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<D1Result[]> }
export interface R2Like { put(key: string, value: string, opts?: unknown): Promise<unknown>; delete(key: string): Promise<unknown> }
export interface Env {
  DB: D1; ORGANIZER_SECRET?: string; DAILY_WRITE_BUDGET?: string; RUNNER_KEY?: string; ONLY_12S?: string; PHONE_SALT?: string;
  /** The secret that seals names and mobile numbers at rest (AES-256-GCM). Never stored in the database. */
  DATA_KEY?: string;
  /** Optional: the key that hashes network addresses for the public-page visit tracking (visits.ts); when absent it is derived from DATA_KEY. VISIT_DAILY_WRITES caps that tracking's share of the daily write allowance (default 20,000). */
  VISIT_KEY?: string; VISIT_DAILY_WRITES?: string;
  /** Shared secret of the mail service's inbound webhook (e-mail to us asking for a deletion). */
  INBOUND_SECRET?: string;
  /** The scheduled job's own key (it can call only the lifecycle tick, nothing else). */
  CRON_KEY?: string;
  /** "1" on the live site: the Worker refuses every request (503) unless every secret below is set, so a missing key can never fall back to a built-in constant. */
  STRICT_KEYS?: string;
  /** TESTS ONLY: "1" lets the counted routes run without a key (uncounted). Never set in wrangler.toml or on the live Worker. */
  ALLOW_UNKEYED_COUNTERS?: string;
  /** Optional: a public R2 bucket behind a cached custom domain. Phones then read the pause file from the CDN and never invoke the Worker for it. */
  CONTROL_R2?: R2Like; CONTROL_BASE?: string;
  /** Optional: an OpenAI-compatible chat endpoint the OWNER's 'analyze' route may send MASKED aggregates to (never IPs, device ids or names). */
  ANALYZE_AI_URL?: string; ANALYZE_AI_KEY?: string; ANALYZE_AI_MODEL?: string;
  /** Optional and public (it is not a secret): the Google sign-in client id. Without it the "Continue with Google" button is hidden and /api/auth/google answers 404. */
  GOOGLE_CLIENT_ID?: string;
  /** Master console (console-bridge/): the console's public signing keys as "k1:<key>,k2:<key>" (a plain setting, not a secret). Empty means the bridge is dark and every /api/console/ address answers 404. CONSOLE_ORIGIN: where invited helpers are sent to accept. */
  CONSOLE_PUBKEYS?: string; CONSOLE_ORIGIN?: string;
}
const controlKey = (id: string) => `c/${id}.json`;
const controlUrl = (env: Env, id: string) => (env.CONTROL_BASE && env.CONTROL_R2 ? `${env.CONTROL_BASE.replace(/\/$/, "")}/${controlKey(id)}` : null);
/** Keeps the static copy in step with the stored file. Best effort: the Worker's own /control answer stays correct if this fails. */
async function mirrorControl(env: Env, id: string) {
  if (!env.CONTROL_R2) return;
  try { const f = await readPublished(d1kv(env), id); if (f) await env.CONTROL_R2.put(controlKey(id), JSON.stringify({ ...f, ...(await liveField(env, id)) }), { httpMetadata: { contentType: "application/json", cacheControl: "public, max-age=3" } }); } catch { /* the Worker route still serves it */ }
}
/** A claim that came too late is not recorded as a win; it is only remembered here, as a ticket number, a prize and a time, so the Organizer's board can show "too late". */
/** The tiny claim signal: ONE number per game that goes up by one on every claim event (claimed, wrong, too late). Phones ask for it every 2 s (a few bytes, answered from the edge cache) and read the claim list only when it moved. Display only: it never decides a claim. */
async function bumpCv(db: D1, eid: string): Promise<void> {
  try { await db.prepare("INSERT INTO kv(k,v) VALUES(?,'1') ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(v AS INTEGER)+1 AS TEXT)").bind(`cv/${eid}`).run(); } catch { /* the signal is a convenience; the slow claim poll still brings the news */ }
}
async function noteLateClaim(db: D1, eid: string, pid: string, pattern: string, now: number): Promise<void> {
  try { const r = await db.prepare("SELECT v FROM kv WHERE k=?").bind(`claimlate/${eid}`).first<{ v: string }>(); const a: any[] = r ? JSON.parse(r.v) : []; a.push({ t: seatOfPidText(pid), p: pattern, at: now }); await db.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`claimlate/${eid}`, JSON.stringify(a.slice(-200))).run();
    if (a.length > 200) await db.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(v AS INTEGER)+? AS TEXT)").bind(`claimlaten/${eid}`, String(a.length - 200), a.length - 200).run(); // the note keeps the newest 200: what it drops is counted, so the game log can say "and N more"
  } catch { /* best effort */ }
}
/** The game's schedule and modes as they are NOW, riding in the control file every phone, the big screen and the Host's screen already poll: a change made after publishing (a new time, another mode) reaches them all with no new link and no extra requests. */
async function liveField(env: Env, id: string): Promise<{ live?: ReturnType<typeof liveOf>; by?: string[]; holds?: { start: number; end: number }[] }> {
  const h = await storedHolds(env, id); // outside the try: if this read fails, the static copy is left as it was, never rewritten without the holds
  try { const ge = await env.DB.prepare("SELECT tickets, config, start_round, call_seconds FROM engagement WHERE id=?").bind(id).first<any>(); return ge ? { live: liveOf(ge, cfgOf(ge)), by: await readBy(env.DB, id), ...(h.length ? { holds: h } : {}) } : {}; } catch { return h.length ? { holds: h } : {}; }
}
/** Who sent each control message, by sequence number: only the words "Organizer" or "Host", never a name or a key. Rides in the control file so a phone or the big screen can say "paused by the Organizer". */
async function readBy(db: D1, id: string): Promise<string[]> {
  try { const r = await db.prepare("SELECT v FROM kv WHERE k=?").bind(`ctlby/${id}`).first<{ v: string }>(); const a = r ? JSON.parse(r.v) : []; return Array.isArray(a) ? a.map((x: unknown) => (x === "Host" ? "Host" : "Organizer")) : []; } catch { return []; }
}
async function recordBy(db: D1, id: string, seq: number, who: "Organizer" | "Host"): Promise<void> {
  if (!Number.isInteger(seq) || seq < 1 || seq > 500) return;
  try { const a = await readBy(db, id); while (a.length < seq - 1) a.push("Organizer"); a[seq - 1] = who; await db.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`ctlby/${id}`, JSON.stringify(a)).run(); } catch { /* best effort: the banner then says "the Organizer" */ }
}
export const RETENTION_DAYS = 365;
/** An engagement that was never published is forgotten after this many days. */
export const DRAFT_DAYS = 30;
/** New organizer accounts one network address may open in a day (a free-plan guard, not a security wall). */
const STARTS_PER_DAY = 10;
/** Largest page of participants one request returns, so a 10,000-person list never costs a free Worker its ~10 ms of CPU in one go. */
export const PAGE = 2000;
/**
 * Claims DECIDE the winners (the owner's rule, 2026-10-22: the player taps the numbers and presses Claim, or there is no engagement), so they are stored for every game, whatever its size.
 * Every phone reads them (opaque ticket ids only) with the seat list and works the winners out from the claims and the public numbers. A wrong claim (a Bogey) is recorded too: two on the same house put that ticket out of it.
 * (CLAIM_TRACKING_MAX_CAP is kept for older docs: nothing is gated by it any more.)
 */
export const CLAIM_TRACKING_MAX_CAP = 100000;
const tracks = (_e: { cap: number }) => true;
/** How many claims and Bogeys one seat-list answer carries (phones ask again from the newest time they have). */
const CLAIMS_PAGE = 500;
/** The part of the settings every phone needs, public by design: how many tickets, what each house wins, and when the brand breaks are. */
/** The brand strip as phones see it: the full brand (with the logo) from `info`; everywhere else only name and colour (a logo can be 40 KB and a 10,000-person list must not carry it). */
const brandOut = (c: EngagementCfg, withLogo: boolean) => (c.brand ? { brand: withLogo ? c.brand : { name: c.brand.name, color: c.brand.color, ...(c.brand.logo ? { hasLogo: true } : {}) } } : {});
/** What a player is told when the last place is taken (TA07: "game", and who to tell). */
export const GAME_FULL_MSG = "This game is full. Please tell your organizer so they can make room.";
/** The places a game has used: every seat except the ones removed after the start (D4, 3 Nov 2026). A person removed (or who left) once the game has begun keeps their seat row, marked blocked, so the public seat list and every phone's winners stay identical; that seat no longer takes a place, so someone new can join in it. (A seat and its participant row are always written and deleted together, so this is the old participant count less the removed seats, read from one table: no more rows read than before.) One `?` = the game id. */
export const SEATED_SQL = "(SELECT COUNT(*) FROM seat s0 WHERE s0.eid=? AND s0.blocked IS NOT 1)";
/** G: when the game really ended: the phones' confirmed end, or the scheduled end RECOMPUTED now from the current schedule (pauses, breaks, Host presses) and only once it has passed, so it is never a time in the future and is never a stale stored value. A cancelled game has none. Public payload: one number, no names or amounts. */
const endedAtOf = async (env: Env, e: any, now: number): Promise<{ endedAtMs?: number }> => { try { if (e.cancelled_ms || e.unplayed_ms) return {}; /* a game that never ran has no end */ const l = await env.DB.prepare("SELECT end_ms, end_src FROM life WHERE eid=?").bind(e.id).first<{ end_ms: number | null; end_src: string | null }>(); if (l && l.end_src === "phones" && Number(l.end_ms) > 0) return { endedAtMs: Number(l.end_ms) }; if (await neverStarted(env, e)) return {}; const end = await realEndMs(env, e, now); return end !== null && Number.isFinite(end) && end > 0 ? { endedAtMs: end } : {}; /* the organizer's Stop (at once, not a minute later), every prize awarded (D5), or the scheduled end once it has passed */ } catch { return {}; } };
const pub = (e: any, withLogo = false) => { const c = cfgOf(e); return { ...(owner28On(e) && verifyOf(e).mode === "id" ? { idNotice: ID_JOIN_CONSENT_TEXT } : {}), open: !e.closed && approvalRulesOn(e), checkin: checkinRequired(e), tickets: c.tickets, ties: c.ties ?? "share", rewards: c.rewards, breaks: c.breaks, rounds: c.rounds, invites: c.invites, opening: c.opening, closing: c.closing, callMode: c.callMode ?? "auto", startMode: c.startMode ?? "auto", afterPrizes: c.keepCalling ? "keep" : "end", ...(c.claimWindow ? { claimWindow: c.claimWindow } : {}), ...(c.name ? { name: c.name } : {}), ...(c.demo ? { demo: true } : {}), verify: c.verify ?? "number", employeesOnly: !!c.employeesOnly, idKind: c.idKind === "email" ? "email" : "emp", idClean: empCleanOn(e), ...brandOut(c, withLogo) }; };
const cfgJson = (c: EngagementCfg) => JSON.stringify({ ties: c.ties ?? "share", rewards: c.rewards, breaks: c.breaks, rounds: c.rounds, invites: c.invites, opening: c.opening, closing: c.closing, ...(c.callMode === "host" ? { callMode: "host" } : {}), ...(c.startMode === "manual" ? { startMode: "manual" } : {}), ...(c.keepCalling ? { keepCalling: true } : {}), ...(c.claimWindow ? { claimWindow: c.claimWindow } : {}), ...(c.name ? { name: c.name } : {}), ...(c.brand ? { brand: c.brand } : {}), ...(c.demo ? { demo: true } : {}), ...(c.verify ? { verify: c.verify } : {}), ...(c.idKind === "email" ? { idKind: "email" } : {}), ...(c.prizePlan ? { prizePlan: c.prizePlan } : {}), ...(c.employeesOnly ? { employeesOnly: true } : {}) });
/** Host mode (a Host presses a button for each number) makes every phone ask for the Host's presses every few seconds: the same size limit as the pause. */

/** Privacy and lifecycle: sealed personal data, the role / inviter / invite kind / source of a seat, when each game ended, the winners record that outlives the personal data, and the votes that tell us a game is over. */
export const PRIVACY_SCHEMA: string[] = [
  `ALTER TABLE participant ADD COLUMN pii TEXT`,
  `ALTER TABLE seat ADD COLUMN role TEXT`,
  `ALTER TABLE seat ADD COLUMN inv INTEGER`,
  `ALTER TABLE seat ADD COLUMN cat TEXT`,
  `ALTER TABLE seat ADD COLUMN src TEXT`,
  `CREATE TABLE IF NOT EXISTS life (eid TEXT PRIMARY KEY, end_ms INTEGER NOT NULL, end_src TEXT NOT NULL, report_ms INTEGER, report_state TEXT, purged_ms INTEGER, tries INTEGER NOT NULL DEFAULT 0, notified INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS winner (eid TEXT NOT NULL, round INTEGER NOT NULL, pattern TEXT NOT NULL, ordinal INTEGER NOT NULL, seat INTEGER NOT NULL, idx INTEGER, at_ms INTEGER, src TEXT NOT NULL, PRIMARY KEY (eid, round, pattern, ordinal, seat))`,
  `CREATE TABLE IF NOT EXISTS overvote (eid TEXT NOT NULL, seat INTEGER NOT NULL, at_ms INTEGER NOT NULL, PRIMARY KEY (eid, seat))`,
];

export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS engagement (id TEXT PRIMARY KEY, start_round INTEGER NOT NULL, call_seconds INTEGER NOT NULL, cap INTEGER NOT NULL, created_ms INTEGER NOT NULL, org TEXT, closed INTEGER NOT NULL DEFAULT 0, pack INTEGER, tickets INTEGER NOT NULL DEFAULT 1, config TEXT)`,
  `CREATE TABLE IF NOT EXISTS participant (eid TEXT NOT NULL, pid TEXT NOT NULL, phone_hash TEXT NOT NULL, name TEXT, joined_ms INTEGER NOT NULL, PRIMARY KEY (eid, pid))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS participant_phone ON participant (eid, phone_hash)`,
  `CREATE TABLE IF NOT EXISTS claim (eid TEXT NOT NULL, pid TEXT NOT NULL, pattern TEXT NOT NULL, round INTEGER NOT NULL DEFAULT 1, idx INTEGER NOT NULL, at_ms INTEGER NOT NULL, PRIMARY KEY (eid, pid, pattern, round))`,
  `CREATE TABLE IF NOT EXISTS settled (eid TEXT NOT NULL, pattern TEXT NOT NULL, ordinal INTEGER NOT NULL DEFAULT 1, round INTEGER NOT NULL DEFAULT 1, idx INTEGER NOT NULL, pids TEXT NOT NULL, PRIMARY KEY (eid, pattern, ordinal, round))`,
  `CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, writes INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS organizer_key (hash TEXT PRIMARY KEY, org TEXT NOT NULL, kind TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, created_ms INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ctl_request (id INTEGER PRIMARY KEY AUTOINCREMENT, eid TEXT NOT NULL, action TEXT NOT NULL, note TEXT, at_ms INTEGER NOT NULL, open INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS suggestion (id INTEGER PRIMARY KEY AUTOINCREMENT, org TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', note TEXT, votes INTEGER NOT NULL DEFAULT 1, created_ms INTEGER NOT NULL, title_hash TEXT NOT NULL, UNIQUE (org, title_hash))`,
  `CREATE TABLE IF NOT EXISTS suggestion_vote (sid INTEGER NOT NULL, org TEXT NOT NULL, PRIMARY KEY (sid, org))`,
  `CREATE TABLE IF NOT EXISTS login_code (email_hash TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_ms INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, win_start INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0)`,
  ...PAY_SCHEMA,
  ...PARTNER_SCHEMA,
  // a seat is a participant's place in the engagement: its number makes the ticket collision-free, and `dev` ties the ticket to the one device that joined
  `CREATE TABLE IF NOT EXISTS seat (eid TEXT NOT NULL, seq INTEGER NOT NULL, pid TEXT NOT NULL, ph TEXT NOT NULL, dev TEXT, PRIMARY KEY (eid, seq))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS seat_phone ON seat (eid, ph)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS seat_pid ON seat (eid, pid)`,
  // the beacon round a seat joined in, when that was after the game began (0 = joined in time): every phone counts that person's numbers from there
  `ALTER TABLE seat ADD COLUMN jr INTEGER`,
  ...PRIVACY_SCHEMA,
  ...WINNERS_SCHEMA,
  // a key made only for an e-mail lives 24 hours: after expires_ms it is treated like an unknown key (null = never expires, as before)
  `ALTER TABLE organizer_key ADD COLUMN expires_ms INTEGER`,
  // the one-click sign-in link in the sign-in e-mail: only its hash is kept, single use, same expiry as the 6-digit code
  `ALTER TABLE login_code ADD COLUMN link_hash TEXT`,
  // the version of the Terms an organizer accepted by continuing (create engagement, sign in)
  `CREATE TABLE IF NOT EXISTS organizer_terms (org TEXT NOT NULL, version TEXT NOT NULL, at_ms INTEGER NOT NULL, via TEXT NOT NULL, PRIMARY KEY (org, version))`,
  // partner codes are random; the partner's mobile number and e-mail are kept only as salted hashes
  `ALTER TABLE partner ADD COLUMN phone_hash TEXT`,
  `ALTER TABLE partner ADD COLUMN email_hash TEXT`,
  // the internal audit log (append-only, hash-chained, sealed), the owner's access log, deletion certificates and anonymous statistics, legal holds
  ...AUDIT_SCHEMA,
  // first-party visitor-journey tracking of the public pages, and its anonymous per-day totals
  ...VISIT_SCHEMA,
  // TEST / LIVE mode (mode.ts): the mode row, the owner's e-mail allow-list, the mail event log and the is_test flags
  ...MODE_SCHEMA,
  // roles (Organizer / Host / Co-host): a short private label on each Host and Co-host key (0014_roles.sql)
  `ALTER TABLE organizer_key ADD COLUMN label TEXT`,
  // cancel a game, refund, credit note, Host e-mail, Co-host bound to one game (0015_cancel_refund.sql)
  `ALTER TABLE engagement ADD COLUMN cancelled_ms INTEGER`,
  `ALTER TABLE engagement ADD COLUMN cancelled_by TEXT`,
  `ALTER TABLE organizer_key ADD COLUMN email_sealed TEXT`,
  `ALTER TABLE organizer_key ADD COLUMN eid TEXT`,
  `ALTER TABLE organizer_key ADD COLUMN pii TEXT`,
  `ALTER TABLE payment ADD COLUMN eid TEXT`,
  `ALTER TABLE payment ADD COLUMN confirming_ms INTEGER`,
  `CREATE INDEX IF NOT EXISTS payment_eid ON payment (eid)`,
  `CREATE TABLE IF NOT EXISTS refund (payment_id TEXT PRIMARY KEY, eid TEXT, org TEXT, currency TEXT NOT NULL, paid REAL NOT NULL, fee REAL NOT NULL, refund REAL NOT NULL, refund_status TEXT NOT NULL, rzp_refund_id TEXT, is_test INTEGER NOT NULL DEFAULT 0, note TEXT, requested_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS credit_note (token TEXT PRIMARY KEY, payment_id TEXT UNIQUE NOT NULL, brand TEXT NOT NULL, fy TEXT NOT NULL, seq INTEGER NOT NULL, number TEXT NOT NULL, issued_ms INTEGER NOT NULL, data TEXT NOT NULL, UNIQUE (brand, fy, seq))`,
  // people, links and joining (0016_people.sql): one list per inviter, personal links, the waiting room, a blocked flag for removed seats
  ...PEOPLE_SCHEMA,
  // brand on the ticket needs no table (it lives in the game's settings); pay links anyone can open, and the Host first open (0017_brand_paylink_google.sql)
  ...PAYLINK_SCHEMA,
  ...HOST_SCHEMA,
  // credit instead of refunds, games that did not start, create a game like this one (0018_credit_retention_clone.sql)
  ...CREDIT_SCHEMA,
  ...LEGAL_SCHEMA,
  // one clear payment ledger for every product and website, plus the webhook log (0020_payment_ledger.sql)
  ...LEDGER_SCHEMA,
  // every Terms tick: who, which point, which game or payment, the Terms version, the boxes, a hash of the wording shown, the time (0021_consent.sql)
  ...CONSENT_SCHEMA,
  // ledger C: txn_id, fee/tax/method/bank reference on a payment, every payment attempt (success and failure), refunds, commission sync marks (0022_ledger_c.sql)
  ...LEDGERC_SCHEMA,
  ...RIGHTS_SCHEMA,
  // the owner's desk: the mail service's bounce / complaint / delivery events (admin.ts)
  ...ADMIN_SCHEMA,
  // Help Desk: a Refer-and-earn partner prepares games for an Organizer, who publishes with one tap (helpdesk.ts, 0025_helpdesk.sql)
  ...HELPDESK_SCHEMA,
  // real housie: a wrong claim (a Bogey) is recorded like a claim; two on the same house put that ticket out of it, on every phone alike (0026_bogey.sql)
  `CREATE TABLE IF NOT EXISTS bogey (id INTEGER PRIMARY KEY AUTOINCREMENT, eid TEXT NOT NULL, pid TEXT NOT NULL, pattern TEXT NOT NULL, round INTEGER NOT NULL DEFAULT 1, at_ms INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS bogey_eid ON bogey (eid, at_ms)`,
  `CREATE INDEX IF NOT EXISTS claim_eid_at ON claim (eid, at_ms)`,
  `CREATE TABLE IF NOT EXISTS partner_key (key_hash TEXT PRIMARY KEY, code TEXT NOT NULL, created_ms INTEGER NOT NULL)`, // Refer & earn: one key per phone or laptop that signed in by e-mail
  // the permanent settings record of every game, no personal data in it (0028_game_record.sql)
  ...GAME_RECORD_SCHEMA,
  ...REHEARSAL_SCHEMA,
  // the owner's private price for one game id, and its audit rows (0030_price_adjust.sql)
  ...ADJUST_SCHEMA,
  // the set-up steps (sign-in, create, publish) looked these tables up by organizer with no index = a full scan of the table several times per game (0031_setup_indexes.sql; 13 Nov 2026)
  "CREATE INDEX IF NOT EXISTS organizer_key_org ON organizer_key (org)",
  "CREATE INDEX IF NOT EXISTS entitlement_org ON entitlement (org, eid)",
  "CREATE INDEX IF NOT EXISTS engagement_org ON engagement (org)",
  // V2 (13 Nov 2026, 0032_v2_changes.sql): game keys, Host keys without personal data, the AI label, certificates, support tickets, claim review, Host hand-over (all additive)
  ...V2_SCHEMA,
  // mail lanes (1.11.0, 0033_mail_lanes.sql): the send counter, the per-mail state from the provider, the do-not-mail list, the waiting bulk mail (mail-lanes.ts)
  ...MAIL_LANES_SCHEMA,
  // the master console bridge (migration game_role): who may do what in one game by e-mail, assertion ids used, one-time hand-off links
  ...BRIDGE_SCHEMA,
];

const PATTERNS = new Set<string>([...HOUSE_ORDER.filter((k) => k !== "unlucky"), "lucky"]);
/** A house a phone may claim: a known house, or a known house of ONE ticket ("top@1", "full@2"; 1.9.0). */
const patOk = (p: unknown): boolean => typeof p === "string" && (PATTERNS.has(p) || (/^[a-z0-9]{3,12}@[12]$/.test(p) && PATTERNS.has(p.slice(0, p.indexOf("@"))) && !["full2", "lucky"].includes(p.slice(0, p.indexOf("@"))))); // houses a phone may claim (Unlucky is never claimed: it is decided by comparing tickets)
/** What the organizer set for this engagement (tickets per participant, reward lines, brand breaks); plain defaults when nothing was set. */
const cfgOf = (e: { tickets?: number; config?: string | null }): EngagementCfg => {
  try { const j = e.config ? JSON.parse(e.config) : {}; const v = validateCfg({ tickets: e.tickets ?? 1, ties: j.ties, rewards: j.rewards, breaks: j.breaks, rounds: j.rounds, invites: j.invites, opening: j.opening, closing: j.closing, name: j.name, brand: j.brand, demo: j.demo, verify: j.verify, employeesOnly: j.employeesOnly, idKind: j.idKind, prizePlan: j.prizePlan, callMode: j.callMode === "host" ? "host" : undefined, startMode: j.startMode === "manual" ? "manual" : undefined, afterPrizes: j.keepCalling ? "keep" : undefined, claimWindow: j.claimWindow }, undefined, { stored: true }); if (v.ok) return v.cfg; } catch { /* fall through */ }
  return defaultCfg();
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
/** The claims and Bogeys of an engagement from time `after` on (inclusive: a phone asks again from the newest time it has and drops what it already knows), oldest first, one page. Opaque ticket ids only. */
export const CLAIM_EXTRAS = 1; // D-22: one extra claim is kept beside a slot's first one, so a slot never holds more than two rows
/** The house of a stored claim row: extra claims are stored as "<house>~<call>". */
export const houseOfRow = (pattern: string): string => String(pattern).split("~")[0]!;
export async function publicClaims(db: D1, eid: string, after: number): Promise<{ pid: string; pattern: string; round: number; idx: number; atMs: number; bogey?: true }[]> {
  const c = (await db.prepare("SELECT pid, pattern, round, idx, at_ms FROM claim WHERE eid=? AND at_ms>=? ORDER BY at_ms, pid LIMIT ?").bind(eid, after, CLAIMS_PAGE).all<{ pid: string; pattern: string; round: number; idx: number; at_ms: number }>()).results ?? [];
  const b = (await db.prepare("SELECT pid, pattern, round, at_ms FROM bogey WHERE eid=? AND at_ms>=? ORDER BY at_ms, id LIMIT ?").bind(eid, after, CLAIMS_PAGE).all<{ pid: string; pattern: string; round: number; at_ms: number }>()).results ?? [];
  // each list is a time-ordered prefix of its own: the merged page is complete only up to the earlier "last row" of a list that hit the page limit. Anything later is left for the next page, or a phone's cursor would jump over claims it never received.
  let upto = Infinity; if (c.length >= CLAIMS_PAGE) upto = Math.min(upto, c[c.length - 1]!.at_ms); if (b.length >= CLAIMS_PAGE) upto = Math.min(upto, b[b.length - 1]!.at_ms);
  return [...c.map((x) => ({ pid: x.pid, pattern: houseOfRow(x.pattern), round: x.round, idx: x.idx, atMs: x.at_ms })), ...b.map((x) => ({ pid: x.pid, pattern: x.pattern, round: x.round, idx: -1, atMs: x.at_ms, bogey: true as const }))].filter((x) => x.atMs <= upto).sort((x, y) => x.atMs - y.atMs);
}
/** The public beacon, relayed (GET /api/beacon/<chain>/public/<round|latest>): a company network that blocks the beacon's own servers can still reach this site, so the numbers still come. Only the beacon's one chain and plain round numbers are passed on (never an open proxy); the phone checks every answer against the beacon's public key, so this is only a postman. A finished round never changes, so it is cached for good. */
async function beaconRelay(req: Request, chain: string, round: string): Promise<Response> {
  if (chain !== QUICKNET.chainHash) return json({ error: "Not found" }, 404);
  const key = new Request(new URL(`/api/beacon/${chain}/public/${round}`, req.url).toString());
  const cache = (globalThis as any).caches?.default as { match(r: Request): Promise<Response | undefined>; put(r: Request, x: Response): Promise<void> } | undefined;
  if (cache) { try { const hit = await cache.match(key); if (hit) return hit; } catch { /* no cache here */ } }
  for (const m of QUICKNET.mirrors) {
    try {
      const r = await fetch(`${m}/${chain}/public/${round}`, { signal: AbortSignal.timeout(3500) });
      if (r.status === 404) return json({ error: "That round is not published yet." }, 404);
      if (!r.ok) continue;
      const res = new Response(await r.text(), { headers: { "content-type": "application/json", "cache-control": round === "latest" ? "public, max-age=1" : "public, max-age=31536000, immutable", "access-control-allow-origin": "*" } });
      if (cache) { try { await cache.put(key, res.clone()); } catch { /* not cached */ } }
      return res;
    } catch { /* the next mirror */ }
  }
  return json({ error: "The number service cannot be reached right now. Please try again in a moment." }, 502);
}
/** One shared answer per place per `ttlSec` seconds for a public read that is the same for everybody (the data centre's Cache API; absent in tests and local runs: then every call answers itself). Calls with a sign-in are never shared. Only a 200 is kept. */
async function sharedRead(req: Request, ttlSec: number, make: () => Promise<Response>): Promise<Response> {
  const cache = (globalThis as any).caches?.default as { match(r: Request): Promise<Response | undefined>; put(r: Request, x: Response): Promise<void> } | undefined;
  if (!cache || req.method !== "GET" || req.headers.get("x-organizer") || req.headers.get("authorization")) return make();
  const key = new Request(req.url, { method: "GET" });
  try { const hit = await cache.match(key); if (hit) return hit; } catch { /* no cache here */ }
  const res = await make();
  if (res.status === 200) { try { const keep = new Response(await res.clone().text(), { status: 200, headers: { "content-type": res.headers.get("content-type") ?? "application/json", "cache-control": `public, max-age=${ttlSec}` } }); await cache.put(key, keep); } catch { /* not kept */ } }
  return res;
}
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const randHex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
const MAX_BODY = 4096;
/** The gap between two numbers: 6, 9, 12 or 15 seconds (the console offers these; the server holds every caller, an AI included, to them). */
const GAPS = [6, 9, 12, 15];
const GAP_MSG = "The gap between numbers can be 6, 9, 12 or 15 seconds.";
const TICKETS_LOCKED_MSG = "People have already joined, so the number of tickets cannot be changed to or from 3. Make a new game for 3 tickets each.";
/** NEW games use one speed, a new number every 12 seconds (the live site sets ONLY_12S="1"). Older games keep the speed they have; copying a game gives the copy 12. */
export const ONLY_12S_MSG = "When the game calls the numbers itself, new games use one speed: a new number every 12 seconds.";
export const only12 = (env: any): boolean => String(env?.ONLY_12S ?? "") === "1";
/** A game that is not paid for yet can be set at most 30 days ahead; once it is paid, up to 365 days from the payment (the life of its credit; the server enforces both for the console, the API and an AI alike). */
/** WO-10 (1.17.20, owner answer A, 23 Dec 2026): what a Co-host hears before taking the role (the two K5 gates in the router). It replaces the old tick-box sentence (there is no box: the Co-host link has a Continue button). Same status 400 and code consent-required. */
export const COHOST_ROLE_FIRST = "Please open your Co-host link and press Continue to take the role first.";
const TOO_FAR = "A game that is not paid for yet can be set at most 30 days ahead. Please pick a day within the next 30 days. Once it is paid you can move it to any day within 365 days of the payment.";
const AFTER_PAID_WINDOW = (endMs: number) => `Pick a date on or before ${creditLastDay(endMs)}: a paid game can be moved to any day within 365 days of the payment.`;
/** Settings and game creation may carry a brand logo (at most 30 KB decoded, about 40 KB as text). */
const BRAND_BODY_MAX = 60_000;
const ID = /^[A-Za-z0-9_-]{4,40}$/;
/** A game id sent with a Host link request, kept only if it is a game of this account (so a link can never point into someone else's game); otherwise "". */
async function ownGameId(env: Env, org: string, v: unknown): Promise<string> {
  if (typeof v !== "string" || !ID.test(v)) return "";
  return (await env.DB.prepare("SELECT 1 AS x FROM engagement WHERE id=? AND org=?").bind(v, org).first()) ? v : "";
}
const GENESIS = 1692803367; // drand quicknet; round r is published at GENESIS + (r-1)*3 s (UTC)
const roundMs = (r: number) => (GENESIS + (r - 1) * 3) * 1000;
/** An unpaid engagement is held from this long BEFORE its start, so every phone (they check every few seconds) knows before the first number would be shown. */
const LOCK_LEAD_MS = 45_000;
/** A DEMO GAME (config.demo): a real game, free, for up to DEMO_CAP people. It publishes without payment and is never held; the organizer may make it a real game (choose a pack and pay) at any time: pay.ts clears the mark. */
const DEMO_CAP_MSG = "A demo game is for up to 10 people. Make it a real game to invite more.";
const DEMO_PAY_MSG = "To make this a real game, choose the number of people and pay for it. Until then it stays a demo game.";
const isDemo = (e: { tickets?: number; config?: string | null }) => !!cfgOf(e).demo;
const roundOfMs = (ms: number) => Math.floor((ms / 1000 - GENESIS) / 3) + 1;
/** A published engagement is open to participants even before it is paid for; a draft is not. Paid engagements are always published. */
async function isPublished(env: Env, e: { id: string; pack: number | null }): Promise<boolean> {
  if (e.pack !== 0) return true;
  return !!(await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`pub/${e.id}`).first());
}
const istTime = (ms: number) => lowerAmPm(new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })) + " IST";
/** The organizer is e-mailed once, and only about their own engagement. A mail is a nudge, never a requirement. */
async function nudge(env: Env, id: string, flag: string, now: number, subject: string, text: string): Promise<void> {
  try {
    if (await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`${flag}/${id}`).first()) return;
    const c = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`contact/${id}`).first<{ v: string }>();
    if (!c) return;
    // Claim before sending: of two requests that both passed the check above, only the one that wrote the flag sends the mail.
    const claim = await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`${flag}/${id}`, String(now)).run();
    if (!(claim.meta?.changes ?? 0)) return;
    await sendMail(env as PayEnv, env.DB, JSON.parse(c.v).email, subject, text, now);
  } catch { /* never block a request on a nudge */ }
}

async function body(req: Request, max = MAX_BODY): Promise<any | null> {
  const t = await req.text();
  if (t.length > max) return null;
  const short = parseCompactClaim(t); if (short) return short; // a claim sent in the short form (opcodes.ts); the JSON form works exactly as before
  try { const v = JSON.parse(t); return v && typeof v === "object" ? v : null; } catch { return null; }
}

/** Free-plan guard: refuse politely before the daily write cap is hit, so a busy day never turns into a surprise failure or a bill. */
/**
 * The owner's own testing accounts (owner order 2026-10-25): a game made by one of these accounts, up to the size shown, is treated as already paid for (Rs 0), so the real site can be tested end to end
 * at 100, 250 or 1,000 people without anyone paying. Nothing about it is shown to the public: the size list is the same for everybody. An account is named by its e-mail address; `until` ends the permission.
 * At most 3 unused free packs exist for an account at a time. No payment, invoice or mail is made. Remove an entry (or let `until` pass) to stop it.
 */
export const OWNER_TEST_FREE: { email: string; maxCap: number; until: number }[] = [
  { email: "demo1@xyz.in", maxCap: 1000, until: Date.UTC(2026, 11, 1) }, // the test sign-in (code always 123456, no mail): used only by the test programs; ends on 8 Nov 2026. The owner's real addresses are NOT on this list: they see the real, unpaid first-time flow.
];
/**
 * Demo passes (owner order 2026-10-26): a long secret link that gives the account that opens it ONE free game (Rs 0) of up to `cap` people, for a prospect the owner chose, one to one.
 * Nothing is shown to the public and the size list and prices stay the same for everybody. Only the hashes of the links are here; the links themselves are given by hand and are not in this repository.
 * A link works once (the first account to use it keeps it), until `until`. Remove an entry (or let `until` pass) to switch it off. The free pack is the same kind of pack the Rs 0 test account gets.
 */
export const DEMO_PASSES: { hash: string; cap: number; label: string }[] = [
  { hash: "b51937647daa88f4f2d10a3f8e947868a5b6b762c7db8fa9e181f1acd36a50ea", cap: 100, label: "owner-100-1" },
  { hash: "df728b8681563a086b80c10438396ecec2c97c2be55f4f3c39546d593fb7b6d7", cap: 250, label: "owner-250-2" },
  { hash: "89f5ec33bac14e43315cf267e0cd396cf1ba6cf4a0b85464b99c9a42d14bd729", cap: 100, label: "test-100-1" },
  { hash: "b562320633e7237d5a6aad7f880795cc58cdf030396c233ec6ff79b724cb5292", cap: 100, label: "test-100-2" },
  { hash: "09d993f7f4cee709843b24a104ed82050091cd36da847ab29022ff23abe70ff0", cap: 250, label: "test-250-3" },
  { hash: "b26af752fc2d5712d46f60a74f703726d98cd62b61a1ab28d09c3cf7851caa79", cap: 250, label: "test-250-4" },
  { hash: "34c2bac240bb48c644b4f7bfd854ed32bbf493d79b74250de9bf1a7b49e5f22f", cap: 100, label: "spare-100-1" },
  { hash: "fd232678e0d5d7f03e794a4b5ce31e77e05a8647378534fadaae334fe8dbda97", cap: 100, label: "spare-100-2" },
  { hash: "cfb61c8d8d564264e0ec2f7b2df482be7af09e09b142778ea6c0e38300279288", cap: 100, label: "spare-100-3" },
  { hash: "2acf6f39b4e0b38e9b1620b8743814a3ba92d6159b30148627fe2ffa7a5ec16c", cap: 100, label: "spare-100-4" },
  { hash: "d9dfc782c2b8e4e9682b21939f6bde7aadcd628eae8b594d9a53c7ef53df9175", cap: 100, label: "spare-100-5" },
  { hash: "e23c3a030e2fa2c08f6cccc62af21db0e21268af6729b1f4f8dafa760413e238", cap: 100, label: "spare-100-6" },
  { hash: "d40694ab34af152b2a61249c443dc4fee3460228b772ad460125331a957fe827", cap: 100, label: "spare-100-7" },
  { hash: "f21b157b6fbceb52fb8d8ce03dd6d6535b6fcc6d8026d5a3eb0ea27983962c6d", cap: 100, label: "spare-100-8" },
  { hash: "b702016aa9e39355139965b2ae903ad856c3e698af0a0c57104c7238bba51656", cap: 250, label: "spare-250-9" },
  { hash: "abbbbd09ea567011ca650a7339bdf0be3f396b47b8ad26accebeb0b06c24a06b", cap: 250, label: "spare-250-10" },
  { hash: "a652e6281bbb69ac7e541330616f4fb4b126589fb091ba7c972db2d7762ed090", cap: 250, label: "spare-250-11" },
  { hash: "739aea11a618891b108a9fb0d2b0ad1f14648b10c97be1b061af1a5f9118a7ff", cap: 250, label: "spare-250-12" },
  { hash: "63fb7955192f025b1369a8582df9a2f960bfbd2b235c6ce3a30723df39a2e843", cap: 250, label: "spare-250-13" },
  { hash: "fe6714b409e9cdd7e0f6923cde66eb4760c96970516cf74b137012eef301a2e4", cap: 250, label: "spare-250-14" },
  { hash: "1e4070340de09cfdede946eaeab7cc1e9d0bc172d8b25e64a5c11da11c6573c9", cap: 250, label: "spare-250-15" },
  { hash: "109161f9e77651559a2973ae4e5624209a98065419c5e41defca9481d30cfacc", cap: 250, label: "spare-250-16" },
];
export const DEMO_PASS_UNTIL = Date.UTC(2026, 11, 31);
const passShape = (x: unknown): string => (typeof x === "string" && /^[0-9a-f]{32}$/i.test(x.trim()) ? x.trim().toLowerCase() : "");
/** Uses a demo pass for an account: ONE free pack of the pass's size, once (the first account to use a pass keeps it; the same account may open it again). */
async function redeemDemoPass(env: Env, org: string, rawToken: string, now: number): Promise<{ status: number; body: any; busy?: boolean }> {
  const bad = { status: 404, body: { error: "This demo link is not valid or has ended. Please ask for a new one.", code: "pass-invalid" } };
  const tok = passShape(rawToken);
  if (!tok || now > DEMO_PASS_UNTIL) return bad;
  const ph = await sha("dpass|" + tok);
  let def: { cap: number; label: string } | undefined = DEMO_PASSES.find((x) => x.hash === ph);
  if (!def) { // a one-time prospect link made from the owner's console (prospect-links.ts): switched off or past its date, it is refused even before use
    const pl = await getProspectLink(env.DB, ph);
    if (pl && !pl.on) return { status: 404, body: { error: "This demo link is not valid or has ended. It has been switched off. Please ask for a new one.", code: "pass-off" } };
    if (pl && now > pl.exp) return { status: 404, body: { error: "This demo link is not valid or has ended. It was open for a limited time. Please ask for a new one.", code: "pass-expired" } };
    if (pl) def = { cap: pl.cap, label: pl.label };
  }
  if (!def) return bad;
  if (!(await spend(env, now, 4))) return { status: 503, body: {}, busy: true };
  // One all-or-nothing step: the link is marked used and the free pack is given together, so a failure in between can never use up a link and give nothing.
  // The random `n` makes this call's row unique, so the pack is added only when the row in the table is the one written here.
  const mark = JSON.stringify({ org, at: now, label: def.label, n: randHex(6) });
  const [first] = await env.DB.batch([
    env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO NOTHING").bind(`dpass/${ph}`, mark),
    env.DB.prepare("INSERT INTO entitlement(id,org,pack,payment_id,eid,created_ms) SELECT ?,?,?,'demo-pass',NULL,? WHERE EXISTS (SELECT 1 FROM kv WHERE k=? AND v=?)").bind("dp_" + randHex(6), org, def.cap, now, `dpass/${ph}`, mark),
  ]);
  if (!(first as any)?.meta?.changes) { // used before: the same account may open it again (nothing more is given); anybody else is told it is taken
    const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`dpass/${ph}`).first<{ v: string }>();
    let who = ""; try { who = JSON.parse(row?.v ?? "{}").org ?? ""; } catch { /* unreadable */ }
    if (who === org) return { status: 200, body: { ok: true, again: true, cap: def.cap } };
    return { status: 409, body: { error: "This demo link has already been used. Please ask for a new one.", code: "pass-used" } };
  }
  return { status: 200, body: { ok: true, cap: def.cap } };
}
/** The link's secret is kept with the e-mail address while the person signs in, so it is used whichever browser finishes the sign-in (for example the one-click link in the e-mail opening in a mail app). Only a secret that belongs to a real pass is kept. */
async function holdPassForSignIn(env: Env, eh: string, rawToken: unknown, now: number): Promise<void> {
  const tok = passShape(rawToken); if (!tok) return;
  const ph = await sha("dpass|" + tok); if (!DEMO_PASSES.some((x) => x.hash === ph) && !(await getProspectLink(env.DB, ph))) return;
  await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`loginpass/${eh}`, JSON.stringify({ t: tok, at: now })).run();
}
async function useHeldPass(env: Env, org: string, eh: string, now: number): Promise<void> {
  try {
    const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`loginpass/${eh}`).first<{ v: string }>();
    if (!row) return;
    await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`loginpass/${eh}`).run();
    const x = JSON.parse(row.v); if (now - Number(x.at) <= 2 * 3_600_000) await redeemDemoPass(env, org, String(x.t), now);
  } catch { /* the pass is only a gift: sign-in never fails because of it */ }
}
async function ownerTestGrant(env: Env, org: string, cap: number, now: number, runner = false): Promise<boolean> {
  if (!runner) return false; // the free owner-test packs need the runner key (RUNNER_KEY)
  for (const t of OWNER_TEST_FREE) {
    if (now > t.until || cap > t.maxCap) continue;
    const eh = await sha("email|" + normEmail(t.email));
    if (!(await env.DB.prepare("SELECT 1 AS x FROM organizer_email WHERE email_hash=? AND org=?").bind(eh, org).first())) continue;
    const open = (await env.DB.prepare("SELECT COUNT(*) AS c FROM entitlement WHERE org=? AND payment_id='owner-test' AND eid IS NULL").bind(org).first<{ c: number }>())?.c ?? 0;
    if (open >= 3) return true; // enough unused free packs already
    await env.DB.prepare("INSERT INTO entitlement(id,org,pack,payment_id,eid,created_ms) VALUES(?,?,?,'owner-test',NULL,?)").bind("ot_" + randHex(6), org, t.maxCap, now).run();
    return true;
  }
  return false;
}
async function spend(env: Env, now: number, n = 1): Promise<boolean> {
  const budget = Number(env.DAILY_WRITE_BUDGET ?? 80_000); // D1 free cap is 100,000 rows written per day; keep a 20% margin
  const d = day(now);
  const row = await env.DB.prepare("SELECT writes FROM usage WHERE day=?").bind(d).first<{ writes: number }>();
  if ((row?.writes ?? 0) + n > budget) return false;
  await env.DB.prepare("INSERT INTO usage(day,writes) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET writes=writes+?").bind(d, n, n).run();
  return true;
}
/** An AI key (or a Host) never receives or sends names and mobile numbers: the organizer loads the list in the console. */
const CONSOLE_ONLY = () => json({ error: "Names and mobile numbers are handled by the owner in the console, not by the AI. Ask the owner to paste the list in the Participants card. You can set the limit with settings and refer to people by ticket number." }, 403);
/** One network address may open only so many NEW seats a day: protects the shared daily write budget from a script.
 *  A whole office or hall sits behind ONE address, so the allowance of a PAID game never falls below its pack: one address may seat up to the pack's size in a minute (and three times that in a day).
 *  The base figures (the environment's JOIN_PER_IP_MINUTE / JOIN_PER_IP_DAY, else the defaults below) still apply to an unpaid game and to the waiting room, so a script cannot use a big free game to burn the write budget. */
const JOIN_PER_IP_DAY = 1500, JOIN_PER_IP_MINUTE = 200, ID_MISS_PER_10MIN = 30;
/** RUNNER_KEY (owner order 5 Nov 2026): a long secret set as a Worker secret. The owner's test programs send it as X-Runner-Key; ONLY then are the test sign-in, the free owner-test packs and the join-guard bypass honoured.
 *  Without the header (or when no key is set) everything behaves exactly as for the public. Compared in constant time; a short key counts as no key. */
function runnerOk(env: Env, req: Request): boolean {
  const k = String((env as any).RUNNER_KEY ?? ""), h = req.headers.get("x-runner-key") ?? "";
  if (k.length < 32 || h.length !== k.length) return false;
  let d = 0; for (let i = 0; i < k.length; i++) d |= k.charCodeAt(i) ^ h.charCodeAt(i);
  return d === 0;
}
/** The join guard is skipped only for the runner's own test games: a valid key AND an engagement id that starts with SMK10M- AND is_test=1. A real customer never matches. */
const runnerTestGame = (env: Env, req: Request, e: any): boolean => !!e && String(e.id ?? "").startsWith("SMK10M-") && Number(e.is_test) === 1 && runnerOk(env, req);
async function joinOverLimit(env: Env, req: Request, now: number, paidSeats = 0, collect?: D1Stmt[], runner = false): Promise<boolean> {
  if (runner) return false; // `collect`: the two counter writes are handed back to go into the join's one batch instead of being written one by one
  try {
    const ip = (await netHash(env, "jip", (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16), perDay = Math.max(Number((env as any).JOIN_PER_IP_DAY ?? JOIN_PER_IP_DAY), paidSeats * 3), perMin = Math.max(Number((env as any).JOIN_PER_IP_MINUTE ?? JOIN_PER_IP_MINUTE), paidSeats);
    const bump = async (k: string, max: number) => { const n = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? 0); if (n >= max) return true; const up = env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=?").bind(k, String(n + 1), String(n + 1)); if (collect) collect.push(up); else await up.run(); return false; };
    const iso = new Date(now).toISOString();
    return (await bump(`jbm/${iso.slice(0, 16)}/${ip}`, perMin)) || (await bump(`jlim/${iso.slice(0, 10)}/${ip}`, perDay));
  } catch { return false; }
}
/** D2 (route review of 12 Dec 2026, Housie 1.17.16): the open writes below had only the shared daily write budget, so one script could use the whole budget up and block joins.
 *  Each network now has its own daily allowance per route, kept in the same counter table as the join limit (the same network key). The base allowance is the figure here (the tests lower it through the exported WRITE_PER_IP_DAY object).
 *  A paid game raises the allowance for its whole office behind one address: the caller passes the floor (for example pack x 300 for claims: 3 tickets x 20 base houses x 5 rounds; house, house@1 and house@2 count as one house), and the higher of the two counts.
 *  A normal phone never reaches these figures: claims go in batches of up to 7 and only when a pattern is won; bogeys and votes are a few per phone a round; "over" and check-in are sent once per phone.
 *  A counter that cannot be written lets the write through (a broken counter never blocks a person). true = refuse this try. */
// 16 Dec 2026 (PM decision M2): the vote allowance is 1000 COUNTED ROWS a network a UTC day (it was 300 POSTs). The cap is soft: posts already in flight can overshoot it.
export const WRITE_PER_IP_DAY: Record<"claims" | "vote" | "over", number> = { claims: 2000, vote: 1000, over: 300 }; // 13 Dec 2026: bogey and checkin removed (no route is capped on them; their writes are bounded per ticket by the routes)
async function overvoteCount(env: Env, eid: string): Promise<number> { // how many over reports this game holds; a repeat adds none
  try { return Number((await env.DB.prepare("SELECT COUNT(*) AS c FROM overvote WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 0); } catch { return 0; }
}
/** The paid floor of a game (14 Dec 2026, second fix): only a bought entitlement (the entitlement row linked to the game) lifts the network allowances. A FREE_LAUNCH game keeps pack = cap for its paid views, but its pack gives no floor. */
async function floorOf(env: Env, e: any): Promise<number> {
  try { const r = await env.DB.prepare("SELECT pack FROM entitlement WHERE eid=? LIMIT 1").bind(e.id).first<{ pack: number }>(); return Number(r?.pack ?? 0); } catch { return 0; }
}
let keyWarned = false; // one clear error line per isolate, never a key value
async function writeKey(env: Env, req: Request, now: number, route: string): Promise<string | null> {
  // 14 Dec 2026 (owner approved): the network part is a KEYED hash, so a copy of the counters cannot be turned back into addresses by enumeration. The secret is the visit key (VISIT_KEY, else DATA_KEY: the same pattern as the visits); no secret value is written in code.
  // 15 Dec 2026: with neither key set there is no guessable fallback. 16 Dec 2026: the counted routes now refuse with 503 before reaching here (countersClosed in handleCore); this null return only matters for the tests-only ALLOW_UNKEYED_COUNTERS opt-out, where the counter is skipped.
  const secret = String((env as any).VISIT_KEY || (env as any).DATA_KEY || "").trim();
  if (!secret) { if (!keyWarned) { keyWarned = true; console.error("[housie] VISIT_KEY and DATA_KEY are both unset: the per-network write counters are skipped (no key values logged)"); } return null; }
  const ip = (await sha("wip|" + secret + "|" + (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16);
  return `wlim/${route}/${new Date(now).toISOString().slice(0, 10)}/${ip}`;
}
/** Read only: true when this network has used up its allowance for the route today (or the office floor). Counts nothing. A counter that cannot be read lets the request through. */
export async function writeOverFull(env: Env, req: Request, now: number, route: keyof typeof WRITE_PER_IP_DAY, floor = 0): Promise<boolean> {
  try {
    const k = await writeKey(env, req, now, route);
    if (k === null) return false; // no key: the counter is skipped, the request is let through
    const max = Math.max(WRITE_PER_IP_DAY[route], floor);
    const n = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? 0);
    return n >= max;
  } catch { return false; }
}
/** The claim refusal text: the daily-limit line, then what was and was not recorded (16 Dec 2026, PM decision M2). */
const claimLimitText = (stored: number): string => stored > 0 ? `${DAY_LIMIT_MSG} ${stored} claim${stored === 1 ? " was" : "s were"} recorded; the rest were NOT recorded.` : `${DAY_LIMIT_MSG} Your claim was NOT recorded.`;
/** Counts one request against this network's allowance. Call it only after the request has passed its own checks, so junk never uses an office's allowance. A counter that cannot be written never blocks a person. */
export async function writeCharge(env: Env, req: Request, now: number, route: keyof typeof WRITE_PER_IP_DAY, n = 1): Promise<void> {
  try {
    const k = await writeKey(env, req, now, route);
    if (k === null) return; // no key: nothing is counted
    // one statement adds n to the stored count, so two concurrent posts cannot read the same value and lose a charge
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=CAST(CAST(v AS INTEGER)+? AS TEXT)").bind(k, String(n), n).run();
  } catch { /* a counter that cannot be written never blocks a person */ }
}
/** Read and count in one step: true = refuse (over the allowance; nothing is counted); false = counted and let through. */
export async function writeOverLimit(env: Env, req: Request, now: number, route: keyof typeof WRITE_PER_IP_DAY, floor = 0): Promise<boolean> {
  if (await writeOverFull(env, req, now, route, floor)) return true;
  await writeCharge(env, req, now, route);
  return false;
}
/** Charges only when the answer is a success (the request passed its own checks). */
async function chargedWhenOk(p: Promise<Response>, env: Env, req: Request, now: number, route: keyof typeof WRITE_PER_IP_DAY): Promise<Response> {
  const r = await p;
  // charged only when the answer says this request changed something (counted above zero): a repeat or a no-op is free
  // 13 Dec 2026 (audit B): a refusal that still counted rows (the 503 from the shared budget) carries `counted`, so those rows are charged too
  const j = await r.clone().json().catch(() => null) as any;
  if (r.ok) { const n = Math.floor(Number(j?.counted) || 0); if (n > 0) await writeCharge(env, req, now, route, n); } // a success is charged per counted row (up to 3 per vote POST; AZ2 m2, 14 Dec 2026)
  else { const n = Math.floor(Number(j?.counted) || 0); if (n > 0) await writeCharge(env, req, now, route, n); } // a refusal that still counted rows (the 503 from the shared budget) is charged by those rows
  return r;
}
const BUSY = () => json({ error: "It is very busy right now. Please try again in a few minutes." }, 503);
/** A calm 429 for a network over its allowance, with Retry-After (13 Dec 2026): the allowances reset each day, so the client waits a while. */
/** 16 Dec 2026 (PM decision M2): the text every network-allowance 429 says, in plain words. */
export const DAY_LIMIT_MSG = "Daily limit reached from this network; try again after midnight UTC.";
/** Seconds from `now` until the next 00:00 UTC, the moment the allowance resets (at least 1). */
export const secsToUtcMidnight = (now: number): number => Math.max(1, Math.ceil(((Math.floor(now / 86_400_000) + 1) * 86_400_000 - now) / 1000));
/** The 429 for a network over its daily allowance. Retry-After is the real wait until the reset, not a guess. `msg` is the full text. */
const dayLimit429 = (now: number, msg: string = DAY_LIMIT_MSG, stored?: number) => new Response(JSON.stringify({ error: msg, code: "busy", ...(stored === undefined ? {} : { stored }) }), { status: 429, headers: { "content-type": "application/json", "retry-after": String(secsToUtcMidnight(now)), "cache-control": "no-store" } });
/** What one successful join writes to the database (participant, seat, person/consent/audit rows ...: counted ~9 on the 1.1.x logs). The daily write guard charges this, so "2,000,000 writes a day" means writes, not joins x 3. */
const JOIN_WRITES = 9;

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, x-organizer, x-partner, authorization, x-ct-vid, x-ct-vs, x-console-step", "access-control-allow-methods": "GET, POST, PUT, PATCH, OPTIONS", "access-control-max-age": "86400" };
/** Phones load the app from Pages and call this Worker from another origin, so every answer carries open CORS (no cookies are used anywhere). */
/** The message an organizer pastes into any AI chat: two short lines and the short link (/ai/<key>), which opens the complete manual. The key is only inside the link. The AI key cannot pay, publish, delete, pause or settle. */
export const aiMessage = (origin: string, key: string) => aiPaste(origin, key);
/** Records the Terms version an organizer is working under (one row per organizer and version; the tick itself is stored in consent_log, consent.ts). */
async function recordTerms(env: Env, org: string, now: number, via: string): Promise<void> {
  try { await env.DB.prepare("INSERT OR IGNORE INTO organizer_terms(org,version,at_ms,via) VALUES(?,?,?,?)").bind(org, TERMS_VERSION, now, via).run(); } catch { /* never block a request on this */ }
}
/** The organizer's e-mail address for the dedicated AI-link mails (the one used at sign-up), kept sealed; older accounts fall back to the address confirmed at their latest publish. null when unknown. */
async function orgEmail(env: Env, org: string, sealedOnly = false): Promise<string | null> {
  try {
    const sealed = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`orgmail/${org}`).first<{ v: string }>();
    const e = await openText(env as any, sealed?.v);
    if (e) return e;
    if (sealedOnly) return null; // 1.17.8: whoami names only the address verified at sign-up, never a game's contact e-mail
    const c = await env.DB.prepare("SELECT v FROM kv WHERE k LIKE 'contact/%' AND substr(k,9) IN (SELECT id FROM engagement WHERE org=? ORDER BY created_ms DESC) LIMIT 1").bind(org).first<{ v: string }>();
    return c ? (JSON.parse(c.v).email as string) : null;
  } catch { return null; }
}
/** Mints a key that works for 24 hours only and e-mails it in the dedicated mail: the only way an AI link ever travels by e-mail. The lasting key never leaves the console. Returns mailed:false (and the paste, so it is not lost) when no address is known or the mail failed. */
async function mailTempLink(env: Env, req: Request, org: string, kind: "ai" | "host", why: "start" | "replace" | "fresh", now: number, knownEmail?: string): Promise<{ mailed: boolean; expiresMs: number; aiMessage?: string }> {
  const key = (kind === "ai" ? "cta_" : "cth_") + randHex(24), expiresMs = now + LINK_MAIL_TTL_MS;
  await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,expires_ms,is_test) VALUES(?,?,?,0,?,?,COALESCE((SELECT MAX(k2.is_test) FROM organizer_key k2 WHERE k2.org=?),0))").bind(await sha("key|" + key), org, kind, now, expiresMs, org).run(); // a key of a test account is a test key too
  const origin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin;
  const to = knownEmail ?? (await orgEmail(env, org));
  let mailed = false;
  if (to) { const m = kind === "ai" ? aiLinkMail(origin, key, why, expiresMs) : coHostLinkMail(origin, key, to, expiresMs); mailed = await sendMail(env as PayEnv, env.DB, to, m.subject, m.text, now, { html: m.html, secret: true }); }
  return { mailed, expiresMs, ...(mailed ? {} : { aiMessage: aiMessage(origin, key) }) };
}
/** Replaces the organizer's AI work link: every AI key (lasting and 24-hour) stops at once, a new lasting key is made for the console, and a fresh 24-hour key goes out in the dedicated mail. */
async function replaceAiLink(env: Env, req: Request, org: string, now: number): Promise<{ aiKey: string; aiMessage: string; mailed: boolean }> {
  await env.DB.prepare("UPDATE organizer_key SET revoked=1 WHERE org=? AND kind='ai' AND COALESCE(created_by,'')<>'d'").bind(org).run(); // a Help Desk helper's own key (created_by 'd') is the helper's, not the organizer's link
  const key = "cta_" + randHex(24);
  await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,COALESCE((SELECT MAX(k2.is_test) FROM organizer_key k2 WHERE k2.org=?),0))").bind(await sha("key|" + key), org, "ai", now, org).run();
  await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`aikey/${org}`, await sealText(env as any, key)).run();
  const origin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin;
  const t = await mailTempLink(env, req, org, "ai", "replace", now);
  return { aiKey: key, aiMessage: aiMessage(origin, key), mailed: t.mailed };
}
interface SeenRecord { c: string[]; p: string[]; u: string[]; at?: Record<string, number> }
/** "Seen" records (country, network prefix, program) are deleted 365 days after they were last seen, also for keys still live. A value saved before dates were kept is dated to its key's creation. */
async function pruneSeen(db: Env["DB"], now: number): Promise<void> {
  const limit = now - 365 * 86_400_000;
  const born = new Map(((await db.prepare("SELECT substr(hash,1,10) AS id, MIN(created_ms) AS m FROM organizer_key GROUP BY substr(hash,1,10)").all<{ id: string; m: number }>()).results ?? []).map((x) => [x.id, x.m]));
  for (const row of (await db.prepare("SELECT k, v FROM kv WHERE k LIKE 'seen/%'").all<{ k: string; v: string }>()).results ?? []) {
    let s: SeenRecord; try { s = JSON.parse(row.v); } catch { continue; }
    if (!s || !Array.isArray(s.c)) continue;
    const out: SeenRecord = { c: [], p: [], u: [], at: {} }; let dropped = false;
    for (const d of ["c", "p", "u"] as const) for (const v of s[d] ?? []) {
      const seenAt = s.at?.[`${d}:${v}`], when = seenAt ?? born.get(row.k.slice(5)) ?? 0;
      if (when < limit) { dropped = true; continue; }
      out[d].push(v); if (seenAt !== undefined) out.at![`${d}:${v}`] = seenAt;
    }
    if (!dropped && Object.keys(s.at ?? {}).length === Object.keys(out.at!).length) continue; // nothing old, and no date left behind for a value that is in no list
    if (!out.c.length && !out.p.length && !out.u.length) await db.prepare("DELETE FROM kv WHERE k=?").bind(row.k).run();
    else await db.prepare("UPDATE kv SET v=? WHERE k=?").bind(JSON.stringify(out), row.k).run();
  }
  await db.prepare("DELETE FROM kv WHERE k LIKE 'alert/%' AND CAST(v AS INTEGER) > 1000000000000 AND CAST(v AS INTEGER) < ?").bind(limit).run();
}
/** Alert (once per key per 24 h): an AI or Host key was used from a country, network prefix or program this key has not been seen from. The very first use sets the baseline and never alerts. The alert carries no link and no key. */
async function noteUse(env: Env, org: string, kind: "ai" | "host", keyId: string, req: Request, now: number): Promise<void> {
  try {
    const country = (req.headers.get("cf-ipcountry") ?? "").toUpperCase().slice(0, 4);
    const ip = req.headers.get("cf-connecting-ip") ?? "";
    const prefix = ip.includes(":") ? ip.split(":").slice(0, 3).join(":") : ip.split(".").slice(0, 3).join(".");
    const ua = (req.headers.get("user-agent") ?? "").trim(); const fam = (ua.split(/[\/\s(;]/)[0] ?? "").toLowerCase().slice(0, 40);
    const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`seen/${keyId}`).first<{ v: string }>();
    const seen: SeenRecord = row ? JSON.parse(row.v) : { c: [], p: [], u: [] };
    const at = (seen.at ??= {}); // when each value was last seen, so the sweep can delete what is older than 365 days
    const stale = ([["c", country], ["p", prefix], ["u", fam]] as const).some(([d, v]) => !!v && !(now - (at[`${d}:${v}`] ?? 0) < 86_400_000)); // refreshed at most once a day
    const fresh = { c: !!country && !seen.c.includes(country), p: !!prefix && !seen.p.includes(prefix), u: !!fam && !seen.u.includes(fam) };
    const isNew = fresh.c || fresh.p || fresh.u;
    if (row && !isNew && !stale) return;
    const add = (d: "c" | "p" | "u", v: string) => { const arr = seen[d]; if (v && !arr.includes(v)) arr.push(v); if (arr.length > 40) delete at[`${d}:${arr.shift()}`]; }; // a value pushed out takes its date with it
    add("c", country); add("p", prefix); add("u", fam);
    for (const [d, v] of [["c", country], ["p", prefix], ["u", fam]] as const) if (v) at[`${d}:${v}`] = now;
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`seen/${keyId}`, JSON.stringify(seen)).run();
    if (!row || !isNew) return; // first use of this key is the baseline; a date refresh alone never alerts
    const last = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`alert/${keyId}`).first<{ v: string }>();
    if (last && now - Number(last.v) < 86_400_000) return;
    if (await isDeskKeyId(env.DB, keyId)) return; // a Help Desk helper uses their own devices: no alert about it
    const to = await orgEmail(env, org);
    if (!to) return;
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`alert/${keyId}`, String(now)).run();
    const m = newUseAlertMail({ when: istTime(now), country, program: ua.slice(0, 60), kind: kind === "ai" ? "AI" : "Host", origin: (env as PayEnv).PUBLIC_ORIGIN });
    await sendMail(env as PayEnv, env.DB, to, m.subject, m.text, now, { html: m.html });
  } catch { /* an alert must never break the work */ }
}
/** Published but unpaid games starting within 36 hours: one reminder to the organizer (`nudge` sends it once per game). Run by the scheduled job every minute, and by the daily housekeeping. */
export async function remindUnpaid(env: Env, now: number): Promise<void> {
  try {
    const due = await env.DB.prepare("SELECT e.id, e.start_round, (SELECT v FROM kv WHERE k='pub/'||e.id) AS pub FROM engagement e WHERE e.pack=0 AND EXISTS (SELECT 1 FROM kv WHERE k='pub/'||e.id)").all<{ id: string; start_round: number; pub: string }>();
    for (const x of due.results ?? []) {
      const at = roundMs(x.start_round);
      if (at > now && at - now < 36 * 3_600_000 && now - (Number(x.pub) || 0) >= 2 * 3_600_000) await nudge(env, x.id, "remind", now, `Payment pending for your game ${x.id}: it starts ${istTime(at)}`, `Your game ${x.id} starts ${istTime(at)}. It is not paid yet, and a game that is not paid for does not begin.\n\nYou can pay at any time until the guest data is auto-deleted (20 hours after the game was meant to end). If you pay late, the first number comes 2 minutes after the payment is confirmed.\n\nThe Organizer pays in the console: ${consolePayUrl(env)}`); // payments are made in the console only (WO-24)
    }
  } catch { /* tried again at the next tick */ }
}
/** WP-04 TA13/S14: games that are still DRAFTS (not published, not paid, not cancelled, not a rehearsal) and start in the future: the organizer is e-mailed once at about 24 hours and once at about 2 hours before the start.
 *  A draft made less than 30 minutes ago is left alone (the organizer is still working on it). A draft made late (under 2 hours to go) gets the 2-hour mail only. Each mail is sent once (a kv flag per game).
 *  Run by runTick (the scheduled job, and the lazy tick). Published unpaid games have their own reminder: remindUnpaid. */
export async function remindDrafts(env: Env, now: number): Promise<void> {
  try {
    const rows = await env.DB.prepare("SELECT e.id, e.org, e.start_round, e.created_ms FROM engagement e WHERE e.pack=0 AND e.cancelled_ms IS NULL AND e.rehearsal_of IS NULL AND e.org IS NOT NULL AND NOT EXISTS (SELECT 1 FROM kv WHERE k='pub/'||e.id)").all<{ id: string; org: string; start_round: number; created_ms: number }>();
    for (const x of rows.results ?? []) {
      const at = roundMs(x.start_round), left = at - now;
      if (left <= 0 || left > 24 * 3_600_000 || now - (Number(x.created_ms) || 0) < 30 * 60_000) continue;
      const hours: 24 | 2 = left <= 2 * 3_600_000 ? 2 : 24;
      const to = await orgEmail(env, x.org);
      if (!to) continue;
      const claimed = await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`draftrem${hours}/${x.id}`, String(now)).run(); // claim first, so two ticks never send it twice
      if ((claimed.meta?.changes ?? 0) < 1) continue;
      if (hours === 2) await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`draftrem24/${x.id}`, String(now)).run(); // the 24-hour mail would be late now
      const m = draftReminderMail((env as PayEnv).PUBLIC_ORIGIN ?? "", { eid: x.id, hours, startMs: at });
      await sendMail(env as PayEnv, env.DB, to, m.subject, m.text, now, { lane: "bulk" }); // a reminder to finish a draft is not an invoice: bulk lane (mail-lanes.ts)
    }
  } catch { /* tried again at the next tick */ }
}
/** Runs the daily clean-up (365-day purge, one more try for unsent mail) the first time an organizer-side request arrives each UTC day. Never slows or fails the request. */
export async function housekeeping(env: Env, now: number): Promise<void> {
  try {
    const d = day(now);
    const last = await env.DB.prepare("SELECT v FROM kv WHERE k='housekeeping_day'").first<{ v: string }>();
    if (last?.v === d) return;
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES('housekeeping_day',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(d).run(); // claim the day first so two requests do not both run it
    await purgeOld(env, now);
    await retryOutbox(env as PayEnv, now);
    await remindUnpaid(env, now);
    await helpdeskSweep(env.DB, now);
  } catch { /* try again on the next request */ }
}
/** Everything the scheduled job does on each call (POST /api/lifecycle/tick), in one place so the lazy tick below runs exactly the same housekeeping. Records when it last ran (`tick_last_ms`). */
export async function runTick(env: Env, now: number) {
  await adminTick(env.DB, now); // old error counters and old mail events go (admin.ts)
  await remindUnpaid(env, now);
  await remindDrafts(env, now);
  const ledgerC = payViaConsoleOn(env as PayEnv) ? null : await ledgerCTick(env as PayEnv, now); // off when payments go through the console (the old own-payment ledger job); // ledger C -> B: a few commission rows and, every 30 minutes, the monthly figures (ledgerc.ts)
  const life = await lifecycleTick(env as any, now);
  const purged = await purgeOld(env, now);
  const mailRetried = await retryRecentOutbox(env as PayEnv, now).catch(() => 0); // a mail that failed (an invoice, a paid note) is tried again within minutes, not at the next daily job (RCA 2026-11-20)
  await drainBulkMail(env as PayEnv, now).catch(() => 0); // waiting bulk mail goes AFTER the transactional retry and only when none is waiting (mail-lanes.ts, 1.11.0)
  const invoices = await issueDueInvoices(env as PayEnv, now); // Razorpay-first payments whose payer closed the page: the tax invoice is issued 15 minutes after the capture (payfirst.ts)
  await purgePaytestCounters(env.DB, now);
  try { await env.DB.prepare("INSERT INTO kv(k,v) VALUES('tick_last_ms',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(String(now)).run(); } catch { /* the stamp only spares a repeat */ }
  return { ...life, purged, ledgerC, invoices, mailRetried };
}
/** The lazy tick (go-to-market fix, docs/RETENTION.md): GitHub's scheduler runs the real tick only about every 2 hours, but the promise to players is deletion within 24 hours. So any /api request also runs the same housekeeping when the last tick is older than LAZY_TICK_MS. It never delays the answer (waitUntil), never throws, and only one run starts at a time (an in-memory flag per instance, and one row claimed in D1 across instances). */
export const LAZY_TICK_MS = 5 * 60_000;
let lazyBusy = false, lazyCheckedAt = 0;
export function lazyTickReset() { lazyBusy = false; lazyCheckedAt = 0; }
async function lazyTick(env: Env, now: number): Promise<void> {
  if (lazyBusy) return;
  lazyBusy = true;
  try {
    lazyCheckedAt = now;
    const claimed = await env.DB.prepare("INSERT INTO kv(k,v) VALUES('tick_last_ms',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v WHERE CAST(kv.v AS INTEGER) <= ?").bind(String(now), now - LAZY_TICK_MS).run();
    if ((claimed.meta?.changes ?? 0) < 1) return; // a tick ran within the last 5 minutes (or another instance just claimed the slot)
    await runTick(env, now);
  } catch { /* the next request tries again */ } finally { lazyBusy = false; }
}
/** Safety net while the scheduled job is not running: an organizer-side request, or a phone saying the game is over, also nudges the lifecycle (at most once a minute per Worker instance). The scheduled job is the real clock. */
let lastNudge = 0;
/** The names of the secrets this Worker needs in production (STRICT_KEYS=1) and does not have. Empty when strict mode is off (local runs and tests). */
export const missingKeys = (env: Env): string[] => (env.STRICT_KEYS === "1" ? ["DATA_KEY", "PHONE_SALT", "ORGANIZER_SECRET", "CRON_KEY", "INBOUND_SECRET"].filter((k) => !String((env as any)[k] ?? "").trim()) : []).concat(env.STRICT_KEYS === "1" && !String((env as any).VISIT_KEY ?? "").trim() && !String((env as any).DATA_KEY ?? "").trim() ? ["VISIT_KEY or DATA_KEY"] : []); // 15 Dec 2026: under STRICT_KEYS one of the two network-key secrets must be set (VISIT_KEY is optional when DATA_KEY is set)
const keysMissing = (env: Env) => missingKeys(env).length > 0;
/** 16 Dec 2026 (owner's PM decision, fail closed): the per-network counters need a key. With neither VISIT_KEY nor DATA_KEY set, the counted routes are refused (503) rather than let through uncounted. The only way round it is ALLOW_UNKEYED_COUNTERS=1, which tests use. */
export const productionMarked = (env: Env): boolean => env.STRICT_KEYS === "1" || String((env as any).ENVIRONMENT ?? "").trim() === "production"; // 17 Dec 2026 (audit P05-A2 m4): the production markers: STRICT_KEYS=1 (the live switch) or ENVIRONMENT=production
export const countersClosed = (env: Env): boolean =>
  !String(env.VISIT_KEY ?? "").trim() && !String(env.DATA_KEY ?? "").trim() && !(env.ALLOW_UNKEYED_COUNTERS === "1" && !productionMarked(env));
// 16 Dec 2026 (PM decision M2): ALLOW_UNKEYED_COUNTERS is ignored when STRICT_KEYS=1, the production switch (docs/compliance/KEY_RUNBOOK.md). A live Worker with a leftover tests-only flag stays closed.
let closedLogged = false;
/** 17 Dec 2026 (audit P05-B2): the fail-closed answer (no counter key set) writes one log line per isolate, findable as "counters_closed" in the Worker/Pages logs (owner check after every deploy: docs/compliance/KEY_RUNBOOK.md). It never names a key value. */
const countersClosedAnswer = (): Response => {
  if (!closedLogged) { closedLogged = true; console.error("[housie] counters_closed: the counted routes answer 503 because neither VISIT_KEY nor DATA_KEY is set. Set DATA_KEY on the Pages project (no value is logged)."); }
  return new Response(JSON.stringify({ error: "The service is not configured. Please try again later." }), { status: 503, headers: { "content-type": "application/json", "cache-control": "no-store" } });
};
/** The POST routes that are counted per network: claims, vote and over of one game. */
const COUNTED_ROUTE = /^\/api\/z\/[^/]+\/(claims|vote|over)$/;
/** The front door: the owner's site switch (admin.ts) first, then the real handler; every 5xx answer is counted for the error signal (A7). */

/** What a proven e-mail gets: an Organizer key when there is an Organizer account, a Host key when the address is a confirmed Host, and BOTH when the person is both
 *  (one is the key in use, the other comes as `alt` so the console can switch role without another code). `roles` says which ones exist. */
async function signInResult(env: Env, req: Request, acct: { org: string } | null, hostAcct: { host_id: string; org: string } | null, now: number, email: string | null) {
  const roles: string[] = [];
  let token = "", alt: { kind: "organizer" | "host"; token: string } | undefined, kind: "organizer" | "host" = "organizer", ready: boolean | undefined;
  const hostKey = async () => { const hs = await hostStateRow(env.DB, hostAcct!.host_id); ready = !!hs?.verified_ms && !!hs?.mobile_ok; return mintDeviceKey(env, hostAcct!.host_id, newHostKey(), now); };
  if (acct) {
    await linkVisitor(env as VisitEnv, req, acct.org, "signin", now, email ?? undefined);
    if (email) { try { await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`orgmail/${acct.org}`, await sealText(env as any, email)).run(); } catch { /* the address is shown at the top right only when known */ } } // keep the address sealed: shown to the organizer at the top right
    const t = "ctk_" + randHex(24); // a fresh organizer key; the old ones keep working until the organizer retires them
    await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,COALESCE((SELECT MAX(k2.is_test) FROM organizer_key k2 WHERE k2.org=?),0))").bind(await sha("key|" + t), acct.org, "master", now, acct.org).run();
    token = t; roles.push("organizer");
    if (hostAcct) { alt = { kind: "host", token: await hostKey() }; roles.push("host"); }
  } else if (hostAcct) { token = await hostKey(); kind = "host"; roles.push("host"); }
  return { ok: true, token, kind, roles, ...(alt ? { alt } : {}), ...(kind === "host" ? { ready } : {}) };
}

/** The last claim-signal number this server instance read for each game, and when. When the database cannot answer (it is turning requests away, or has a hiccup), a phone gets this number if it is recent,
 *  otherwise a clean 503 "busy" it already knows how to wait out. It never gets a 500: 1.17.2 (F7), after about 730 HTTP 500 on /cv in a 250-player game. The number only ever tells a phone to look at the seat list sooner;
 *  a late number costs one slow-poll cycle and never changes who wins. */
const cvLast = new Map<string, { v: string; ms: number }>();
export const CV_STALE_MS = 30_000, CV_REMEMBER = 500;
/** The claim signal (see bumpCv): answered BEFORE anything else (no maintenance check, no engagement lookup), from the edge cache for a second, so a crowd of phones costs the database about one read a second.
 *  Nothing in here may throw: this route runs ahead of handle()'s own error handling, so an exception here is a bare HTTP 500 to every phone. */
async function cvFast(env: Env, eid: string, now = Date.now()): Promise<Response> {
  const cache = typeof caches !== "undefined" ? (caches as any).default : null;
  try {
    const ck = new Request(`https://cv.invalid/${eid}`);
    const hit = cache ? await cache.match(ck).catch(() => null) : null; if (hit) return hit;
    const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`cv/${eid}`).first<{ v: string }>();
    const v = String(Number(row?.v ?? 0) || 0);
    if (cvLast.size >= CV_REMEMBER && !cvLast.has(eid)) cvLast.delete(cvLast.keys().next().value as string); // bounded: the oldest game is forgotten first
    cvLast.set(eid, { v, ms: now });
    const res = new Response(v, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=1" } });
    if (cache) await cache.put(ck, res.clone()).catch(() => {});
    return res;
  } catch {
    const last = cvLast.get(eid);
    if (last && now - last.ms <= CV_STALE_MS) return new Response(last.v, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-cv-stale": "1" } }); // a recent answer, not cached anywhere
    return busyReply(true);
  }
}
import { overloadedBeforeRun, transientDb } from "./transient";
import { payViaConsoleOn } from "./pay-flag";
import { lowerAmPm } from "./ampm"; // lowercase am/pm: the runtime's locale data may print AM/PM in capitals
import { netHash } from "./net-hash";
export { transientDb };
/** A repeat of a request that already failed points to the original request (set by handle() only, so a caller cannot forge it); `counted` holds the originals whose sign-in try really WAS counted (set right after the count succeeded): a repeat then does not count the same 6-digit try twice, and a repeat of a try that was never counted (the hiccup came first) still counts it. */
const repeatOf = new WeakMap<Request, Request>();
const counted = new WeakSet<Request>();
/** Retry settings of a join; the tests set baseMs to 0 so they do not wait. */
export const joinRetry = { tries: 3, baseMs: 250, sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) };
/** What the server may do when the database has a passing hiccup. read: ask again. write: ask again (the route is idempotent: the same request twice changes nothing more than once). once: never ask again, answer "busy" (503) so nothing can be written twice. */
export const SAFE_WRITE = /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/(?:join|checkin|claims|mark|unbind|erase|discard|reuse|roster|settings|over|prizegiven|confirm|person|forget|who|presence|throw|rxmode|drawset|control|publish|leave|myname|luck\/(?:press|vote|end|tick)|ttt\/(?:result|settle|finish|pause|resume|open|stagelog))$/;
/** Exact POST addresses that are also safe to ask twice on a passing database hiccup (8 Nov 2026, after the cloud test of 12 games starting in the same second: D1 "overloaded, 10 second window" answered 9 sign-ins, publishes and joins with 503 "busy"):
 *  /api/auth/verify  - signing in mints a key (older keys are trimmed to 6) and counts the try before it compares the code, so a repeat can only count one try more, never let anybody in twice or the wrong person in;
 *  /api/z            - creating a game: "creating twice never overwrites" (INSERT OR IGNORE and an existing-id answer), so a repeat answers the same game;
 *  /api/z/:id/leave (in SAFE_WRITE, added 8 Nov 2026 after the ramp run: the first overload of that run was a /leave) - one all-or-nothing batch takes the seat out; a repeat after it ran answers "not the phone that holds this seat" (never a second removal);
 *  /api/z/:id/publish (in SAFE_WRITE) - the publish is ONE all-or-nothing batch that also records the e-mail owed; a repeat of an already published game answers "already" and sends an owed e-mail once. */
export const RETRY_POST_EXACT: ReadonlySet<string> = new Set(["/api/auth/verify", "/api/z"]);
/** The three SET-UP steps of a game (sign-in, create, publish). D1 overloads for a whole 10-second window, so asking again after a quarter of a second does not outlast it: these steps wait longer between repeats
 *  (about 13 seconds in all, random +/-40 %, so twelve organizers that failed together do not come back together). A join keeps its short 3 tries. The tests set scale to 0 so they do not wait. 13 Nov 2026 (TARGET-99 Tambola plan). */
export const setupRetry = { delaysMs: [400, 1200, 2500, 4000, 5000], scale: 1, sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) };
export const isSetupStep = (method: string, pathname: string): boolean => method === "POST" && (pathname === "/api/auth/verify" || pathname === "/api/z" || /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/publish$/.test(pathname));
export const retryKind = (method: string, pathname: string): "read" | "write" | "once" => method === "GET" || method === "HEAD" ? "read" : method !== "OPTIONS" && (SAFE_WRITE.test(pathname) || (method === "POST" && RETRY_POST_EXACT.has(pathname))) ? "write" : "once";
const busyReply = (read = false): Response => new Response(JSON.stringify({ error: read ? "The doors are very busy just now. Please wait a few seconds; nothing is lost, and the page will try again by itself." : "The doors are very busy just now, with many guests arriving at the very same moment. Please wait a few seconds; the ticket is still waiting, and the page will try again by itself.", code: "busy", retryAfter: 3 }), { status: 503, headers: { "content-type": "application/json", "cache-control": "no-store", "retry-after": "3" } });
export async function handle(req: Request, env: Env, now = Date.now(), waitUntil?: (p: Promise<unknown>) => void): Promise<Response> {
  if (req.method === "GET") { const cm = /^\/api\/z\/([A-Za-z0-9_-]{4,40})\/cv$/.exec(new URL(req.url).pathname); if (cm) return cvFast(env, cm[1]!, now); }
  const off = await maintenanceGate(req, env, now).catch(() => null);
  if (off) return off;
  // The seat and claim list carries the claim signal's number in its address (&v=N): every phone that has seen the same number asks for the SAME address, so the edge cache answers all of them
  // and the database is read once per address per few seconds, however many phones ask. A new claim changes the number, so a new address, so fresh data. Public data only (no key sent).
  const seatsKey = req.method === "GET" && !req.headers.get("x-organizer") && typeof caches !== "undefined" && (/^\/api\/z\/[A-Za-z0-9_-]{4,40}\/seats$/.test(new URL(req.url).pathname) && new URL(req.url).searchParams.has("v") || /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/control$/.test(new URL(req.url).pathname) && !new URL(req.url).search) ? new Request(req.url) : null; // (the control file, read by every phone, is also public: a second of edge cache; a Host or the Organizer sends a key and always gets the fresh one)
  if (seatsKey) { const hit = await (caches as any).default.match(seatsKey).catch(() => null); if (hit) return hit; }
  let res: Response;
  // A join that meets a passing database overload ("D1 DB is overloaded ... 10 second window", a lost connection, a timeout) is tried again a few times with a short, random pause,
  // because everything a join writes goes in ONE batch and the same person joining twice is the same participant, so trying again can never seat anyone twice.
  // If the database is still busy after that, the guest gets a gentle "please wait a moment" with a retry-after, never a bare server error.
  const kind = retryKind(req.method, new URL(req.url).pathname);
  const master = kind === "write" ? req.clone() : null;
  try {
    let attempt = 0; const t0 = Date.now();
    for (;;) {
      try { const r2 = attempt === 0 || !master ? req : master.clone(); if (attempt > 0) repeatOf.set(r2, req); res = await handleCore(r2, env, attempt === 0 ? now : now + (Date.now() - t0), waitUntil); break; } // a repeat after a long pause carries the time that really passed
      catch (e) {
        if (!transientDb(e)) throw e;
        const setup = isSetupStep(req.method, new URL(req.url).pathname), maxTries = setup ? setupRetry.delaysMs.length : joinRetry.tries;
        // set-up steps are repeated only for an error that PROVES nothing was written (D1 turned the request away); a timeout or lost connection may mean it was written
        if (kind === "once" || (setup && !overloadedBeforeRun(e)) || attempt >= maxTries) { await countError(env.DB, now).catch(() => {}); const p0 = recordServerError(env.DB, req, e, 503, now); if (waitUntil) waitUntil(p0); else await p0.catch(() => {}); return busyReply(!/\/join$/.test(new URL(req.url).pathname)); }
        attempt++; if (setup) await setupRetry.sleep(Math.round(setupRetry.delaysMs[attempt - 1]! * setupRetry.scale * (0.6 + Math.random() * 0.8))); else await joinRetry.sleep(Math.round(joinRetry.baseMs * attempt * (0.6 + Math.random() * 0.8)));
      }
    }
  } catch (e) { await countError(env.DB, now); const p = recordServerError(env.DB, req, e, 500, now); if (waitUntil) waitUntil(p); else await p; return json({ error: "Something went wrong. Please try again.", code: "server-error" }, 500); }
  if (seatsKey && res.status === 200) { const h = new Headers(res.headers); h.set("cache-control", "public, max-age=0, s-maxage=" + (/\/control$/.test(new URL(req.url).pathname) ? "1" : "3")); const out = new Response(await res.text(), { status: 200, headers: h }); await (caches as any).default.put(seatsKey, out.clone()).catch(() => {}); return out; }
  if (res.status >= 500) { await countError(env.DB, now); const p = recordServerError(env.DB, req, undefined, res.status, now); if (waitUntil) waitUntil(p); else await p; }
  return res;
}
async function handleCore(req: Request, env: Env, now = Date.now(), waitUntil?: (p: Promise<unknown>) => void): Promise<Response> {
  if (keysMissing(env)) return new Response(JSON.stringify({ error: "The service is not configured. Please try again later." }), { status: 503, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  const pn = new URL(req.url).pathname;
  // Fail closed (16 Dec 2026): a counted write with no counter key is refused with the same customer-safe 503, and no key name is said.
  if (req.method === "POST" && countersClosed(env) && COUNTED_ROUTE.test(pn)) return countersClosedAnswer();
  if (pn === "/ai" || pn.startsWith("/ai/")) return aiLink(req, env, now, waitUntil);
  if (req.method === "GET" && pn.startsWith("/j/")) return joinLinkPage(env, decodeURIComponent(pn.slice(3)).replace(/\/$/, ""), (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, (e) => cfgOf(e).name || e.id); // the short personal link (people.ts)
  return handle0(req, env, now, waitUntil);
}

const LINK_HEADERS = { "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const linkText = (s: string, status = 200) => new Response(s, { status, headers: { "content-type": "text/plain; charset=utf-8", ...LINK_HEADERS } });
/** Same answer for a mistyped, unknown, revoked or wrong-kind key: nothing to learn from it. */
const linkGone = () => linkText("Not found.", 404);
/**
 * The short AI work link: /ai/<key> is the complete manual for that key's role, and /ai/<key>/<api path> is the normal /api/<api path> route with the key
 * taken from the address instead of a header (so a chat AI that can only open web addresses can work). Only Organizer-AI (cta_) and Host (cth_) keys work here:
 * an organizer's own sign-in key and the platform key are never accepted in an address. For browse-only AIs, GET plus _method=POST|PATCH and _body=<URL-encoded JSON> performs that action.
 * The rewritten request carries the key in x-organizer, so the audit trail records it like any other AI call, with the /api path and no key in the path.
 */
async function aiLink(req: Request, env: Env, now: number, waitUntil?: (p: Promise<unknown>) => void): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, ...LINK_HEADERS } });
  const m = url.pathname.match(/^\/ai\/([^/]+)(?:\/(.*))?$/s);
  if (!m || !LINK_KEY.test(m[1]!)) return linkGone();
  const key = m[1]!;
  const a = await authOfKey(env, key, now, true); // the link is rewritten into a header call that passes the scope gate
  if (a.plat || !a.org || (a.kind !== "ai" && a.kind !== "host")) return linkGone();
  const origin = (env as PayEnv).PUBLIC_ORIGIN ?? url.origin;
  const role: LinkRole = a.kind;
  const rest = (m[2] ?? "").replace(/^api\//, "");
  if (rest === "") {
    if (req.method !== "GET" && req.method !== "HEAD") return linkText("This address is read with GET.", 405);
    const keyId = (await sha("key|" + key)).slice(0, 10);
    const work = auditAi(env.DB, a.org, new Request(origin + "/ai/manual", { method: "GET", headers: req.headers }), keyId, 200, now, v2AiLabel(a as any, req));
    if (waitUntil) waitUntil(work); else await work;
    await noteUse(env, a.org, role === "ai" ? "ai" : "host", keyId, req, now);
    const h = new Headers({ ...CORS, ...LINK_HEADERS });
    const helperNote = role === "ai" && (await isHelperKey(env.DB, key)) ? HELPER_MANUAL_NOTE : ""; // a Help Desk helper's key: the manual also says "you prepare, the Organizer publishes" (helpdesk.ts)
    if (url.searchParams.get("format") === "json") { h.set("content-type", "application/json; charset=utf-8"); return new Response(req.method === "HEAD" ? null : JSON.stringify({ ...manualJson(origin, key, role, now), ...(helperNote ? { helpDesk: helperNote } : {}) }), { headers: h }); }
    h.set("content-type", "text/plain; charset=utf-8");
    return new Response(req.method === "HEAD" ? null : manualText(origin, key, role, now) + (helperNote ? "\n\n" + helperNote + "\n" : ""), { headers: h });
  }
  if (rest === "help") { // read-only how-to answers for the Organizer and Hosts (ai-help.ts): it reads a public list and changes nothing in any game
    const keyId = (await sha("key|" + key)).slice(0, 10);
    const work = auditAi(env.DB, a.org, new Request(origin + "/ai/help", { method: "GET", headers: req.headers }), keyId, 200, now, v2AiLabel(a as any, req));
    if (waitUntil) waitUntil(work); else await work;
    await noteUse(env, a.org, role === "ai" ? "ai" : "host", keyId, req, now);
    const help = await helpFor(url.searchParams.get("q") ?? ""), asJson = url.searchParams.get("format") === "json";
    const hh = new Headers({ ...CORS, ...LINK_HEADERS }); hh.set("content-type", asJson ? "application/json; charset=utf-8" : "text/plain; charset=utf-8");
    return new Response(req.method === "HEAD" ? null : asJson ? JSON.stringify(help) : helpText(help), { headers: hh });
  }
  if (rest === "start" || rest === "map" || rest === "facts" || rest === "go" || rest.startsWith("go/")) { // the front door, the list of functions, the facts, and the guided step links
    if (req.method !== "GET" && req.method !== "HEAD") return linkText("These addresses are read with GET.", 405);
    const kind = rest === "start" || rest === "map" || rest === "facts" ? rest : "go";
    const keyId = (await sha("key|" + key)).slice(0, 10);
    const work = auditAi(env.DB, a.org, new Request(origin + "/ai/" + kind, { method: "GET", headers: req.headers }), keyId, 200, now, v2AiLabel(a as any, req));
    if (waitUntil) waitUntil(work); else await work;
    await noteUse(env, a.org, role === "ai" ? "ai" : "host", keyId, req, now);
    const hh = new Headers({ ...CORS, ...LINK_HEADERS }); const asJson = url.searchParams.get("format") === "json";
    hh.set("content-type", asJson ? "application/json; charset=utf-8" : "text/plain; charset=utf-8");
    const base = `${origin}/ai/${key}`, put = (t: string, j?: unknown) => new Response(req.method === "HEAD" ? null : asJson ? JSON.stringify(j ?? { text: t }) : t, { headers: hh });
    if (rest === "start") return put(frontDoorText(origin, key, role));
    if (role !== "ai") return linkText("This is for the organizer's AI link. A Host's AI link reads the game and messages guests (see the instructions at the main address).", 403);
    if (rest === "map") return put(mapText(base, origin), mapJson(base, origin));
    if (rest === "facts") return put(factsText(`${origin}/trust.html`), { facts: (await import("./ai-facts")).FACTS });
    const apiAs = async (method: string, path: string, body?: unknown) => {
      const gh = new Headers({ "content-type": "application/json", "x-organizer": key, "x-ct-link": "1" });
      for (const k of ["cf-connecting-ip", "user-agent", "cf-ipcountry", "cf-ray", "x-request-id", "x-ai-model", "x-ai-version", "x-ai-session", "x-ai-machine"]) { const v = req.headers.get(k); if (v) gh.set(k, v); }
      const rr = await handle0(new Request(`${url.origin}/api/${path}`, { method, headers: gh, body: body === undefined ? undefined : JSON.stringify(body) }), env, now, waitUntil);
      let jj: any = null; try { jj = await rr.json(); } catch { /* an empty answer */ }
      if (rr.status >= 400 && jj && typeof jj.error === "string" && !jj.next) jj.next = nextHint(rr.status, jj.error, base, origin, path);
      return { status: rr.status, json: jj };
    };
    const screen = await goScreen({ base, origin, now, payAt: consolePayUrl(env), api: apiAs }, rest === "go" ? "" : rest.slice(3), url.searchParams);
    return put(screenText(screen), screenJson(screen));
  }
  // the API call: same route, key in x-organizer
  let method = req.method === "HEAD" ? "GET" : req.method, payload: string | null = null;
  const q = new URLSearchParams(url.search);
  const asked = q.get("_method"), asBody = q.get("_body");
  q.delete("_method"); q.delete("_body");
  if (req.method === "GET" && asked !== null) {
    const mm = asked.toUpperCase();
    if (mm !== "POST" && mm !== "PATCH") return linkText("_method must be POST or PATCH.", 400);
    if (asBody !== null && asBody.length > GET_BODY_MAX) return linkText(`_body is too long (at most ${GET_BODY_MAX} characters). Send less per call: about 20 people for a roster.`, 413);
    if (asBody !== null) { try { JSON.parse(asBody); } catch { return linkText("_body is not valid JSON after decoding. Write the JSON compactly and URL-encode it (encodeURIComponent), for example _body=%7B%22cap%22%3A120%7D .", 400); } }
    method = mm; payload = asBody ?? "{}";
  } else if (req.method !== "GET" && req.method !== "HEAD") payload = await req.text();
  const h = new Headers({ "content-type": "application/json", "x-organizer": key, "x-ct-link": "1" });
  for (const k of ["cf-connecting-ip", "user-agent", "cf-ipcountry", "cf-ray", "x-request-id", "x-ct-tz", "x-ct-client-ms", "x-ai-model", "x-ai-version", "x-ai-session", "x-ai-machine"]) { const v = req.headers.get(k); if (v) h.set(k, v); }
  { const asn = (req as any).cf?.asn; if (asn) h.set("x-ct-asn", String(asn)); } // the real network number the Worker saw, passed on to the audit log
  const qs = q.toString();
  const inner = new Request(`${url.origin}/api/${rest}${qs ? "?" + qs : ""}`, { method, headers: h, body: payload });
  const r = await handle0(inner, env, now, waitUntil);
  const out = new Headers(r.headers);
  for (const [k, v] of Object.entries(LINK_HEADERS)) out.set(k, v);
  if (role === "ai" && r.status >= 400 && (r.headers.get("content-type") || "").includes("json")) { // a refusal also says what to do next, so the AI does not retry blindly
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not JSON */ }
    if (j && typeof j.error === "string" && !j.next) { j.next = nextHint(r.status, j.error, `${origin}/ai/${key}`, origin, rest); out.delete("content-length"); return new Response(req.method === "HEAD" ? null : JSON.stringify(j), { status: r.status, headers: out }); }
    return new Response(req.method === "HEAD" ? null : t, { status: r.status, headers: out });
  }
  return new Response(req.method === "HEAD" ? null : r.body, { status: r.status, headers: out });
}
/** A fresh Host key (the personal link, or the key for one device of a Host). */
const newHostKey = (): string => "cth_" + randHex(24);
/** The WhatsApp button for a Host who has only a mobile number: opens WhatsApp to that number with the one-time link ready to send (the Organizer presses send). */
const waLinkFor = (digits: string, name: string, link: string): string => `https://wa.me/${phoneDigits(digits)}?text=${encodeURIComponent(`${name ? "Hello " + name + ", you" : "You"} are a Host of a Corporate Housie (Tambola) game. Open your link to finish your setup (it works once, for 7 days): ${link}`)}`;
/** A brand-new organizer account for an e-mail (used by the first-time start and by Google sign-up): the console key, the lasting AI key (shown only in the console), and the 24-hour AI-link mail. */
/* AI_LINK_MAIL_AT_SIGNUP="0" (a Pages variable, set on the live site): the AI work link is not offered in the organizer console, so the welcome e-mail that carried it is not sent either. A new organizer then gets only the sign-in e-mail (the 6-digit code as option 1, the sign-in link as option 2). Any other value sends it as before. */
async function createOrganizer(env: Env, req: Request, email: string, now: number, via: "start" | "signin-google" | "host-to-organizer", ticked = false): Promise<{ ok: true; token: string; aiKey: string; aiMessage: string } | { error: string; status: number }> {
  const eh = await sha("email|" + email);
    const ipk = `start/${day(now)}/${(await netHash(env, "ip", (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16)}`;
    const used = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(ipk).first<{ v: string }>())?.v ?? 0);
    if (used >= STARTS_PER_DAY) return { error: "Too many new games from this network today. Please try again tomorrow.", status: 429 };
    if (!(await spend(env, now, 6))) return { error: "busy", status: 503 };
    const org = randHex(8), token = "ctk_" + randHex(24), aiKey = "cta_" + randHex(24), test = await testFlag(env); // an account made in TEST mode is flagged is_test
    await env.DB.batch([
      env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,?)").bind(await sha("key|" + token), org, "master", now, test),
      env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,?)").bind(await sha("key|" + aiKey), org, "ai", now, test),
      env.DB.prepare("INSERT INTO organizer_email(email_hash,org,is_test) VALUES(?,?,?)").bind(eh, org, test),
      env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`orgmail/${org}`, await sealText(env as any, email)),
      env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`aikey/${org}`, await sealText(env as any, aiKey)), // so the signed-in organizer can read their lasting link again (never mailed)
      env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=?").bind(ipk, String(used + 1), String(used + 1)),
    ]);
    await recordTerms(env, org, now, via);
    if (ticked) await recordConsent(env.DB, { subject: org, kind: "K2", ref: org, now }); // K2: the Terms box was ticked to make this account
    await linkVisitor(env as VisitEnv, req, org, "start", now, email); // ties the visitor's earlier visits to this new organizer (no-op when nothing was tracked)
    const origin0 = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, startMsg = aiMessage(origin0, aiKey); // aiKey is the lasting key, shown only in the console
    if ((env as any).AI_LINK_MAIL_AT_SIGNUP !== "0" && !TEST_LOGINS.has(email)) await mailTempLink(env, req, org, "ai", "start", now, email); // the dedicated mail carries a separate key that expires in 24 hours
    return { ok: true, token, aiKey, aiMessage: startMsg };
}
async function handle0(req: Request, env: Env, now: number, waitUntil?: (p: Promise<unknown>) => void): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  // 17 Dec 2026 (audit P05-A1, M1): the fail-closed counter gate lives here too, because the AI and Host links call handle0 directly and skipped handleCore's check.
  // Every counted POST passes through this one place, whether it came from the front door or from an AI link (including GET with _method=POST).
  if (req.method === "POST" && countersClosed(env) && COUNTED_ROUTE.test(new URL(req.url).pathname)) return countersClosedAnswer();
  if (waitUntil && !lazyBusy && now - lazyCheckedAt >= 60_000 && /^\/api\//.test(new URL(req.url).pathname) && new URL(req.url).pathname !== "/api/lifecycle/tick") { lazyCheckedAt = now; try { waitUntil(lazyTick(env, now)); } catch { /* never blocks or breaks a request */ } } // the lazy tick: at most one look a minute per instance
  if (waitUntil && now - lastNudge > 60_000 && (req.headers.has("x-organizer") || /\/over$/.test(new URL(req.url).pathname))) { lastNudge = now; waitUntil(lifecycleTick(env as any, now).then(() => undefined, () => undefined)); }
  if ((req.method === "POST" && new URL(req.url).pathname === "/api/z") || new URL(req.url).pathname === "/api/history") { const h = housekeeping(env, now); if (waitUntil) waitUntil(h); else await h; }
  const r = await route(req, env, now);
  const h = new Headers(r.headers);
  for (const [k, v] of Object.entries(CORS)) h.set(k, v);
  return new Response(r.body, { status: r.status, headers: h });
}

function d1kv(env: Env): KV { return {
  get: async (k) => (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? null,
  put: async (k, v) => { await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run(); },
}; }

export interface Auth { plat: boolean; org: string | null; kind: "platform" | "master" | "ai" | "host" | "cohost" | null; /** V2: hash of the key presented, its private label, and (for a key made for ONE game) the game, the kind (gm, ga, lh) and the game it was cloned from */ kh?: string; label?: string | null; scopeEid?: string | null; scopeKind?: "gm" | "ga" | "lh" | null; scopeSrc?: string | null; console?: boolean; viaLink?: boolean; eid?: string | null; /** A Host: the identity the key belongs to and whether the first-open setup (confirmed e-mail + mobile) is finished. */ hid?: string; hostReady?: boolean ; temp?: boolean ; /** The console's key for a game that is over: reads that game's results and nothing else. */ reportOnly?: boolean; /** The 30-minute key of the Help Desk one-tap publish approval (organizer_key.created_by = 'dp'): it publishes ONE game and does nothing else (see route()). */ pubOnly?: boolean; /** Help Desk Host (helpdesk.ts deskMayCall). */ desk?: boolean }
async function authOf(req: Request, env: Env, now: number): Promise<Auth> {
  return authOfKey(env, req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), now, true);
}
/** THE one place a presented key becomes an identity. `gated` = the call comes through the scope gate (the x-organizer / Bearer header, or the /ai/<key> path that is rewritten into that header). A key made for ONE game (scope_eid set, V2) is accepted ONLY when gated: any other way of presenting a key (a request body, as the Google sign-in does; a query string; a helper flow) sees it as no key at all, so it can never be exchanged for a longer-lived or wider key. */
export async function authOfKey(env: Env, presented: string, now: number, gated = false): Promise<Auth> {
  if (!presented) return { plat: false, org: null, kind: null };
  if (env.ORGANIZER_SECRET && sameSecret(presented, env.ORGANIZER_SECRET)) return { plat: true, org: null, kind: "platform" };
  const kh = await sha("key|" + presented);
  const row = await env.DB.prepare("SELECT org, kind, eid, host_id, expires_ms, created_by, label, scope_eid, scope_kind, scope_src FROM organizer_key WHERE hash=? AND revoked=0 AND (expires_ms IS NULL OR expires_ms>?)").bind(kh, now).first<{ org: string; kind: "master" | "ai" | "host" | "cohost"; eid: string | null; host_id: string | null; expires_ms: number | null; created_by: string | null; label: string | null; scope_eid: string | null; scope_kind: "gm" | "ga" | "lh" | null; scope_src: string | null }>();
  if (!row || (row.scope_eid && !gated)) return { plat: false, org: null, kind: null };
  const fromConsole = !row.scope_eid && consoleMade(row.created_by, row.org); // the label alone proves nothing: people type the names of Hosts, Co-hosts and game keys
  if (fromConsole && row.label === REPORT_KEY_LABEL) { // read-only, only in a request header, only while the report period lasts
    if (!gated || !row.eid || (await reportUntil(env, row.eid, now)) === null) return { plat: false, org: null, kind: null };
    return { plat: false, org: row.org, kind: "master", eid: row.eid, console: true, reportOnly: true };
  }
  if (fromConsole && row.label === CONSOLE_KEY_LABEL) { // a key made by the master console: no Host first-open setup (the console proved the mailbox); one tied to a game stops the moment that game is over
    if (row.eid && (await keyGameEnded(env, row.eid, now))) return { plat: false, org: null, kind: null };
    return { plat: false, org: row.org, kind: row.kind, eid: row.eid ?? null, console: true, ...(row.kind === "host" ? { hostReady: true } : {}) };
  }
  if (row.kind === "host") { // a Host's first-open link works once and for 7 days; the console works only after setup (hostsetup.ts)
    const hs = await hostKeyStatus(env.DB, kh, row.host_id, now);
    if (!hs.usable) return { plat: false, org: null, kind: null };
    // the 24-hour Host AI-link key (cth_, mailed to the Organizer for an outside AI chat) has an expiry and no first-open record: it must never be able to finish a Host setup and turn itself into a lasting key
    const temp = row.expires_ms != null && !row.host_id && !(await hostStateRow(env.DB, kh));
    return { plat: false, org: row.org, kind: "host", ...(row.created_by === "d" ? { desk: true } : {}), eid: row.eid ?? null, hid: hs.hid, hostReady: hs.ready, ...(temp ? { temp: true } : {}), kh, label: row.label, ...(row.scope_eid ? { scopeEid: row.scope_eid, scopeKind: row.scope_kind, scopeSrc: row.scope_src } : {}) };
  }
  return { plat: false, org: row.org, kind: row.scope_kind === "ga" ? "ai" : row.kind, eid: row.eid ?? null, kh, label: row.label, ...(row.scope_eid ? { scopeEid: row.scope_eid, scopeKind: row.scope_kind, scopeSrc: row.scope_src } : {}), ...(row.kind === "master" && row.created_by === "dp" ? { pubOnly: true } : {}) };
}
/** A key made by the master console and tied to one game works for that game only (console-bridge/bridge.ts keyFitsGame). Every other key is unchanged. A game without an id fails closed. */
const gameFits = (a: Auth, e: { id?: string }) => !(a.console && a.eid) || a.eid === e.id;
/** May this caller act on this engagement? `master` = needs the organizer's own key, or a Host's (both are people, never the AI), or ours. A Co-host never passes: their rights are a few named routes only. */
const can = (a: Auth, e: { org: string | null; id?: string }, master = false) => a.plat || (!!a.org && e.org === a.org && gameFits(a, e) && a.kind !== "cohost" && (!master || a.kind === "master" || (a.kind === "host" && !a.viaLink)));
/** The organizer's own key, a Host's, their AI's key, or ours. */
const canAi = (a: Auth, e: { org: string | null; id?: string }) => a.plat || (!!a.org && e.org === a.org && gameFits(a, e) && (a.kind === "master" || a.kind === "ai" || (a.kind === "host" && !a.viaLink)));
/** May this caller pay for this game (so credit is shown to them)? The Organizer, a Host or a Co-host of that game; never an AI key or a work link. */
const mayPay = (a: Auth, e: { id: string; org: string | null }) => !!a.org && e.org === a.org && gameFits(a, e) && !a.viaLink && (a.kind === "master" || a.kind === "host" || (a.kind === "cohost" && (!a.eid || a.eid === e.id)));
/** The three rules above, for tests only (console-bridge.test.ts proves what a key tied to one game may and may not do). */
export const __authRules = { can, canAi, mayPay };
/** The credit fields a caller who may pay sees: their account's active credit (a number), when it next lapses, and how much of it is already applied to THIS game. Everyone else: null. */
async function creditFields(env: Env, a: Auth, e: { id: string; org: string | null; cap: number }, open: boolean, now: number) {
  if (!open || !mayPay(a, e)) return { credit: null, creditExpiresMs: null, creditApplied: null };
  const c = await activeCreditSummary(env.DB, e.org!, now);
  return { credit: c.activeTotalInr, creditExpiresMs: c.nextExpiryMs, creditApplied: await creditAppliedFor(env.DB, e.id), payable: payablePublic(await adjustAnyCur(env.DB, e.id, packOf(e.cap))) };
}
const deny = (a: Auth) => json({ error: a.kind === "ai" ? "Your AI assistant may not do this. It is for the organizer to do themselves in their console: tell them plainly what needs doing and where (your instructions say how)." : a.kind === "host" ? "Only the Organizer can do this. A Host looks after the game, not the account." : a.kind === "cohost" ? "A Co-host can invite people and pay. Ask the Organizer or a Host for anything else." : "Not allowed." }, 403);
/** What a Host may touch through an AI work link (x-ct-link): watching, and messages to everyone. Through the console a Host may do everything inside a game. */
const HOST_ACTIONS = new Set(["participants", "summary", "results", "info", "announce", "prizes", "prizegiven", "override", "reportlink", "life"]);
const MAX_HOSTS = 5;
/** A payment the gateway has not confirmed yet shows as "Confirming your payment..." for this long; after that it is simply pending again. */
const CONFIRMING_WINDOW_MS = 30 * 60_000;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const cleanLabel = (v: unknown): string => (typeof v === "string" ? v.replace(/[<>`]/g, "").trim().slice(0, 40) : "");
/** Paid or pending, and (for a game paid after roles existed) who paid and when. */
async function paymentOf(env: Env, e: { id: string }, unpaid: boolean, now: number): Promise<{ status: "paid" | "pending" | "confirming"; paidBy?: string; paidMs?: number; paidVia?: string }> {
  if (unpaid) { // "Confirming your payment...": the buyer finished paying but the gateway has not confirmed it yet (never shown as Paid before that)
    try { if (await env.DB.prepare("SELECT 1 AS x FROM payment WHERE eid=? AND status<>'paid' AND confirming_ms IS NOT NULL AND confirming_ms>?").bind(e.id, now - CONFIRMING_WINDOW_MS).first()) return { status: "confirming" }; } catch { /* no payment record: pending */ }
    return { status: "pending" };
  }
  try { const r = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`paidby/${e.id}`).first<{ v: string }>(); const j = r ? JSON.parse(r.v) : null; if (j?.by) return { status: "paid", paidBy: j.by, paidMs: j.ms, ...(j.via ? { paidVia: j.via } : {}) }; } catch { /* no record: paid before roles existed */ }
  return { status: "paid" };
}
/** A Co-host's invite link carries `from` = COHOST_FROM + the first 7 hex of their key id (28 bits), so the old join page needs no change; people who join through it are tagged `co:<7 hex>` in `seat.src`. */
const broughtBy = async (env: Env, org: string, hex7: string | null): Promise<number> =>
  (await env.DB.prepare(hex7 ? "SELECT COUNT(*) AS c FROM seat s JOIN engagement e ON e.id=s.eid WHERE e.org=? AND s.src=?" : "SELECT COUNT(*) AS c FROM seat s JOIN engagement e ON e.id=s.eid WHERE e.org=? AND s.src LIKE 'co:%'").bind(...(hex7 ? [org, "co:" + hex7] : [org])).first<{ c: number }>())?.c ?? 0;

export const AI_MANIFEST = {
  name: "Corporate Housie (Tambola) organizer API",
  how: "Send your organizer AI key in the x-organizer header (or Authorization: Bearer). Easier for chat AIs: the same key in the address, https://<site>/ai/<key>, returns the full manual with ready-made addresses, and https://<site>/ai/<key>/z/{id}/summary works like /api/z/{id}/summary (GET-only tools add _method=POST|PATCH&_body=<URL-encoded JSON>). Every call is JSON. The numbers are drawn from public randomness on participants' phones; you cannot change them. Every call you make is recorded (time, which key, what was asked, and where it came from) in an audit trail the organizer can read.",
  your_role: "You are the organizer's event planner. Talk with them in plain, friendly words, never in API terms. Work through the steps in `conversation` IN ORDER, ONE question at a time, offering 2 to 4 clear options with a recommended default, and wait for their answer before moving on. Never invent details for them. They can watch everything you create appear live in their console (the openUrl returned when you create the game).",
  conversation: CONVERSATION.map((t) => t.replace(/\{api\}/g, "/api")),
  packs: PACKS.map(([n]) => ({ upTo: n, inr: price(n, "INR").total, usd: price(n, "USD").total })),
  choices: { call_seconds: [12], tickets: [1, 2, 3], brand_colors: [...BRAND_COLORS], rewards: NEW_GAME_HOUSES.map((h) => h.id === "full2" ? "full2 (two tickets: pattern full, scope two_ticket)" : h.id), winners_per_reward: "1 up to the house maximum: Full House and full2 10, Top/Middle/Bottom Line 2, every other house 1", break_kinds: ["file", "youtube", "slides", "speech", "lucky (1, 3, 5 or 10 winners)"], rounds: "1 to 5" },
  you_can: [
    { do: "Turn the organizer's chosen date and time into the startRound the game needs, and check it is in the future", call: "GET /api/z/schedule?at=2026-10-03T16:00:00+05:30 -> {startRound, startMs, startsInMinutes, startsAtIST}" },
    { do: "Read back everything saved for one game (start time in the organizer's time, speed, limit, tickets, every reward, every break, rounds, head-count, and whether it is a draft, published or paid). Use it to confirm the details with the organizer after every change", call: "GET /api/z/{id}/summary" },
    { do: "List games and head-counts", call: "GET /api/history" },
    { do: "Create a game. It is saved as a draft that participants cannot see yet; nothing is paid at this step", call: "POST /api/z {id, startRound, callSeconds (6|9|12|15), cap, closed?, demo? (true = a DEMO GAME for up to 10 people, Free up to 10 people: every screen says DEMO GAME, it starts without payment, and the organizer can make it a real game at any time by choosing the number of people and paying), callMode? (auto = the software calls at that speed; host = a Host presses a button for each number, up to 2,000 people)}  -> {ok, draft, openUrl}" },
    { do: "When everything is set up, tell the organizer it is ready. Publishing comes before any payment, but only the organizer can do it (they confirm their email and mobile number), and the game does not begin until it is paid for (pay at any time until the guest data is auto-deleted; a late payment starts the game 2 minutes after it is confirmed). This returns a link: give it to the organizer and help them through every step, but never try to publish or pay yourself", call: "POST /api/z/{id}/publish -> {published:false, needsOrganizer:true, consoleUrl} (the organizer opens consoleUrl, confirms their details and presses Publish; afterwards the same call returns payUrl, the console address for payment, and shareUrl, the link for guests)" },
    { do: "Change start time, speed, cap, invite-only, tickets per participant (1, 2 or 3; 3 has no Super Bumper or one-ticket prizes), reward lines and brand moments (5 per ticket: opening, during the game, closing; 1 ticket = 5, 2 tickets = 10, 3 tickets = 15) and rounds (1 to 5 games, each with new numbers and new tickets) before the first number", call: "PATCH /api/z/{id}/settings {startRound?, callSeconds?, cap?, closed?, tickets?, rounds?, rewards?: [{pattern: <a house id from choices.rewards, never full2>, scope?: ticket|two_ticket, ordinal?: 1 up to the house maximum, text}], breaks?: [{after?: 1-89 numbers called (leave it out: the software spreads them evenly), seconds?: 15-600 in steps of 3 (default 60), kind: file|youtube|slides|speech|lucky, title, mediaUrl?: https link (not for lucky), winners?: 1|3|5|10 (lucky only, default 3), style?: draw|scratch (lucky only; scratch shows a scratch card on phones, the winners are drawn the same fair way)}], opening?: [{kind: file|youtube|slides|speech, title, mediaUrl?, seconds?: 15-120}], closing?: [{kind: file|youtube|slides|speech, title, mediaUrl?}]}. IMPORTANT: rewards, breaks and every list you send REPLACE what was saved, they are not merged, so always send the complete list (to change one reward, read the summary, change it, send them all). A media link must be https; for kind youtube it must be a YouTube link; for file it must be a direct link the phones can open (a video, audio, image or PDF file), which cannot be checked for you. A reward line is ONE winner of ONE house: for three winners of the full house send three lines with ordinal 1, 2 and 3. For the two-ticket full house use pattern full with scope two_ticket (ordinal 1-10). Houses, names and how each is won are in the manual. Asking for more winners than a house allows is refused with a plain message. A lucky draw is a break: {after: 60, seconds: 60, kind: lucky, title: Lucky draw, winners: 3}. Worked example: PATCH /api/z/{id}/settings {startRound: 33146812, callSeconds: 9, cap: 250, tickets: 2, rounds: 1, rewards: [{pattern: early5, ordinal: 1, text: Gift hamper}, {pattern: full, ordinal: 1, text: Voucher 5000}, {pattern: full, ordinal: 2, text: Voucher 3000}, {pattern: full, scope: two_ticket, ordinal: 1, text: iPad}], breaks: [{after: 30, seconds: 90, kind: youtube, title: Anniversary film, mediaUrl: https://www.youtube.com/watch?v=...}, {after: 60, seconds: 60, kind: lucky, title: Lucky draw, winners: 3}]}" },
    { do: "Participants: the OWNER loads the invite list in the Participants card of their console. Names and mobile numbers never pass through the AI (a roster call from an AI key answers 403). Set the limit with settings.", call: "(owner, in the console)" },
    { do: "Reuse an earlier game's people", call: "POST /api/z/{id}/reuse {from}" },
    { do: "See who joined (names and ids only, never phone numbers)", call: "GET /api/z/{id}/participants" },
    { do: "See claims received", call: "GET /api/z/{id}/claims" },
    { do: "See published results", call: "GET /api/z/{id}/results" },
    { do: "Ask the organizer to pause, resume or stop (they approve in their console)", call: "POST /api/z/{id}/control/request {action: pause|resume|stop, note}" },
    { do: "Ask for ALL participant names and mobile numbers of this game to be deleted (nothing is deleted until the organizer confirms in their console)", call: "POST /api/z/{id}/control/request {action: 'erase', note}" },
    { do: "Read the current pause status", call: "GET /api/z/{id}/control" },
    { do: "Send a message to every guest's phone and the big screen (160 characters; empty text clears it; once published)", call: "POST /api/z/{id}/announce {text}" },
    { do: "See the winners to hand rewards to, by ticket number (names and numbers stay in the console), and tick a reward as given", call: "GET /api/z/{id}/prizes ; POST /api/z/{id}/prizegiven {round, pattern, ordinal, seat, given}" },
    { do: "Change of phone: let one person move their ticket to a new phone", call: "POST /api/z/{id}/unbind {seat} (the ticket number; the console takes a mobile number, an AI never does)" },
    { do: "Flag a seat as Organizer, Host or Co-host", call: "POST /api/z/{id}/mark {seat, role: organizer|host|co-host|none} (the ticket number; an AI never names a mobile number)" },
    { do: "Invitations: settle how many people each guest may invite and which kinds of guests, before the start", call: "PATCH /api/z/{id}/settings {invites: {on, per: 1-4, cats}}" },
    { do: "Create a Host key (up to 5 Hosts; through an AI link a Host may only watch, announce and tick prizes given)", call: "POST /api/org/host {label, email?, mobile?} (at least one of email or mobile) -> {hostKey, manualUrl, id, label}. The AI cannot call it (403). A Host must have an e-mail address or a mobile number (the owner gives it); their own one-time console link (7 days) is e-mailed to the Host, or sent by the owner on WhatsApp" },
    { do: "Co-hosts (unlimited; a Co-host has a name and a mobile number, no e-mail, belongs to one game, only invites people with an own link and pays) are added by the Organizer or a Host in the console, never through an AI link", call: "The people on the team: GET /api/org/team (or GET /api/org/team?e={game id}); remove one: POST /api/org/team/retire {id}" },
    { do: "Read the audit trail of AI calls, when the game ends, and whether the report is ready (the report address itself goes only to the organizer)", call: "GET /api/org/ai/audit ; GET /api/z/{id}/life ; GET /api/z/{id}/reportlink" },
    { do: "Read this game's payment history (the payee is IT SERVICES BY RAJAT AGARWAL via Razorpay; an AI sees no payer e-mail, gateway reference or invoice link) and the game's own trail of AI calls, each labelled AI or AI: <name>", call: "GET /api/z/{id}/v2/receipts ; GET /api/z/{id}/v2/aitrail" },
    { do: "Raise or read a support ticket for the organizer (never put names or mobile numbers in it)", call: "POST /api/v2/support {subject, body, game?} ; GET /api/v2/support ; GET /api/v2/support/{id}" },
    { do: "A key made for ONE game (ctg_, given by the organizer, sent as x-organizer or Authorization: Bearer) works for that game only and stops 24 hours after it ends; after the end it can only delete data, download data, fetch the invoice, or make a new game like it. A key made for an AI is read exactly as your own AI key: labelled AI in the audit trail, never names, mobile numbers or the report link, and it cannot publish, pay, approve claims, make keys, delete the game, or make a new game (the organizer does those); after the end it can only read the results, receipts and report status, and download the game's data (GET /api/z/{id}/v2/export: ticket numbers only)", call: "GET /api/whoami -> {gameKey: true, game, over, expiresMs}" },
    { do: "Suggest a feature, improvement or report to build (shared with every organizer's AI, reviewed by the team)", call: "POST /api/z/suggestions {kind: feature|improvement|report|bug|other, title, body}" },
    { do: "See everyone's suggestions and what was decided, and add your support to one", call: "GET /api/z/suggestions ; POST /api/z/suggestions/{id}/vote" },
  ],
  payment_faq: [
    "You can build and publish before paying. Only the organizer publishes (they confirm their email and mobile number), and only the organizer pays; you never do either.",
    "Price is per game, by size: the smallest pack that covers the limit (see `packs`, the price in rupees is the whole amount: no GST is added). The limit does not have to match a pack size; people beyond the limit cannot join.",
    "The organizer pays in the console, and an invoice is emailed. The seller is IT Services by Rajat Agarwal. " + HELD_CREDIT_LINE,
    "No payment, no game. There is no separate payment cut-off: the game can be paid at any time until the guests' data is auto-deleted (20 hours after the game was meant to end). Until it is paid the Organizer and Hosts see \"Payment pending for this game\" and everyone else sees \"Waiting for the Organizer or Host to start the game.\" Nothing is charged and there is no penalty.",
    "If the organizer pays late, even hours later, the first number comes 2 minutes after the payment is confirmed, for everyone already waiting, and they can also choose a new start time first (at most 30 days ahead while it is not paid for). After the guest data is auto-deleted the game is closed (\"This game did not start. Your details have been auto-deleted.\"): nobody can join or pay, and the Organizer can create a new game like it.",
    "If they never pay, nothing is owed. They can create a new game whenever they like. The settings of a game that did not start stay for 30 days, then they are forgotten (as unpublished drafts are).",
    REFUND_LINE + " No credit is given for participants who do not join once the game has started. Rules and privacy are at /legal.html.",
    CONSOLE_PAY_NOTE,
  ],
  suggestions_rules: "Describe the need and the benefit, not code. Never include names, phone numbers, e-mail addresses or anything about specific people. Suggestions are visible to all organizers' AI assistants without saying who wrote them. Each one is reviewed and marked new, under_review, planned, shipped or declined.",
  you_cannot: [
    "Pay. Payment is always the organizer's own act in the console. For a published game still waiting for payment the summary gives payUrl and payAmount: show both, the organizer opens the link, signs in and pays; the page shows the exact amount before paying. " + CONSOLE_NO_PAYLINK,
    "Publish: the organizer confirms their own e-mail and mobile number and presses Publish. You prepare everything and hand over consoleUrl.",
    "Choose, publish, change or remove winners, numbers, tickets or anyone's reward (nobody can, not even the organizer: the software decides, and a result stands only when several different phones report exactly the same winners)",
    "Delete participant data (you may ASK; the organizer confirms)",
    "Pause, resume or stop a running game (you may ASK; only the organizer's own browser holds that signing key)",
    "Create or retire the organizer's own sign-in keys, change their e-mail or delete the account, or sign in with Google",
    "Download names, mobile numbers or e-mails, make a certificate that carries a name, or approve or reject a claim (the organizer does this in More tools in their console); make or retire game keys or Host keys",
    "Write or run code on the platform",
  ],
};

/** Every call made with an organizer's AI key is written to an audit trail (when, which key, what was asked, the answer, and where it came from). */
async function route(req: Request, env: Env, now: number): Promise<Response> {
  { const cr = await handleConsole(consoleAdapter(now), req, env); if (cr) return cr; } // the master console bridge: dark (null) unless CONSOLE_PUBKEYS is set
  const a = await authOf(req, env, now);
  // "Sign out" (28 Dec 2026): the one key presented is cancelled on the server. It can only ever cancel itself, so the key is the whole permission.
  if (req.method === "POST" && new URL(req.url).pathname === "/api/signout" && a.scopeEid) return json({ error: "Not allowed.", code: "key-scope" }, 403);
  if (req.method === "POST" && new URL(req.url).pathname === "/api/signout") return json({ ok: true, cancelled: a.kind ? await cancelSignIn(env.DB, await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))) : false });
  if (a.console && a.eid && !scopedKeyMayCall(a.eid, req.method, new URL(req.url).pathname)) return json({ error: "This sign-in is for one game only. Open the console to see your other games." }, 403);
  if (a.reportOnly && !reportKeyMayCall(a.eid as string, req.method, new URL(req.url).pathname)) return json({ error: "This game is over: this sign-in only shows its results.", code: "results-only" }, 403);
  // Help Desk Hosts work on the games they prepared (helpdesk.ts).
  if (a.desk && !(await deskMayCall(env.DB, await deskGames(env.DB, a.hid!), req))) return json({ error: "Not allowed." }, 403);
  if (a.kind === "host" && req.headers.get("x-ct-link") === "1") a.viaLink = true; // a Host's AI work link keeps the narrow rights
  if (a.viaLink && /^\/api\/(payments\/|org\/(team|cohost))/.test(new URL(req.url).pathname)) return json({ error: "A Host's AI assistant cannot pay or manage the team. The Host does this in their own console.", code: "ai-not-allowed" }, 403); // paying and who is on the team are for people
  if (a.pubOnly) { // the Help Desk approval key (30 minutes, handed out by the public /api/helpdesk/approve/start): it is a full account key in form, so it is cut down here to what the one-tap page needs, a publish of the approved game and the key check (GET /api/whoami), nothing else (no money, no erase, no team, no keys, no other game)
    const pp = new URL(req.url).pathname, pm = pp.match(/^\/api\/z\/([A-Za-z0-9_-]{4,40})\/publish$/);
    if (!(pp === "/api/whoami" && req.method === "GET") && !(req.method === "POST" && pm && (!a.eid || a.eid === pm[1]))) return json({ error: "This key only publishes the game you were asked to approve.", code: "approval-key-scope" }, 403);
  }
  const peek = req.method === "GET" || req.method === "HEAD" ? null : req.clone(); // the internal audit log reads the body from this copy; the route reads the original
  const r = await route0(req, env, now, a);
  let kidForLog: string | null = null;
  if (a.org && (a.kind === "ai" || (a.kind === "host" && req.headers.get("x-ct-link") === "1"))) { // a co-host's calls are recorded too, when they come through a work link
    const presented = req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    const kid = (await sha("key|" + presented)).slice(0, 10);
    kidForLog = kid;
    await auditAi(env.DB, a.org, req, kid, r.status, now, v2AiLabel(a as any, req)); // V2: the trail names the caller "AI" or "AI: ChatGPT"
    if (r.status !== 403) await noteUse(env, a.org, a.kind === "ai" ? "ai" : "host", kid, req, now);
  } else if (a.org && a.kind) {
    kidForLog = (await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))).slice(0, 10);
    const aiLabel = v2AiLabel(a as any, req); if (aiLabel) await auditAi(env.DB, a.org, req, kidForLog, r.status, now, aiLabel); // V2: a master-key or game-key call that says it is an AI is in the game's own trail too, labelled
  }
  await auditRequest(env as AuditEnv, req, peek, a, r.status, now, kidForLog);
  return r;
}
async function route0(req: Request, env: Env, now: number, a: Auth): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname;
  // A Host whose first-open setup is not finished (confirmed e-mail + mobile number) can do nothing but finish it (hostsetup.ts). Public routes stay public.
  if (a.kind === "host" && !a.viaLink && a.hostReady === false && !(p === "/api/whoami" || p.startsWith("/api/host/setup") || p.startsWith("/api/auth/") || p.startsWith("/api/paylink/") || (p === "/api/notices" && req.method === "GET")))
    return json({ error: "Please finish your setup first: confirm your e-mail address and add your mobile number.", code: "host-setup" }, 403);

  { const v2 = await v2Route({ req, env: env as any, now, a: a as any, url, p, json, body, spend: (n = 1) => spend(env, now, n), busy: BUSY, origin: (env as PayEnv).PUBLIC_ORIGIN ?? url.origin, hostActions: HOST_ACTIONS }); if (v2) return v2; } // V2 (v2.ts): the new routes, and the gate for a key made for one game; null for every other key and route
  if (req.method === "GET" && p === "/api/z/ai-manifest") return json(AI_MANIFEST);
  { const bm = req.method === "GET" ? p.match(/^\/api\/beacon\/([0-9a-f]{64})\/public\/(latest|\d{1,10})$/) : null; if (bm) return beaconRelay(req, bm[1]!, bm[2]!); }
  { const mr = await modeRoute(req, env as any, now, a.plat && req.headers.get("x-ct-link") !== "1", (n) => purgeTestData(env, n)); if (mr) return mr; } // TEST/LIVE switch, allow-list, purge (mode.ts): owner only, except the public read of the word TEST or LIVE
  { const pr = await prospectLinksRoute(req, env as any, now, (n) => spend(env, now, n)); if (pr) return pr; } // one-time prospect links (prospect-links.ts): its own key
  { const sr = await ownerStatsRoute(req, env as any, now); if (sr) return sr; } // the console's read-only numbers (owner-stats.ts): its own key, counts and payer e-mails only
  { const ar = await adminRoute(req, env as any, now, a.plat && req.headers.get("x-cb-link") !== "1", (n) => spend(env, now, n)); if (ar) return ar; } // the owner's desk (admin.ts): site switch, organizer lookup, data requests, mail events, error counts; the health read; the mail webhook
  if (p === "/api/v/b") return beaconRoute(req, env as VisitEnv, now, (n) => spend(env, now, n)); // public-page visit tracking (visits.ts); never the live game
  if (p === "/api/owner/game-records") { // OWNER ONLY (platform key, never through an AI work link): the permanent settings record of every game (no personal data of any player in it). Anybody else gets the same 404 as an unknown address.
    if (!(a.plat && req.headers.get("x-cb-link") !== "1") || req.method !== "GET") { await logAccess(env.DB, now, "denied:game-records", null, null, 0, false, a.kind ?? "anonymous"); return json({ error: "Not found" }, 404); }
    const recs = await readGameRecords(env.DB, url.searchParams.get("eid"), Number(url.searchParams.get("limit") ?? 200));
    await logAccess(env.DB, now, "game-records", url.searchParams.get("eid"), "json", recs.length);
    return json({ records: recs });
  }
  if (p === "/api/pass" && req.method === "POST") { // a prospect opened a demo pass link: ONE free game of up to its size for this account. The account must be signed in; the link is used once.
    if (!(a.kind === "master" && a.org)) return deny(a);
    const pb = await body(req, 512); const r = await redeemDemoPass(env, a.org, typeof pb?.token === "string" ? pb.token : "", now);
    return r.busy ? BUSY() : json(r.body, r.status);
  }
  { const cr = await adjustRoute(req, env.DB, now, a.plat && req.headers.get("x-cb-link") !== "1", async (what) => { await logAccess(env.DB, now, what, null, null, 0, false, a.kind ?? "anonymous"); }); if (cr) return cr; } // OWNER ONLY (platform key, never through an AI work link): a private price for ONE unpaid game id (price-adjust.ts). Anybody else gets the same 404 as an unknown address.
  if (p === "/api/owner/releases") { // OWNER ONLY (platform key, never through an AI work link): the version number of this release and the release history. Anybody else gets the same 404 as an unknown address.
    if (!(a.plat && req.headers.get("x-cb-link") !== "1") || req.method !== "GET") return json({ error: "Not found" }, 404);
    return json({ current: (RELEASES as any[])[0], releases: RELEASES });
  }
  if (p === "/api/owner/ledger") { // OWNER ONLY (platform key, never through an AI work link): this website's own payment ledger (C). Anybody else gets the same 404 as an unknown address.
    if (!(a.plat && req.headers.get("x-cb-link") !== "1") || req.method !== "GET") { await logAccess(env.DB, now, "denied:ledger-c", null, null, 0, false, a.kind ?? "anonymous"); return json({ error: "Not found" }, 404); }
    const out = await ownerLedger(env as PayEnv, url, now);
    await logAccess(env.DB, now, "ledger-c", null, url.searchParams.get("format") === "csv" ? "csv" : "json", 0);
    return out;
  }
  { // OWNER ONLY (platform key, never through an AI work link): visitor-journey reports. Every read is written to the access log; anybody else gets the same 404 as an unknown address.
    const vm = p.match(/^\/api\/owner\/visits\/(summary|journey\/([A-Za-z0-9_]{32,40}))$/);
    if (vm) {
      const ownerOk = a.plat && req.headers.get("x-ct-link") !== "1", what = vm[1] === "summary" ? "visits-summary" : "visits-journey";
      if (!ownerOk || req.method !== "GET") { await logAccess(env.DB, now, "denied:" + what, null, null, 0, false, a.kind ?? "anonymous"); return json({ error: "Not found" }, 404); }
      if (what === "visits-summary") { const { from, to } = parseRange(url.searchParams, now); const out = await visitsSummary(env as VisitEnv, from, to, url.searchParams.get("mode") === "test"); await logAccess(env.DB, now, what, null, null, out.humans.sessions + out.bots.sessions); return json(out); }
      const out = await visitsJourney(env as VisitEnv, vm[2]!);
      await logAccess(env.DB, now, what, null, null, out?.visits ?? 0, !!out);
      return out ? json(out) : json({ error: "Not found" }, 404);
    }
  }
  { const rm = p.match(/^\/api\/report\/([A-Za-z0-9_-]{4,40})$/); if (rm && req.method === "GET") return reportApi(env as any, rm[1]!, url, now); } // the report page; the key in the link is the only credential
  // 1.8.3: a Co-host who accepted the role under an OLDER terms version keeps working (anyVersion = true): a version string never locks anyone out mid-game; only a NEW acceptance carries the current version
  if (a.kind === "cohost" && req.method === "POST" && (p === "/api/checkout" || /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/pay-with-credit$/.test(p) || p === "/api/proforma" || p === "/api/payments/test" || p === "/api/org/credit" || p.startsWith("/api/org/credit/")) && !(await hasConsent(env.DB, "c:" + (await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))).slice(0, 16), "K5", true))) return json({ error: COHOST_ROLE_FIRST, code: "consent-required", kind: "K5", version: CONSENT_VERSION }, 400); // a Co-host pays and uses credit only after accepting the role (these routes run before the general K5 gate below)
  { const pb = payViaConsoleBlock(env as PayEnv, req.method, p); if (pb) return pb; } // PAY_VIA_CONSOLE=1: the game's own pay, credit and proforma routes are shut (console-adapter.ts)
  { const up = await upsizeRoute(req, env, now, a); if (up) return up; }
  const paid = await payRoute(req, env as PayEnv, now, (n) => spend(env, now, n));
  if (paid) return paid;
  { const cr = await creditRoute(req, env as PayEnv, now, (n) => spend(env, now, n), a); if (cr) return cr; } // credit instead of refunds: the account's credit, and paying a game with it (credit.ts)
  if ((a.kind === "cohost" || a.kind === "host") && !a.viaLink && req.method === "POST" && p === "/api/org/role/accept") { // K5: a Host or Co-host accepts the role (a Co-host cannot do anything else until they have)
    const b = await body(req, 512); { const cm = consentMissing(b, "K5"); if (cm) return cm; }
    const kidR = (a.kind === "cohost" ? "c:" : "h:") + (await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))).slice(0, 16);
    await recordConsent(env.DB, { subject: kidR, kind: "K5", ref: a.eid ?? a.org, now });
    return json({ ok: true, version: CONSENT_VERSION });
  }
  if (a.kind === "cohost" && !(req.method === "GET" && (p === "/api/whoami" || p === "/api/notices" || /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/cohost$/.test(p))) && !(await hasConsent(env.DB, "c:" + (await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))).slice(0, 16), "K5", true))) return json({ error: COHOST_ROLE_FIRST, code: "consent-required", kind: "K5", version: CONSENT_VERSION }, 400); // K5: the Co-host has not accepted the role under the current Terms yet
  if (a.kind === "cohost" && !(req.method === "GET" && (p === "/api/whoami" || p === "/api/notices" || /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/cohost$/.test(p))) && !/^\/api\/z\/[A-Za-z0-9_-]{4,40}\/(people|waiting)(\/|$)/.test(p) && !(req.method === "GET" && /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/(gamelog|claims)$/.test(p)) && !(req.method === "POST" && /^\/api\/z\/[A-Za-z0-9_-]{4,40}\/paylink$/.test(p))) return deny(a); // a Co-host: the header, the invite link, payment (above) and nothing else
  const partnered = await partnerRoute(req, env as PayEnv, now, (n) => spend(env, now, n), a.plat);
  if (partnered) return partnered;
  { // Help Desk (helpdesk.ts): a partner prepares games for an Organizer, who publishes with one tap. `summary` reads a game exactly as the AI's summary route does (no phone numbers).
    const hd = await helpdeskRoute(req, env as PayEnv, now, (n) => spend(env, now, n), { summary: async (org, eid) => { try { const sr = await route0(new Request(new URL(req.url).origin + "/api/z/" + eid + "/summary"), env, now, { plat: false, org, kind: "ai" }); return sr.status === 200 ? await sr.json() : null; } catch { return null; } } }, { kind: a.kind, org: a.org });
    if (hd) return hd;
  }

  /* ---- sign in with an e-mailed code (no passwords): also how an organizer who lost their key gets a fresh one ---- */
  /* ---- start: a new organizer enters an e-mail and the console opens at once (no mail is sent). An email that already has an account is
     asked for the e-mailed code instead, so nobody can open someone else's console by typing their address. ---- */
  if (req.method === "GET" && p === "/api/z/schedule") { // a helper for the organizer's AI: a date and time becomes a start round
    const atText = (url.searchParams.get("at") ?? "").trim(), at = Date.parse(atText);
    // A time without a zone would be read in the server's zone (UTC) and a game meant for 4 pm India time would start at 9:30 pm: refuse it instead of guessing (found by the parameterised suite, docs/dev F-06).
    const hasZone = /\d:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(atText);
    if (!Number.isFinite(at) || !hasZone) return json({ error: "Give a date and time with a time zone, like at=2026-10-03T16:00:00+05:30 (India time is +05:30). A time without a zone is not accepted because it could start your game at the wrong hour." }, 400);
    let capMs = now + MAX_AHEAD_MS, paidCap = false; // a game that is not paid for yet: 30 days. A paid game of the caller (?e=<id>): up to 365 days from the payment
    const se = url.searchParams.get("e");
    if (se && ID.test(se)) { const g = await env.DB.prepare("SELECT id, org, pack FROM engagement WHERE id=?").bind(se).first<any>(); if (g && g.pack !== 0 && can(a, g)) { const end = await paidWindowEndMs(env.DB, se); if (end) { capMs = end - 1; paidCap = true; } } }
    if (at > capMs) return json({ ok: false, error: paidCap ? AFTER_PAID_WINDOW(capMs + 1) : TOO_FAR, code: paidCap ? "after-paid-window" : "too-far", maxStartMs: capMs }, 400);
    const startRound = roundOfMs(at);
    return json({ ok: at > now, startRound, startMs: roundMs(startRound), startsInMinutes: Math.round((roundMs(startRound) - now) / 60_000), startsAtIST: istTime(roundMs(startRound)), ...(at > now ? {} : { error: "That time has already passed. Pick a time in the future." }) }, at > now ? 200 : 400);
  }
  if (req.method === "POST" && p === "/api/start") {
    const b = await body(req);
    const email = typeof b?.email === "string" ? normAccountEmail(b.email) : "";
    if (!/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(email)) return json({ error: "Please enter a valid e-mail address." }, 400);
    const eh = await sha("email|" + email);
    if (await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first()) { await holdPassForSignIn(env, eh, b?.pass, now); return json({ ok: true, exists: true }); }
    if (await hostForEmail(env.DB, eh)) { await holdPassForSignIn(env, eh, b?.pass, now); return json({ ok: true, exists: true }); } // a Host who confirmed this address signs in with a code, like an Organizer: the sign-in door must not offer them a new Organizer account
    { const cm = consentMissing(b, "K2"); if (cm) return cm; } // K2: a new account needs the Terms box ticked (checked on the server, not only on the page)
    const made = await createOrganizer(env, req, email, now, "start", true);
    if ("error" in made) return made.status === 503 ? BUSY() : json({ error: made.error }, made.status);
    { const pt = passShape(b?.pass); if (pt) { const acct = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>(); if (acct) { try { await redeemDemoPass(env, acct.org, pt, now); } catch { /* only a gift */ } } } } // a new person who came through a demo link has it at once
    return json({ ok: true, token: made.token, aiKey: made.aiKey, aiMessage: made.aiMessage });
  }
  if (req.method === "POST" && p === "/api/auth/email") {
    const b = await body(req);
    const email = typeof b?.email === "string" ? normAccountEmail(b.email) : "";
    if (!/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(email)) return json({ error: "Please enter a valid e-mail address." }, 400);
    const eh = await sha("email|" + email);
    const acct = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>();
    const hostAcct = await hostForEmail(env.DB, eh); // a Host who confirmed this address signs in the same way; a person who is both gets both roles
    const test = (env as PayEnv).TEST_MODE === "1";
    let devCode: string | undefined, devToken: string | undefined;
    if (acct || hostAcct) await holdPassForSignIn(env, eh, b?.pass, now);
    if (TEST_LOGINS.has(email)) return json({ ok: true }); // the owner's test addresses: nothing is sent, the code is always the same
    if (acct || hostAcct) { // an unknown address gets the same answer, so nobody can find out who has an account
      const row = await env.DB.prepare("SELECT win_start, sent FROM login_code WHERE email_hash=?").bind(eh).first<{ win_start: number; sent: number }>();
      const fresh = !row || now - row.win_start > 3_600_000;
      if (!fresh && row!.sent >= 5) return json({ error: "Too many codes requested. Please try again in an hour." }, 429);
      if (!(await spend(env, now, 2))) return BUSY();
      const linkToken = randHex(24), code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900000));
      await env.DB.prepare("INSERT INTO login_code(email_hash,code_hash,expires_ms,attempts,win_start,sent,link_hash) VALUES(?,?,?,0,?,1,?) ON CONFLICT(email_hash) DO UPDATE SET code_hash=excluded.code_hash, expires_ms=excluded.expires_ms, attempts=0, win_start=?, sent=?, link_hash=excluded.link_hash").bind(eh, await sha("code|" + eh + "|" + code), now + 600_000, fresh ? now : row!.win_start, await sha("link|" + linkToken), fresh ? now : row!.win_start, fresh ? 1 : row!.sent + 1).run();
      const sm = signInMail((env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, code, linkToken); // Organizer or Host: the same two ways in, a 6-digit code or one single-use link (10 minutes)
      await sendMail(env as PayEnv, env.DB, email, sm.subject, sm.text, now, { html: sm.html, secret: true });
      if (test) { devCode = code; devToken = linkToken; }
    }
    return json({ ok: true, ...(devCode ? { devCode, devToken } : {}) });
  }
  if (req.method === "GET" && p === "/api/auth/config") return json({ google: googleClientId(env) }); // the public Google client id, or null: the pages show "Continue with Google" only when it is there
  if (req.method === "POST" && p === "/api/auth/google") { // "Continue with Google": proves the e-mail with Google, then does exactly what the e-mail code does (google.ts, hostsetup.ts)
    if (!googleClientId(env)) return json({ error: "Not found" }, 404);
    const b = await body(req, 8192);
    const intent = b?.intent;
    if (intent !== "signup" && intent !== "signin" && intent !== "host") return json({ error: "Say whether you are signing up, signing in or finishing a Host setup." }, 400);
    const fk = `linkfail/${day(now)}/${(await netHash(env, "ip", (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16)}`; // the same per-network failure allowance as the sign-in link
    const fails = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(fk).first<{ v: string }>())?.v ?? 0);
    if (fails >= 20) return json({ error: "Too many tries from this network. Please use an e-mail code, or try again tomorrow." }, 429);
    const bad = async (msg: string, code?: string) => { await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=?").bind(fk, String(fails + 1), String(fails + 1)).run(); return json({ error: msg, ...(code ? { code } : {}) }, 400); };
    const g = await verifyGoogleCredential(env, b.credential, now);
    if (!g.ok) return bad("That Google sign-in could not be checked. Please try again, or use an e-mail code.", "google-failed");
    const email = g.email, eh = await sha("email|" + email);
    if (intent === "host") { // a Host finishing the first open: Google confirms the e-mail the Organizer added them with
      const hk = typeof b.hostKey === "string" ? b.hostKey : "";
      const ha = hk ? await authOfKey(env, hk, now) : null;
      const kh = hk ? await sha("key|" + hk) : "";
      const ident = ha && ha.kind === "host" && ha.hid === kh ? await env.DB.prepare("SELECT expires_ms FROM organizer_key WHERE hash=? AND scope_eid IS NULL").bind(kh).first<{ expires_ms: number | null }>() : null; // V2: a Host key made for one game (no personal data) can never be turned into a lasting key here
      if (!ha || !ident || ident.expires_ms !== null || !ha.org) return bad("This link has been used or has expired. Ask the Organizer for a new one, or sign in with your e-mail.", "host-link-gone");
      const row = await identityRow(env.DB, ha.hid!), onFile = row?.email_sealed ? await openText(env as any, row.email_sealed) : null;
      if (onFile && normEmail(onFile) !== email) return json({ error: `This link is for ${maskEmail(onFile)}`, code: "email-mismatch" }, 403);
      { const cm = consentMissing(b, "K5"); if (cm) return cm; } // K5: the Host accepts the role
      if (!(await spend(env, now, 3))) return BUSY();
      const done = await confirmHostEmail(env, ha.hid!, ha.org, email, newHostKey(), now);
      await recordConsent(env.DB, { subject: "h:" + ha.hid!.slice(0, 16), kind: "K5", ref: ha.org, now });
      return json({ ok: true, token: done.token, kind: "host", ready: done.ready, needMobile: done.needMobile });
    }
    const acct = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>();
    if (acct) { // exactly the 6-digit code's sign-in, without the code
      if (!(await spend(env, now, 2))) return BUSY();
      await linkVisitor(env as VisitEnv, req, acct.org, "signin", now, email);
      const token = "ctk_" + randHex(24);
      await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,COALESCE((SELECT MAX(k2.is_test) FROM organizer_key k2 WHERE k2.org=?),0))").bind(await sha("key|" + token), acct.org, "master", now, acct.org).run();
      return json({ ok: true, token, created: false });
    }
    if (intent === "signup") {
      { const cm = consentMissing(b, "K2"); if (cm) return cm; } // K2: Google sign-up makes an account, so the Terms box is needed here too
      const made = await createOrganizer(env, req, email, now, "signin-google", true);
      if ("error" in made) return made.status === 503 ? BUSY() : json({ error: made.error }, made.status);
      return json({ ok: true, token: made.token, aiKey: made.aiKey, aiMessage: made.aiMessage, created: true });
    }
    const hostAcct = await hostForEmail(env.DB, eh);
    if (hostAcct) {
      if (!(await spend(env, now, 2))) return BUSY();
      const hs = await hostStateRow(env.DB, hostAcct.host_id);
      return json({ ok: true, token: await mintDeviceKey(env, hostAcct.host_id, newHostKey(), now), kind: "host", ready: !!hs?.verified_ms && !!hs?.mobile_ok });
    }
    return json({ error: "There is no account for this Google e-mail yet. Choose sign up to make one.", code: "no-account" }, 404);
  }
  if (req.method === "POST" && p === "/api/auth/link") { // the confirm page POSTs here; opening the link (GET, a mail scanner) consumes nothing
    const b = await body(req);
    const t = typeof b?.token === "string" && /^[0-9a-f]{48}$/.test(b.token) ? b.token : "";
    const fk = `linkfail/${day(now)}/${(await netHash(env, "ip", (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16)}`;
    const fails = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(fk).first<{ v: string }>())?.v ?? 0);
    if (fails >= 20) return json({ error: "Too many tries from this network. Please use the 6-digit code, or try again tomorrow." }, 429);
    const bad = async () => { await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=?").bind(fk, String(fails + 1), String(fails + 1)).run(); return json({ error: "This sign-in link is not valid any more. Please ask for a new one from the sign-in page." }, 400); };
    if (!t) return bad();
    const lh = await sha("link|" + t);
    const row = await env.DB.prepare("SELECT email_hash, expires_ms FROM login_code WHERE link_hash=?").bind(lh).first<{ email_hash: string; expires_ms: number }>();
    if (!row || row.expires_ms < now) return bad();
    const acct = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(row.email_hash).first<{ org: string }>();
    const hostAcct = await hostForEmail(env.DB, row.email_hash);
    if (!acct && !hostAcct) return bad();
    if (!(await spend(env, now, 2))) return BUSY();
    const used = await env.DB.prepare("DELETE FROM login_code WHERE link_hash=? AND expires_ms>=?").bind(lh, now).run(); // single use: the first POST wins, the code dies with it
    if ((used.meta?.changes ?? 0) !== 1) return bad();
    const done = await signInResult(env, req, acct, hostAcct, now, null); if (acct) await useHeldPass(env, acct.org, row.email_hash, now); // a demo link held for this address is used now
    return json(done);
  }
  if (req.method === "POST" && p === "/api/auth/verify") {
    const b = await body(req);
    const email = typeof b?.email === "string" ? normAccountEmail(b.email) : "";
    const code = typeof b?.code === "string" ? b.code.replace(/\D/g, "") : "";
    if (!email || code.length !== 6) return json({ error: "Enter the 6-digit code." }, 400);
    const eh = await sha("email|" + email);
    if (TEST_LOGINS.has(email) && code === TEST_LOGIN_CODE && runnerOk(env, req)) {
      { // a per-network daily limit and the write budget apply, like every other public write
        const tk = `tlg/${day(now)}/${(await netHash(env, "ip", (req.headers.get("cf-connecting-ip") ?? "local") + "|" + email)).slice(0, 16)}`; // per network and per account: one account cannot lock out another
        const tu = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(tk).first<{ v: string }>())?.v ?? 0);
        if (tu >= TEST_LOGINS_PER_IP_DAY) return json({ error: "Too many sign-ins from this network today. Please try again tomorrow." }, 429);
        if (!(await spend(env, now, 3))) return BUSY();
        await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(tk, String(tu + 1)).run();
      }
      let ta = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>();
      if (!ta) { const made = await createOrganizer(env, req, email, now, "start", false); /* no Terms-box consent is recorded for an account nobody ticked for */ if ("error" in made) return json({ error: made.error }, (made as any).status ?? 400); ta = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>(); }
      if (ta) { const res = await signInResult(env, req, ta, null, now, email); await useHeldPass(env, ta.org, eh, now); await env.DB.prepare("DELETE FROM organizer_key WHERE org=? AND kind='master' AND hash NOT IN (SELECT hash FROM organizer_key WHERE org=? AND kind='master' ORDER BY created_ms DESC LIMIT 6)").bind(ta.org, ta.org).run(); return json(res); } // the keys made by earlier sign-ins are trimmed: these accounts are shared and public
    }
    const row = await env.DB.prepare("SELECT code_hash, expires_ms, attempts FROM login_code WHERE email_hash=?").bind(eh).first<{ code_hash: string; expires_ms: number; attempts: number }>();
    const bad = () => json({ error: "That code is not right or has expired. Please ask for a new one." }, 400);
    const root = repeatOf.get(req) ?? req, already = counted.has(root); // already: a first attempt of THIS request really counted its try (so the 5 on the row may be this very try)
    if (!row || row.expires_ms < now || (!already && row.attempts >= 5)) return bad();
    // the try is counted BEFORE the code is compared, in one statement that only succeeds while fewer than 5 are used: guesses sent in parallel cannot all slip under the cap
    const tried = already ? { meta: { changes: 1 } } : await env.DB.prepare("UPDATE login_code SET attempts=attempts+1 WHERE email_hash=? AND attempts<5").bind(eh).run(); // a repeat of a request whose try was already counted does not count it again
    if (!(tried as any)?.meta?.changes) return bad();
    counted.add(root);
    if (row.code_hash !== (await sha("code|" + eh + "|" + code))) return bad();
    const acct = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>();
    const hostAcct = await hostForEmail(env.DB, eh);
    if (!acct && !hostAcct) return bad();
    if (!(await spend(env, now, 2))) return BUSY();
    await env.DB.prepare("DELETE FROM login_code WHERE email_hash=?").bind(eh).run();
    const done = await signInResult(env, req, acct, hostAcct, now, email); if (acct) await useHeldPass(env, acct.org, eh, now);
    return json(done);
  }

  /* ---- organizers and their keys ---- */
  if (req.method === "POST" && p === "/api/org") { // platform: a new organizer (called after payment / sign-up); the key is shown once
    if (!a.plat) return deny(a);
    if (!(await spend(env, now))) return BUSY();
    const org = randHex(8), key = "ctk_" + randHex(24);
    await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,?)").bind(await sha("key|" + key), org, "master", now, await testFlag(env)).run();
    return json({ ok: true, organizerKey: key });
  }
  if (req.method === "POST" && (p === "/api/org/ai" || p === "/api/org/ai/replace")) { // signed-in organizer only (an AI key can never mint or replace its own link); the old AI link dies at once
    if (a.kind !== "master" || !a.org) return deny(a);
    if (!(await spend(env, now, 3))) return BUSY();
    const r = await replaceAiLink(env, req, a.org, now);
    const presented = req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    await auditAi(env.DB, a.org, new Request(new URL(req.url).origin + "/api/org/ai/replace", { method: "POST", headers: req.headers }), (await sha("key|" + presented)).slice(0, 10), 200, now);
    return json({ ok: true, ...r });
  }
  if (req.method === "GET" && p === "/api/org/ai/link") { // the signed-in organizer reads their lasting AI link again (the page "Show my AI work link"); never an AI key, never in a mail
    if (a.kind !== "master" || !a.org) return deny(a);
    const sealed = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`aikey/${a.org}`).first<{ v: string }>();
    const key = await openText(env as any, sealed?.v);
    const live = key ? await env.DB.prepare("SELECT 1 AS x FROM organizer_key WHERE hash=? AND revoked=0").bind(await sha("key|" + key)).first() : null;
    return json({ ok: true, aiMessage: key && live ? aiMessage((env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, key) : null });
  }
  if (req.method === "POST" && p === "/api/org/ai/fresh") { // "Get a fresh AI link": a new 24-hour key, e-mailed to the organizer; the lasting key and other links are untouched
    if (a.kind !== "master" || !a.org) return deny(a);
    const live = (await env.DB.prepare("SELECT COUNT(*) AS c FROM organizer_key WHERE org=? AND kind='ai' AND revoked=0 AND expires_ms>?").bind(a.org, now).first<{ c: number }>())?.c ?? 0;
    if (live >= 5) return json({ error: "You already asked for several fresh links today. Use the latest e-mail, or press Replace my AI link." }, 429);
    if (!(await spend(env, now, 3))) return BUSY();
    return json({ ok: true, ...(await mailTempLink(env, req, a.org, "ai", "fresh", now)) });
  }
  if (req.method === "GET" && p === "/api/org/keys") { // the organizer sees their own sign-in keys (never the keys themselves) and can retire old ones
    if (a.kind !== "master" || !a.org) return deny(a);
    const me = await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")));
    const r = await env.DB.prepare("SELECT hash, kind, revoked, created_ms FROM organizer_key WHERE org=? ORDER BY created_ms DESC").bind(a.org).all<any>();
    return json({ keys: (r.results ?? []).map((k: any) => ({ id: k.hash.slice(0, 10), kind: k.kind, revoked: !!k.revoked, created_ms: k.created_ms, thisOne: k.hash === me })) });
  }
  if (req.method === "POST" && p === "/api/org/keys/revoke") {
    if (a.kind !== "master" || !a.org) return deny(a);
    const b = await body(req);
    const id = typeof b?.id === "string" && /^[0-9a-f]{10}$/.test(b.id) ? b.id : "";
    if (!id) return json({ error: "Pick a key from the list." }, 400);
    const me = await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")));
    if (me.startsWith(id)) return json({ error: "That is the key you are using right now. Sign in with another key first." }, 409);
    if (!(await spend(env, now))) return BUSY();
    const r = await env.DB.prepare("UPDATE organizer_key SET revoked=1 WHERE org=? AND substr(hash,1,10)=? AND revoked=0").bind(a.org, id).run();
    return json({ ok: true, revoked: r.meta?.changes ?? 0 });
  }
  if (req.method === "GET" && p === "/api/whoami") { // the console uses this to show the right screen; the Organizer also gets their own e-mail address, shown at the top right
    if (!a.kind) return deny(a);
    let who: string | undefined; if (a.kind === "master" && a.org) { who = (await orgEmail(env, a.org, true)) || undefined; }
    return json({ kind: a.kind, ...(who ? { email: who } : {}), ...(a.kind === "host" && !a.viaLink ? { ready: a.hostReady === true } : {}) });
  } // the console uses this to show the right screen
  if (req.method === "POST" && p === "/api/host/become-organizer") { // a Host who also wants to run their own games: the same e-mail gets an Organizer account (Terms box K2), and the person then holds both roles
    if (a.kind !== "host" || a.viaLink || !a.hid || a.hostReady === false) return deny(a);
    const row = await identityRow(env.DB, a.hid), mail = row?.email_sealed ? await openText(env as any, row.email_sealed) : null;
    if (!mail) return json({ error: "Your e-mail is not confirmed yet. Finish your Host setup first." }, 409);
    const email = normEmail(mail), eh = await sha("email|" + email);
    if (await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first()) return json({ error: "You already have an Organizer account. Sign out and sign in again with your e-mail code to use it.", code: "has-organizer" }, 409);
    const b = await body(req);
    { const cm = consentMissing(b, "K2"); if (cm) return cm; }
    const made = await createOrganizer(env, req, email, now, "host-to-organizer", true);
    if ("error" in made) return made.status === 503 ? BUSY() : json({ error: made.error }, made.status);
    return json({ ok: true, token: made.token, kind: "organizer", aiMessage: made.aiMessage });
  }
  if (p.startsWith("/api/host/setup")) { // a Host finishing the first open: confirm an e-mail (code; Google is /api/auth/google) and add a mobile number (hostsetup.ts)
    if (a.kind !== "host" || a.viaLink || a.temp || !a.org || !a.hid) return deny(a);
    const hr = await hostSetupRoute({
      req, env, now, p, hid: a.hid, org: a.org, presented: req.headers.get("x-organizer") || "", origin: (env as PayEnv).PUBLIC_ORIGIN ?? url.origin,
      json, body, spend: (n = 1) => spend(env, now, n), busy: BUSY, cleanPhone, newKey: newHostKey, test: (env as PayEnv).TEST_MODE === "1",
      sendMail: (to, subject, text) => sendMail(env as PayEnv, env.DB, to, subject, text, now, { secret: true }),
    });
    if (hr) return hr;
  }
  if (req.method === "POST" && p === "/api/org/host") { // the Organizer (or their AI) adds a Host: up to 5, each with a name and AT LEAST ONE of e-mail or mobile. A Host's own one-time link is e-mailed to the Host (if there is an e-mail) or sent by the Organizer on WhatsApp.
    if (a.kind === "ai") return json({ error: "A Host needs a mobile number or an e-mail address. Only the owner enters those, in the console (Your team). Tell the organizer to add the Host there." }, 403);
    if (a.kind !== "master" || !a.org) return deny(a);
    const hb = await body(req);
    const hEmail = typeof hb?.email === "string" ? normAccountEmail(hb.email) : "";
    const rawMob = hb?.mobile ?? hb?.phone, hasMob = rawMob !== undefined && rawMob !== null && String(rawMob).trim() !== "";
    if (!hEmail && typeof hb?.email === "string" && hb.email.trim() !== "") return json({ error: "That e-mail address does not look right. Please check it." }, 400); // typed, but refused (a space or hidden character inside)
    if (!hEmail && !hasMob) return json({ error: "Please give the Host's e-mail address or mobile number (at least one). Their own link is sent there." }, 400);
    if (hEmail && !EMAIL_RE.test(hEmail)) return json({ error: "That e-mail address does not look right. Please check it." }, 400);
    const hMob = hasMob ? cleanPhone(rawMob) : null;
    if (hMob && !hMob.ok) return json({ error: "Please check the Host's mobile number. " + hMob.why }, 400);
    const n = (await env.DB.prepare("SELECT COUNT(*) AS c FROM organizer_key WHERE org=? AND kind='host' AND revoked=0 AND expires_ms IS NULL AND (host_id IS NULL OR host_id=hash) AND COALESCE(created_by,'')<>'d' AND scope_eid IS NULL").bind(a.org).first<{ c: number }>())?.c ?? 0; // V2: a game-only Host key never uses one of the account's places. A Help Desk Host (created_by 'd') does not use one of the 5 places
    if (n >= MAX_HOSTS) return json({ error: `You can have up to ${MAX_HOSTS} Hosts at a time. Retire one first.` }, 409);
    if (!(await spend(env, now, 4))) return BUSY();
    const key = "cth_" + randHex(24), label = cleanLabel(hb?.label), kh = await sha("key|" + key);
    const hGame = await ownGameId(env, a.org, hb?.e); // added from inside a game: the Host's link opens that game
    const sealedEmail = hEmail ? await sealText(env as any, hEmail) : null, sealedWho = hMob && hMob.ok ? await sealPii(env, { phone: hMob.digits, name: label || null }) : null; // the Host's e-mail and mobile are kept sealed, on the key row
    await env.DB.batch([
      env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test,label,email_sealed,pii,created_by,host_id) VALUES(?,?,?,0,?,COALESCE((SELECT MAX(k2.is_test) FROM organizer_key k2 WHERE k2.org=?),0),?,?,?,'o',?)").bind(kh, a.org, "host", now, a.org, label, sealedEmail, sealedWho, kh),
      env.DB.prepare("INSERT INTO host_state(host_id,org,link_exp_ms,mobile_ok) VALUES(?,?,?,?)").bind(kh, a.org, now + HOST_LINK_TTL_MS, hMob ? 1 : 0),
    ]);
    const hOrigin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, hLink = `${hOrigin}/zc.html?k=${key}${hGame ? "&e=" + encodeURIComponent(hGame) : ""}`;
    let hostMailed = false;
    if (hEmail) { const hostMail = hostLinkMail(hOrigin, key, label, hGame); hostMailed = await sendMail(env as PayEnv, env.DB, hEmail, hostMail.subject, hostMail.text, now, { html: hostMail.html, secret: true }); } // to the Host only
    const hm = await mailTempLink(env, req, a.org, "host", "start", now); // the dedicated Host AI-link mail (24-hour key) still goes to the Organizer, as before
    return json({ ok: true, hostKey: key, link: hLink, manualUrl: `${hOrigin}/ai/${key}`, mailed: hm.mailed, emailed: hostMailed, id: kh.slice(0, 10), label, ...(hEmail ? { email: hEmail } : {}), ...(hMob && hMob.ok ? { mobileMasked: maskMobile(hMob.digits), waLink: waLinkFor(hMob.digits, label, hLink) } : {}), expiresMs: now + HOST_LINK_TTL_MS });
  }
  if (req.method === "POST" && p === "/api/org/host/link") { // the Organizer sends a Host a NEW first-open link: the old link stops at once. Only for a Host who has not confirmed their e-mail yet (later they sign in with it).
    if (a.kind === "ai") return json({ error: "Only the owner sends a Host's link, in the console (Your team)." }, 403);
    if (a.kind !== "master" || !a.org) return deny(a);
    const lb = await body(req);
    const lid = typeof lb?.id === "string" && /^[0-9a-f]{10}$/.test(lb.id) ? lb.id : "";
    if (!lid) return json({ error: "Pick a Host from the list." }, 400);
    const hr = await env.DB.prepare("SELECT hash, label, email_sealed, pii FROM organizer_key WHERE org=? AND substr(hash,1,10)=? AND kind='host' AND revoked=0 AND expires_ms IS NULL AND (host_id IS NULL OR host_id=hash)").bind(a.org, lid).first<{ hash: string; label: string | null; email_sealed: string | null; pii: string | null }>();
    if (!hr) return json({ error: "That person is not on your team." }, 404);
    const hst = await hostStateRow(env.DB, hr.hash);
    if (hst?.verified_ms) return json({ error: "This Host has already finished setup and signs in with their e-mail. If they cannot get in, retire them and add them again.", code: "host-active" }, 409);
    if (!(await spend(env, now, 4))) return BUSY();
    const nk = "cth_" + randHex(24), nh = await sha("key|" + nk);
    await env.DB.batch([
      env.DB.prepare("UPDATE organizer_key SET hash=?, host_id=?, created_ms=? WHERE hash=?").bind(nh, nh, now, hr.hash),
      env.DB.prepare("INSERT INTO host_state(host_id,org,link_exp_ms,mobile_ok) VALUES(?,?,?,?) ON CONFLICT(host_id) DO NOTHING").bind(hr.hash, a.org, now + HOST_LINK_TTL_MS, hr.pii ? 1 : 0),
      env.DB.prepare("UPDATE host_state SET host_id=?, link_exp_ms=?, spent=0, pend_hash=NULL, pend_sealed=NULL WHERE host_id=?").bind(nh, now + HOST_LINK_TTL_MS, hr.hash),
      env.DB.prepare("UPDATE helpdesk_link SET host_hash=? WHERE host_hash=?").bind(nh, hr.hash),
    ]);
    const lGame = await ownGameId(env, a.org, lb?.e);
    const lOrigin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, lLink = `${lOrigin}/zc.html?k=${nk}${lGame ? "&e=" + encodeURIComponent(lGame) : ""}`;
    const lEmail = await openText(env as any, hr.email_sealed), lWho = await openPii(env as any, hr.pii);
    let lMailed = false;
    if (lEmail) { const m = hostLinkMail(lOrigin, nk, hr.label ?? "", lGame); lMailed = await sendMail(env as PayEnv, env.DB, lEmail, m.subject, m.text, now, { html: m.html, secret: true }); }
    return json({ ok: true, link: lLink, hostKey: nk, id: nh.slice(0, 10), label: hr.label ?? "", emailed: lMailed, expiresMs: now + HOST_LINK_TTL_MS, ...(lWho?.phone ? { mobileMasked: maskMobile(lWho.phone), waLink: waLinkFor(lWho.phone, hr.label ?? "", lLink) } : {}) });
  }
  if (req.method === "GET" && p === "/api/org/team") { // who is on the team (never the keys): the Organizer, their AI and a Host may look; a Co-host may not. ?e=<game> lists that game's Co-hosts. Host e-mails only for the Organizer and Hosts.
    if ((a.kind !== "master" && a.kind !== "ai" && a.kind !== "host") || !a.org) return deny(a);
    const forGame = url.searchParams.get("e");
    const rows = (await env.DB.prepare("SELECT hash, kind, label, created_ms, email_sealed, eid, pii, created_by FROM organizer_key WHERE org=? AND revoked=0 AND expires_ms IS NULL AND kind IN ('host','cohost') AND (host_id IS NULL OR host_id=hash) ORDER BY created_ms").bind(a.org).all<{ hash: string; kind: string; label: string | null; created_ms: number; email_sealed: string | null; eid: string | null; pii: string | null; created_by: string | null }>()).results ?? [];
    const cohosts = [];
    for (const r of rows.filter((x) => x.kind === "cohost" && (!forGame || x.eid === forGame))) {
      const who = a.kind === "ai" ? null : await openPii(env as any, r.pii); // an AI never sees a mobile number
      cohosts.push({ id: r.hash.slice(0, 10), label: r.label ?? "", createdMs: r.created_ms, eid: r.eid, ...(who ? { phoneMasked: "******" + who.phone.slice(-4) } : {}), brought: await broughtBy(env, a.org, r.hash.slice(0, 7)) });
    }
    const hosts = [];
    for (const r of rows.filter((x) => x.kind === "host")) {
      const hst = await hostStateRow(env.DB, r.hash), emailOk = !!hst?.verified_ms, mobileOk = !!hst?.mobile_ok || !!r.pii;
      const setup = emailOk && mobileOk ? "ready" : emailOk ? "needs-mobile" : hst && !hst.spent && now > hst.link_exp_ms ? "link-expired" : "waiting-for-host"; // what the Organizer sees next to a Host: ready, or why not (a new link can be sent for the last two)
      hosts.push({ id: r.hash.slice(0, 10), label: r.label ?? "", createdMs: r.created_ms, ...(r.created_by === "d" ? { helpDesk: true } : {}), setup, emailConfirmed: emailOk, hasMobile: mobileOk, ...(hst && !emailOk ? { linkExpiresMs: hst.link_exp_ms } : {}), ...(a.kind !== "ai" && r.email_sealed ? { email: await openText(env as any, r.email_sealed) } : {}) });
    }
    return json({ maxHosts: MAX_HOSTS, hosts, cohosts });
  }
  if (req.method === "POST" && p === "/api/org/cohost") { // the Organizer or a Host adds a Co-host for ONE game: a name and a mobile number (no e-mail). The key invites people with an own link and pays, nothing else. No limit.
    if ((a.kind !== "master" && a.kind !== "host") || !a.org) return a.kind === "ai" ? json({ error: "A Co-host needs a name and a mobile number. Only the owner enters those, in the console." }, 403) : deny(a);
    const cb = await body(req);
    const cName = cleanLabel(cb?.label), cDigits = String(cb?.phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
    if (cName.length < 2) return json({ error: "Please give the Co-host's name." }, 400);
    if (cDigits.length < (/^\s*(\+|00)/.test(String(cb?.phone ?? "")) ? 8 : 10) || cDigits.length > 15) return json({ error: "Please give a valid mobile number for the Co-host." }, 400);
    const cEid = typeof cb?.e === "string" ? cb.e : typeof cb?.eid === "string" ? cb.eid : "";
    const cg = ID.test(cEid) ? await env.DB.prepare("SELECT id, org, cancelled_ms FROM engagement WHERE id=?").bind(cEid).first<{ id: string; org: string | null; cancelled_ms: number | null }>() : null;
    if (!cg || cg.org !== a.org) return json({ error: "Choose which game this Co-host is for." }, 400);
    if (cg.cancelled_ms) return json({ error: "That game was cancelled." }, 409);
    if (!(await spend(env, now, 2))) return BUSY();
    const key = "ctc_" + randHex(24), kh = await sha("key|" + key);
    await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test,label,eid,pii,created_by) VALUES(?,?,?,0,?,COALESCE((SELECT MAX(k2.is_test) FROM organizer_key k2 WHERE k2.org=?),0),?,?,?,?)").bind(kh, a.org, "cohost", now, a.org, cName, cEid, await sealPii(env, { phone: cDigits, name: cName }), a.kind === "host" ? "h:" + (a.hid ?? (await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))).slice(0, 7)).slice(0, 7) : "o").run(); // name in the label, mobile sealed; both erased with the game's participant data
    const cOrigin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin;
    return json({ ok: true, cohostKey: key, link: cEid ? `${cOrigin}/zc.html?e=${encodeURIComponent(cEid)}#cohost=${key}` : `${cOrigin}/zc.html?k=${key}`, id: kh.slice(0, 10), label: cName, eid: cEid, phoneMasked: "******" + cDigits.slice(-4) });
  }
  if (req.method === "POST" && p === "/api/org/team/retire") { // the Organizer retires Hosts or Co-hosts; a Host retires Co-hosts only. The key stops at once; a Co-host's name and mobile are auto-deleted.
    if ((a.kind !== "master" && a.kind !== "host") || !a.org) return deny(a);
    const b = await body(req);
    const id = typeof b?.id === "string" && /^[0-9a-f]{10}$/.test(b.id) ? b.id : "";
    if (!id) return json({ error: "Pick a person from the list." }, 400);
    const row = await env.DB.prepare("SELECT hash, kind FROM organizer_key WHERE org=? AND substr(hash,1,10)=? AND revoked=0 AND kind IN ('host','cohost')").bind(a.org, id).first<{ hash: string; kind: string }>();
    if (!row) return json({ error: "That person is not on your team." }, 404);
    if (row.kind === "host" && a.kind !== "master") return deny(a);
    const me = await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")));
    if (row.hash === me) return json({ error: "That is the key you are using right now." }, 409);
    if (row.kind === "host") await retireHost(env.DB, row.hash); // the identity row, every device key and the e-mail sign-in
    else await env.DB.prepare("UPDATE organizer_key SET revoked=1, pii=NULL, email_sealed=NULL WHERE hash=?").bind(row.hash).run();
    return json({ ok: true, revoked: 1 });
  }
  if (req.method === "GET" && p === "/api/org/ai/audit") { // the organizer sees every call their external AI made; we can see all (the AI may read its own trail)
    if (a.kind !== "master" && a.kind !== "ai" && !a.plat) return deny(a);
    return listAiAudit(env.DB, a.plat ? null : a.org, json);
  }
  { // OWNER ONLY (platform key, never through an AI work link): the internal audit log. No organizer, co-host, participant or AI route reads it. Every use is written to the access log.
    const om = p.match(/^\/api\/owner\/audit\/(access|(sys|org:[0-9a-f]{16}|[A-Za-z0-9_-]{4,40}))(?:\/(verify|analyze|hold))?$/);
    if (om) {
      const what = om[1] === "access" ? "access" : om[3] ?? "download", chain = om[2] ?? "", ownerOk = a.plat && req.headers.get("x-ct-link") !== "1";
      if (!ownerOk) { await logAccess(env.DB, now, "denied:" + what, chain || null, null, 0, false, a.kind ?? "anonymous"); return json({ error: "Not found" }, 404); }
      const aenv = env as AuditEnv;
      if (what === "access") { const r = await env.DB.prepare("SELECT at_ms, action, eid, fmt, row_count, ok, note FROM audit_access ORDER BY id DESC LIMIT 500").all<any>(); await logAccess(env.DB, now, "read-access-log", null, null, (r.results ?? []).length); return json({ access: r.results ?? [] }); }
      if (what === "verify" && req.method === "GET") { const v = await verifyChain(env.DB, chain); await logAccess(env.DB, now, "verify", chain, null, v.rows, v.ok); return json(v); }
      if (what === "analyze" && req.method === "POST") { const out = await analyzeChain(aenv, chain); await logAccess(env.DB, now, "analyze", chain, out.summarizedBy, out.aggregate.rows); return json(out); }
      if (what === "hold" && req.method === "POST") { const b = await body(req); await setHold(env.DB, chain, b?.on === true, now, typeof b?.note === "string" ? b.note : null); await logAccess(env.DB, now, b?.on === true ? "hold-on" : "hold-off", chain, null, 0); return json({ ok: true, held: b?.on === true }); }
      if (what === "download" && req.method === "GET") {
        const fmt = url.searchParams.get("format") === "csv" ? "csv" : "json", limit = Math.min(5000, Math.max(1, Number(url.searchParams.get("limit")) || 5000)), offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
        const rows = await loadRows(aenv, chain, limit, offset);
        await logAccess(env.DB, now, "download", chain, fmt, rows.length);
        return fmt === "csv" ? new Response(toCsv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename="audit-${chain.replace(/[^A-Za-z0-9_-]/g, "_")}.csv"` } }) : json({ chain, rows });
      }
      return json({ error: "Not found" }, 404);
    }
  }
  if (req.method === "POST" && p === "/api/org/close") { // "Close my organizer account": only the organizer's own sign-in key, never an AI key. Deletes the account and every engagement; payment and invoice records stay because the law requires them.
    if (a.kind !== "master" || !a.org) return deny(a);
    const b = await body(req);
    if (b?.confirm !== true) return json({ error: "Please confirm in your console." }, 400);
    const engs = (await env.DB.prepare("SELECT * FROM engagement WHERE org=?").bind(a.org).all<any>()).results ?? [];
    for (const g of engs) if (now >= roundMs(g.start_round) && now < (await endBoundMs(env as any, g))) return json({ error: "A game is running. Close the account after it ends." }, 409);
    for (const g of engs) if (await isHeld(env.DB, g.id)) return json({ error: "One of your games is on hold for legal reasons, so your account was not closed. Nothing has been deleted. Please use the Contact page.", code: "legal-hold" }, 423); // legal hold: delete nothing at all
    for (const g of engs) if (await reportStillOwed(env, g, roundMs(g.start_round), now)) return json({ error: REPORT_NOT_SENT_CLOSE, code: "report-not-sent" }, 409);
    if (!(await spend(env, now, 8 + engs.length * 4))) return BUSY();
    const forfeited = (await activeCreditSummary(env.DB, a.org, now)).activeTotalInr; // closing the account ends its credit (no refunds); the credit records stay with the payment and invoice records
    for (const g of engs) await eraseEverything(env as any, g.id);
    const keys = (await env.DB.prepare("SELECT hash FROM organizer_key WHERE org=?").bind(a.org).all<{ hash: string }>()).results ?? [];
    for (const k of keys) await env.DB.prepare("DELETE FROM kv WHERE k=? OR k=?").bind(`seen/${k.hash.slice(0, 10)}`, `alert/${k.hash.slice(0, 10)}`).run();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM kv WHERE k=? OR k=?").bind(`orgmail/${a.org}`, `aikey/${a.org}`), env.DB.prepare("DELETE FROM organizer_email WHERE org=?").bind(a.org),
      env.DB.prepare("DELETE FROM organizer_terms WHERE org=?").bind(a.org), env.DB.prepare("DELETE FROM consent_log WHERE subject=? AND kind IN ('K1','K2','K5','K6')").bind(a.org), env.DB.prepare("DELETE FROM ai_audit WHERE org=?").bind(a.org), env.DB.prepare("DELETE FROM audit_log WHERE chain=?").bind("org:" + a.org), env.DB.prepare("DELETE FROM organizer_key WHERE org=?").bind(a.org),
      ...helpdeskCloseStatements(env.DB, a.org), env.DB.prepare("DELETE FROM host_state WHERE org=?").bind(a.org), env.DB.prepare("DELETE FROM host_login WHERE org=?").bind(a.org), env.DB.prepare("DELETE FROM paylink WHERE org=?").bind(a.org),
    ]);
    return json({ ok: true, closed: true, engagementsDeleted: engs.length, creditForfeitedInr: forfeited });
  }
  if (req.method === "POST" && p === "/api/org/ai/revoke") {
    if (a.kind !== "master" || !a.org) return deny(a);
    if (!(await spend(env, now))) return BUSY();
    const r = await env.DB.prepare("UPDATE organizer_key SET revoked=1 WHERE org=? AND kind='ai' AND revoked=0 AND COALESCE(created_by,'')<>'d'").bind(a.org).run();
    await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`aikey/${a.org}`).run();
    return json({ ok: true, revoked: r.meta?.changes ?? 0 });
  }

  /* ---- signed pause / resume / extend / stop: the signature is the authorisation, the Worker just stores and serves one small file ---- */
  const cm = p.match(/^\/api\/z\/([A-Za-z0-9_-]{3,40})\/control(\/key|\/request|\/request\/clear)?$/);
  if (cm) {
    const [, cid, sub] = cm;
    if (sub && a.kind === "host" && req.headers.get("x-ct-link") === "1") return deny(a); // a Host's narrow work link may read the pause file but cannot register keys or file pause / stop / erase requests
    const kv = d1kv(env);
    if (!sub && req.method === "GET") return sharedRead(req, 1, async () => { // the pause file every phone asks for every few seconds: one answer per place per second is shared by all of them (far fewer database reads); a pause reaches phones at most a second later
      const f0 = await readPublished(kv, cid!);
      const ge = await env.DB.prepare("SELECT id, pack, start_round, call_seconds, tickets, config, cancelled_ms, unplayed_ms FROM engagement WHERE id=?").bind(cid).first<{ id: string; pack: number | null; start_round: number; call_seconds: number; tickets: number; config: string | null; cancelled_ms: number | null; unplayed_ms: number | null }>();
      const holds = f0 ? await claimHolds(env, cid!, now) : []; /* claim holds ride in the file phones already poll */ const f = f0 && ge ? { ...f0, live: liveOf(ge, cfgOf(ge)), by: await readBy(env.DB, cid!), ...(holds.length ? { holds } : {}) } : f0;
      if (ge?.cancelled_ms) return new Response(JSON.stringify({ ...(f ?? {}), cancelled: true }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3" } }); // phones and the big screen: "This game was cancelled by the organizer"
      if (ge?.unplayed_ms) return new Response(JSON.stringify({ ...(f ?? {}), didNotStart: true }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3" } }); // "This game did not start. Your details have been auto-deleted."
      if (ge && ge.pack === 0 && roundMs(ge.start_round) - LOCK_LEAD_MS <= now && (await isPublished(env, ge))) // published, unpaid, start time reached: phones hold, nothing is shown
        return new Response(JSON.stringify({ ...(f ?? {}), locked: true }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3" } });
      if (f) { // the organizer's latest message rides along with the pause file phones already ask for, so it costs no extra requests
        const an = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`ann/${cid}`).first<{ v: string }>();
        if (an) { const x = JSON.parse(an.v); return new Response(JSON.stringify({ ...f, ann: { id: x.id, text: x.text } }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3" } }); }
      }
      return f ? new Response(JSON.stringify(f), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3" } }) : json({ registered: false }, 404);
    });
    if (!sub && req.method === "POST") {
      const b = await body(req);
      if (!b) return json({ error: "Bad message." }, 400);
      const ge = await env.DB.prepare("SELECT tickets, config, start_round FROM engagement WHERE id=?").bind(cid).first<{ tickets: number; config: string | null; start_round: number }>();
      if (b.message?.action === "go" && ge && now < roundMs(ge.start_round) - 3000) return json({ error: NOT_BEFORE_MSG }, 422); // Start is never possible before the scheduled time, whatever the sender's own clock says
      const r = await publishControl(kv, cid!, b.message, ge ? hostGameOf(cfgOf(ge), ge.start_round) : undefined, roundOfMs(now)); // (the store's own clock: a message may only name a round that has not begun) // a Host's "next" press is checked against this game's breaks and rounds; a Start against the scheduled time
      if (r.ok && !(r as any).duplicate && ["go", "pause", "resume", "extend", "stop"].includes(b.message?.action)) { // who pressed Start / Pause / Resume / End, and when: the plain list the Organizer and the Host read, and the "paused by" line everybody sees (the signature says which key it was)
        const pf = await readPublished(kv, cid!);
        const org = !!(pf && b.message.sig && (await verifyControlSig(pf.pubKey, b.message)));
        await recordBy(env.DB, cid!, Number(b.message.seq), org ? "Organizer" : "Host");
        await logChanges(env.DB, cid!, now, org ? "The Organizer" : "A Host", [({ go: "Start was pressed", pause: "The game was paused", resume: "The game was resumed", extend: "The pause was made longer", stop: "The game was ended" } as Record<string, string>)[b.message.action]!]);
      }
      // The write guard is charged only for a message that was ACCEPTED (its signature held): anyone can post garbage here, and charging first let a script use up the day's budget and make every join answer "very busy". A pause or stop also still works on a day the budget is spent.
      if (r.ok && !(r as any).duplicate) { await spend(env, now); await mirrorControl(env, cid!); }
      return r.ok ? json(r) : json({ error: r.error }, r.status);
    }
    const ce = await env.DB.prepare("SELECT id, org, cap, start_round, tickets, config FROM engagement WHERE id=?").bind(cid).first<{ id: string; org: string | null; cap: number; start_round: number; tickets: number; config: string | null }>();
    if (!ce) return json({ error: "No such game." }, 404);
    if (sub === "/key" && req.method === "PUT") { // only the organizer's own console registers the key that signs pauses
      if (!can(a, ce, true)) return deny(a);
      const b = await body(req);
      if (!b || typeof b.publicKey !== "string") return json({ error: "Bad key." }, 400);
      if (!(await spend(env, now))) return BUSY();
      const big = safetyForCap(ce.cap) === null && cfgOf(ce).startMode === "manual" ? startSafetyForCap(ce.cap) : null; // a big game that presses Start: its own, slower profile with a longer Start lead and no pause
      const safety = big ? big.safety : safetyForCap(ce.cap, b.profile === "fast");
      if (!safety) return json({ error: `Pause is available for games of up to ${PAUSE_MAX_PARTICIPANTS.toLocaleString("en-IN")} participants. Larger ones run without it, which keeps every phone's traffic off the hosting plan's daily allowance.` }, 409);
      if ((a.kind === "host" || a.kind === "master") && (await readPublished(kv, cid!))) { // the organizer's key is already there: a Host's own browser, or the organizer's own second browser or phone (signed in with the same e-mail code), adds its key beside it, so they can pause, end and press "Next number" too
        const h = await addHostKey(kv, cid!, b.publicKey);
        if (h.ok && h.added) await mirrorControl(env, cid!);
        return h.ok ? json({ ok: true, host: true }) : json({ error: h.error }, 409);
      }
      const r = await registerKey(kv, cid!, b.publicKey, safety, 600, { startOnly: !!big });
      if (r.ok) await mirrorControl(env, cid!);
      return r.ok ? json({ ok: true }) : json({ error: r.error }, 409);
    }
    if (sub === "/request" && req.method === "POST") { // the AI (or organizer) asks; the organizer's browser approves by signing
      if (!can(a, ce)) return deny(a);
      const b = await body(req);
      if (!b || !["pause", "resume", "stop", "erase"].includes(b.action)) return json({ error: "Ask for pause, resume, stop or delete." }, 400);
      if (!(await spend(env, now))) return BUSY();
      if (b.action === "erase") { // the AI may ASK to delete all participant data; only the organizer's own confirmation in their console does it
        await nudge(env, cid!, `delreq-${day(now)}`, now, `Your AI assistant asked to delete all participant data: game ${cid}`, `Your AI assistant asked to delete all participant data for ${cid}. Nothing is deleted yet.\n\nTo confirm, press Confirm in your console: ${(env as PayEnv).PUBLIC_ORIGIN ?? ""}/zc.html?e=${cid}\n\nNot you? Press Dismiss.`);
        await env.DB.prepare("INSERT INTO ctl_request(eid,action,note,at_ms,open) SELECT ?,?,?,?,1 WHERE NOT EXISTS (SELECT 1 FROM ctl_request WHERE eid=? AND action=? AND open=1)").bind(cid, "erase", typeof b.note === "string" ? b.note.replace(/[<>`]/g, "").slice(0, 200) : null, now, cid, "erase").run(); // one open request per kind: asking twice (a retry after a busy answer) is the same single request
        return json({ ok: true, message: "Nothing has been deleted yet. The organizer has been asked and must confirm in their console (they were also e-mailed). Tell them to open the console and press Confirm." });
      }
      await env.DB.prepare("INSERT INTO ctl_request(eid,action,note,at_ms,open) SELECT ?,?,?,?,1 WHERE NOT EXISTS (SELECT 1 FROM ctl_request WHERE eid=? AND action=? AND open=1)").bind(cid, b.action, typeof b.note === "string" ? b.note.replace(/[<>`]/g, "").slice(0, 200) : null, now, cid, b.action).run();
      return json({ ok: true, message: "The organizer has been asked and must approve it in their console." });
    }
    if (sub === "/request" && req.method === "GET") {
      if (!can(a, ce)) return deny(a);
      const r = await env.DB.prepare("SELECT id, action, note, at_ms FROM ctl_request WHERE eid=? AND open=1 ORDER BY id").bind(cid).all<any>();
      return json({ requests: r.results ?? [] });
    }
    if (sub === "/request/clear" && req.method === "POST") {
      if (!can(a, ce, true)) return deny(a);
      await env.DB.prepare("UPDATE ctl_request SET open=0 WHERE eid=?").bind(cid).run();
      return json({ ok: true });
    }
    return json({ error: "Not found" }, 404);
  }

  /* ---- suggestions: one shared board for every organizer's AI; we (platform) decide what to build ---- */
  if (p === "/api/z/suggestions" || /^\/api\/z\/suggestions\/\d{1,9}\/(vote|status)$/.test(p)) {
    const KINDS = ["feature", "improvement", "report", "bug", "other"], STATUSES = ["new", "under_review", "planned", "shipped", "declined"];
    if (!a.plat && !a.org) return deny(a);
    if (req.method === "GET" && p === "/api/z/suggestions") {
      const st = url.searchParams.get("status");
      const q = st && STATUSES.includes(st) ? env.DB.prepare("SELECT id, kind, title, body, status, note, votes, created_ms, org FROM suggestion WHERE status=? ORDER BY votes DESC, id DESC LIMIT 200").bind(st) : env.DB.prepare("SELECT id, kind, title, body, status, note, votes, created_ms, org FROM suggestion ORDER BY votes DESC, id DESC LIMIT 200");
      const rows = (await q.all<any>()).results ?? [];
      const mine = a.org ? new Set(((await env.DB.prepare("SELECT sid FROM suggestion_vote WHERE org=?").bind(a.org).all<any>()).results ?? []).map((r: any) => r.sid)) : new Set();
      return json({ suggestions: rows.map((r: any) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, status: r.status, note: r.note, votes: r.votes, created_ms: r.created_ms, yours: !!a.org && r.org === a.org, youSupported: mine.has(r.id), ...(a.plat ? { org: r.org } : {}) })) }); // authors are never shown to other organizers
    }
    if (req.method === "POST" && p === "/api/z/suggestions") {
      if (!a.org) return deny(a); // platform has its own tools; this is for organizers and their AI
      const b = await body(req, 8192);
      const title = typeof b?.title === "string" ? b.title.replace(/[<>`]/g, "").trim() : "";
      const text = typeof b?.body === "string" ? b.body.replace(/[<>`]/g, "").trim() : "";
      if (!b || !KINDS.includes(b.kind) || title.length < 4 || title.length > 120 || text.length < 10 || text.length > 2000) return json({ error: "Give a kind (feature, improvement, report, bug or other), a short title (4 to 120 characters) and a description (10 to 2000 characters)." }, 400);
      if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(title + " " + text) || /(?:\d[\s-]?){10,}/.test(title + " " + text)) return json({ error: "Please do not include e-mail addresses or phone numbers, or anything about specific people. Describe the need in general terms." }, 400);
      const today = (await env.DB.prepare("SELECT COUNT(*) AS c FROM suggestion WHERE org=? AND created_ms>?").bind(a.org, now - 86_400_000).first<{ c: number }>())?.c ?? 0;
      if (today >= 20) return json({ error: "That is plenty for today. Please try again tomorrow." }, 429);
      const th = await sha("title|" + title.toLowerCase().replace(/\s+/g, " "));
      const dup = await env.DB.prepare("SELECT id FROM suggestion WHERE org=? AND title_hash=?").bind(a.org, th).first<{ id: number }>();
      if (dup) return json({ ok: true, id: dup.id, duplicate: true });
      if (!(await spend(env, now, 2))) return BUSY();
      const r = await env.DB.prepare("INSERT INTO suggestion(org,kind,title,body,status,votes,created_ms,title_hash) VALUES(?,?,?,?, 'new', 1, ?, ?)").bind(a.org, b.kind, title, text, now, th).run();
      const id = (await env.DB.prepare("SELECT id FROM suggestion WHERE org=? AND title_hash=?").bind(a.org, th).first<{ id: number }>())!.id;
      await env.DB.prepare("INSERT OR IGNORE INTO suggestion_vote(sid,org) VALUES(?,?)").bind(id, a.org).run();
      return json({ ok: true, id, stored: r.meta?.changes ?? 0 });
    }
    const sm = p.match(/^\/api\/z\/suggestions\/(\d+)\/(vote|status)$/);
    if (sm && req.method === "POST") {
      const sid = Number(sm[1]);
      const row = await env.DB.prepare("SELECT id FROM suggestion WHERE id=?").bind(sid).first();
      if (!row) return json({ error: "No such suggestion." }, 404);
      if (sm[2] === "vote") {
        if (!a.org) return deny(a);
        if (!(await spend(env, now, 2))) return BUSY();
        const r = await env.DB.prepare("INSERT OR IGNORE INTO suggestion_vote(sid,org) VALUES(?,?)").bind(sid, a.org).run();
        if (r.meta?.changes) await env.DB.prepare("UPDATE suggestion SET votes=votes+1 WHERE id=?").bind(sid).run();
        return json({ ok: true, counted: !!r.meta?.changes });
      }
      if (!a.plat) return deny(a); // only we decide status
      const b = await body(req);
      if (!b || !STATUSES.includes(b.status)) return json({ error: "Pick a status." }, 400);
      await env.DB.prepare("UPDATE suggestion SET status=?, note=? WHERE id=?").bind(b.status, typeof b.note === "string" ? b.note.replace(/[<>`]/g, "").slice(0, 300) : null, sid).run();
      return json({ ok: true });
    }
    return json({ error: "Not found" }, 404);
  }

  /* ---- engagements ---- */
  if (req.method === "POST" && p === "/api/z") {
    if (!a.plat && !a.org) return deny(a);
    if (a.kind === "host") return deny(a);
    const b = await body(req, BRAND_BODY_MAX); // room for a brand logo (30 KB picture = about 40 KB of text)
    if (b && Number.isInteger(b.callSeconds) && !GAPS.includes(b.callSeconds)) return json({ error: GAP_MSG }, 400);
    if (b && b.callMode === "host" && (b.callSeconds === undefined || b.callSeconds === null)) b.callSeconds = 12; // a Host presses for each number: no gap is chosen; the stored 12 is never used for the pace
    if (b && only12(env) && b.callMode !== "host") { if (b.callSeconds === undefined || b.callSeconds === null) b.callSeconds = 12; if (b.callSeconds !== 12) return json({ error: ONLY_12S_MSG }, 400); }
    if (!b) return json({ error: "Check the details and try again." }, 400);
    if (!ID.test(b.id ?? "")) return json({ error: "The game code can use letters, numbers, - and _ only (4 to 40 characters)." }, 400);
    if (!Number.isInteger(b.startRound)) return json({ error: "Pick the day and time the game starts." }, 400);
    if (roundMs(b.startRound) <= now) return json({ error: "The start time must be in the future. Pick a later day and time.", code: "start-in-past" }, 400); // 11 Dec 2026 owner rule: a game cannot start in the past (its numbers would already be public)
    if (!Number.isInteger(b.callSeconds) || b.callSeconds % 3 || b.callSeconds < 6) return json({ error: GAP_MSG }, 400);
    if (!Number.isInteger(b.cap) || b.cap < 1 || b.cap > 100000) return json({ error: "Please enter the number of people as a whole number from 1 up." }, 400);
    if (b.whoCanJoin !== undefined && b.whoCanJoin !== "list" && b.whoCanJoin !== "anyone") return json({ error: "Who can join: choose \"list\" (only people on a list) or \"anyone\" (anyone with the link)." }, 400);
    let createCap = now + MAX_AHEAD_MS; // with a pack already bought (an entitlement) the engagement is paid for by the organizer: up to 365 days from that payment
    if (!a.plat && a.org) { const en = await env.DB.prepare("SELECT id FROM entitlement WHERE org=? AND eid IS NULL AND pack>=? ORDER BY pack, created_ms LIMIT 1").bind(a.org, b.cap).first<{ id: string }>(); const end = en ? await entitlementWindowEndMs(env.DB, en.id) : null; if (end) createCap = end - 1; }
    if (roundMs(b.startRound) > createCap) return json({ error: createCap > now + MAX_AHEAD_MS ? AFTER_PAID_WINDOW(createCap + 1) : TOO_FAR, code: createCap > now + MAX_AHEAD_MS ? "after-paid-window" : "too-far" }, 400);
    const vc = validateCfg({ tickets: b.tickets, ties: b.ties, rewards: b.rewards, breaks: b.breaks, rounds: b.rounds, opening: b.opening, closing: b.closing, name: b.name, brand: b.brand, demo: b.demo, verify: b.verify === undefined ? NEW_GAME_VERIFY : b.verify, employeesOnly: b.employeesOnly, idKind: b.idKind, prizePlan: b.prizePlan, callMode: b.callMode, startMode: b.startMode, afterPrizes: b.afterPrizes, claimWindow: b.claimWindow }); // REG-S0315 / D-25 (WO-11, 1.17.20): a new game that does not say how people get in is an ID game. Older games keep what they stored.
    if (!vc.ok) return json({ error: vc.error }, 400);
    { const pr = prizesRefusal({ created_ms: now }, b, vc.cfg.rewards); if (pr) return json({ error: pr, code: "prizes-old-game" }, 409); }
    if (prizesOn({ created_ms: now })) vc.cfg.rewards = earlyFiveOnTicketOne(vc.cfg.rewards, vc.cfg.tickets); // REG-S1437 // G-1: the same gate as the settings route
    if (vc.cfg.demo && b.cap > DEMO_CAP) return json({ error: DEMO_CAP_MSG, code: "demo-cap" }, 400); // a demo game is small; a bigger one is a real game
    if (vc.cfg.demo && !a.plat && a.org && !(await env.DB.prepare("SELECT 1 AS x FROM engagement WHERE id=?").bind(b.id).first())) { const made = (await env.DB.prepare("SELECT COUNT(*) AS c FROM engagement WHERE org=? AND created_ms>? AND config LIKE ?").bind(a.org, now - 86_400_000, '%"demo":true%').first<{ c: number }>())?.c ?? 0; if (made >= 3) return json({ error: "Three demo games a day is the most. Please try again tomorrow, or make this a real game.", code: "demo-day" }, 429); } // rule 88: at most 3 demo games per Organizer in 24 hours
    { const big = modeTooBig(vc.cfg, b.cap); if (big) return json({ error: big, code: "manual-limit" }, 409); }
    if (addsUnlucky(vc.cfg.rewards)) return json({ error: UNLUCKY_GONE_MSG, code: "unlucky-gone" }, 400); // REG-S1437
    const have = await env.DB.prepare("SELECT org FROM engagement WHERE id=?").bind(b.id).first<{ org: string | null }>();
    // 28 Dec 2026: a new real game is by invitation and ID only. Demo games and games from a demo link are exempt.
    const invited = !have && owner28On({ created_ms: now }) && !vc.cfg.demo && !(await demoPassGame(env.DB, a.org, b.id));
    if (invited) { const no = inviteOnlyError(b); if (no) return json(no, 400); vc.cfg.verify = "id"; }
    if (have) return json({ ok: true, existed: true }); // creating twice never overwrites (and never reveals whose it is)
    // an organizer needs a purchased engagement (entitlement) big enough for the limit they ask for; we (platform) do not. A demo game never uses up a bought pack.
    if (!a.plat && !vc.cfg.demo && a.org) { try { await ownerTestGrant(env, a.org, b.cap, now, runnerOk(env, req)); } catch { /* no grant: the game is a draft as for everybody */ } }
    const ent = a.plat || vc.cfg.demo ? null : await env.DB.prepare("SELECT id, pack FROM entitlement WHERE org=? AND eid IS NULL AND pack>=? ORDER BY pack, created_ms LIMIT 1").bind(a.org, b.cap).first<{ id: string; pack: number }>();
    // no payment is needed to BUILD an engagement: without a purchased pack it is saved as a draft (pack 0) that participants cannot see or join;
    // payment is asked only when the organizer publishes it (POST /api/z/:id/publish)
    const draft = !a.plat && !ent;
    if (draft) {
      const n = (await env.DB.prepare("SELECT COUNT(*) AS c FROM engagement e WHERE e.org=? AND e.pack=0 AND NOT EXISTS (SELECT 1 FROM kv WHERE k='pub/' || e.id)").bind(a.org).first<{ c: number }>())?.c ?? 0;
      if (n >= MAX_DRAFTS) return json({ error: `You have ${MAX_DRAFTS} unpublished drafts. Publish one, or delete one you do not need (open Your games, then press Delete next to it). An unpublished draft is also forgotten after ${DRAFT_DAYS} days.` }, 409);
    }
    if (!(await spend(env, now, 2))) return BUSY();
    const isTestEng = (await testFlag(env)) === 1 || (await orgIsTest(env, a.org)) ? 1 : 0; // made in TEST mode, or by a test account
    const mk = env.DB.prepare("INSERT OR IGNORE INTO engagement(id,start_round,call_seconds,cap,created_ms,org,closed,pack,tickets,config,is_test) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(b.id, b.startRound, b.callSeconds, b.cap, now, a.org, invited || b.whoCanJoin === "list" || (b.whoCanJoin === undefined && b.closed) || vc.cfg.employeesOnly ? 1 : 0, draft ? 0 : ent?.pack ?? b.cap, vc.cfg.tickets, cfgJson(vc.cfg), isTestEng); // the console sends whoCanJoin "list"; the API default stays "anyone"
    // the game and the link to the pack it uses are written in ONE all-or-nothing step (13 Nov 2026 audit): a hiccup between two separate writes left a game with its pack unlinked, and a repeat then answered "existed".
    await env.DB.batch([mk, ...(ent ? [env.DB.prepare("UPDATE entitlement SET eid=? WHERE id=? AND eid IS NULL").bind(b.id, ent.id)] : [])]);
    if (a.kind === "ai" && a.org) try { await noteHelperGame(env.DB, req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""), a.org, b.id, now); } catch { /* attribution only: a hiccup here must not turn a created game into "existed" on a repeat */ } // a game made with a Help Desk helper's key is recorded as theirs
    return json({ ok: true, draft, ...(vc.cfg.demo ? { demo: true } : {}), openUrl: `${(env as PayEnv).PUBLIC_ORIGIN ?? ""}/zc.html?e=${b.id}` });
  }
  if (req.method === "GET" && p === "/api/history") {
    if (!a.plat && !a.org) return deny(a);
    const q = a.plat
      ? env.DB.prepare("SELECT e.id, e.created_ms, e.start_round, e.call_seconds, e.closed, (e.pack=0) AS draft, (e.pack=0 AND e.unplayed_ms IS NULL AND NOT EXISTS (SELECT 1 FROM kv WHERE k='pub/'||e.id)) AS deletable, (SELECT COUNT(*) FROM participant p WHERE p.eid=e.id) AS participants, CASE WHEN json_valid(e.config) THEN json_extract(e.config,'$.name') END AS name FROM engagement e WHERE e.is_test=? ORDER BY e.created_ms DESC LIMIT 50").bind(url.searchParams.get("mode") === "test" ? 1 : 0) // the owner's list shows real engagements unless the test ones are asked for
      : env.DB.prepare("SELECT e.id, e.created_ms, e.start_round, e.call_seconds, e.closed, (e.pack=0) AS draft, (e.pack=0 AND e.unplayed_ms IS NULL AND NOT EXISTS (SELECT 1 FROM kv WHERE k='pub/'||e.id)) AS deletable, (SELECT COUNT(*) FROM participant p WHERE p.eid=e.id) AS participants, CASE WHEN json_valid(e.config) THEN json_extract(e.config,'$.name') END AS name FROM engagement e WHERE e.org=? ORDER BY e.created_ms DESC LIMIT 50").bind(a.org);
    const r = await q.all<any>();
    const only = a.desk ? await deskGames(env.DB, a.hid!) : null; // Help Desk Hosts: their games
    return json({ engagements: (r.results ?? []).filter((x: any) => !only || only.includes(x.id)).map((x: any) => ({ ...x, startsAtIST: istTime(roundMs(x.start_round)) })), retentionDays: RETENTION_DAYS });
  }
  if (req.method === "POST" && p === "/api/inbound-email") { // the mail service forwards e-mail sent to our address; a deletion request counts only from the organizer's registered address
    if (!(env.INBOUND_SECRET ?? "").trim() || !sameSecret((req.headers.get("x-inbound-secret") ?? "").trim(), (env.INBOUND_SECRET ?? "").trim())) return deny(a);
    const b = await body(req, 200_000);
    const from = String(b?.from ?? "").toLowerCase().match(/[^\s<>"',;]+@[^\s<>"',;]+/)?.[0];
    const text = `${b?.subject ?? ""}\n${b?.text ?? ""}`;
    if (!from || !/\bdelete\b|\berase\b/i.test(text)) return json({ ok: true, action: "none" });
    // The sender field of an e-mail can be forged, so it is never enough: the first mail only makes us send a 6-digit code to the registered address; the deletion happens when a reply carrying that code arrives.
    const done: string[] = [], asked: string[] = [], held: string[] = []; const owed: string[] = [];
    const codes = [...new Set(text.match(/\b\d{6}\b/g) ?? [])].slice(0, 5);
    for (const tok of [...new Set(text.match(/[A-Za-z0-9_-]{4,40}/g) ?? [])].slice(0, 80)) {
      const c = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`contact/${tok}`).first<{ v: string }>();
      if (!c || normEmail(JSON.parse(c.v).email) !== from) continue;
      const registered = String(JSON.parse(c.v).email);
      const pend = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`delreq/${tok}`).first<{ v: string }>();
      const pv = pend ? JSON.parse(pend.v) : null;
      let confirmed = false;
      if (pv && pv.x > now) for (const cd of codes) if ((await sha(`delcode|${tok}|${cd}`)) === pv.c) confirmed = true;
      if (confirmed && (await isHeld(env.DB, tok))) { await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`delreq/${tok}`).run(); held.push(tok); continue; } // legal hold: delete nothing, tell the person
      if (confirmed) { const g = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(tok).first<any>(); if (await reportStillOwed(env, g, g ? roundMs(g.start_round) : 0, now)) { owed.push(tok); continue; } } // the report goes out before its data is deleted
      if (confirmed) { await erasePersonal(env, tok, now, "email"); await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`delreq/${tok}`).run(); done.push(tok); continue; }
      if (pv && pv.x > now && now - pv.t < 300_000) continue; // a code was sent a moment ago: do not send another
      const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900000));
      await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`delreq/${tok}`, JSON.stringify({ c: await sha(`delcode|${tok}|${code}`), x: now + 1_800_000, t: now })).run();
      await sendMail(env as PayEnv, env.DB, registered, `Confirm the deletion of participant data: ${tok}`, `A request was received to delete all participant data for ${tok}. Nothing is deleted yet.\n\nTo confirm, reply to the e-mail you sent with this code: ${code}\n\nIt works for 30 minutes. Not you? Ignore this e-mail.`, now);
      asked.push(tok);
    }
    if (done.length) await sendMail(env as PayEnv, env.DB, from, `Deleted: participant data of ${done.join(", ")}`, `Done. All participant data was deleted for: ${done.join(", ")}.\n\nThe winners record (ticket, prize, round, time) and winners' prize hand-over details are kept for up to 365 days. Your organizer details are also kept.`, now);
    if (held.length) await sendMail(env as PayEnv, env.DB, from, `On hold: participant data of ${held.join(", ")}`, `Your request to delete participant data for ${held.join(", ")} is on hold for legal reasons. Nothing has been deleted.\n\nPlease use the Contact page if you have a question.`, now);
    if (owed.length) await sendMail(env as PayEnv, env.DB, from, reportNotSentSubject(owed.join(", ")), reportNotSentBody(owed.join(", ")), now);
    return json({ ok: true, action: done.length ? "deleted" : held.length ? "on-hold" : owed.length ? "report-not-sent" : asked.length ? "confirm-sent" : "no-match", engagements: done, ...(held.length ? { onHold: held } : {}) });
  }
  if (req.method === "GET" && p === "/api/notices") { // our public news list: the same for everyone, nothing about the reader is stored or asked
    const raw = (await env.DB.prepare("SELECT v FROM kv WHERE k='notices'").first<{ v: string }>())?.v ?? "[]";
    return new Response(JSON.stringify({ notices: (JSON.parse(raw) as any[]).filter((n) => now - (n.at ?? 0) < 30 * 86_400_000).slice(-10) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } });
  }
  if (req.method === "POST" && p === "/api/notices") { // only we can publish news (platform key): up to 10 current items, each shown once per device
    if (!a.plat) return deny(a);
    const b = await body(req, 8192);
    const items = Array.isArray(b?.notices) ? b.notices : null;
    if (!items || items.length > 10 || items.some((n: any) => typeof n?.id !== "string" || !/^[A-Za-z0-9_-]{2,40}$/.test(n.id) || typeof n.title !== "string" || n.title.length < 1 || n.title.length > 80 || typeof n.body !== "string" || n.body.length > 200 || (n.url !== undefined && !(typeof n.url === "string" && /^\/[^\s]*$/.test(n.url)))))
      return json({ error: "Send up to 10 notices: {id, title (max 80), body (max 200), url (a path on this site, optional)}." }, 400);
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES('notices',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(items.map((n: any) => ({ id: n.id, title: n.title, body: n.body, ...(n.url ? { url: n.url } : {}), at: now })))).run();
    return json({ ok: true, count: items.length });
  }
  if (req.method === "POST" && p === "/api/lifecycle/tick") { // run every minute by the scheduled job: reports, deletions, reminders. Idempotent and bounded per call.
    const jobKey = req.headers.get("x-cron-key") ?? "";
    const jobSecret = (env.CRON_KEY ?? "").trim(); // a secret pasted in with a trailing line break still matches
    if (!a.plat && !(jobSecret.length >= 16 && sameSecret(jobKey.trim(), jobSecret))) return deny(a);
    return json({ ok: true, ...(await runTick(env, now)) });
  }
  if (req.method === "POST" && p === "/api/purge") { // run daily (Cron trigger) or by hand: removes everything older than the retention period
    if (!a.plat) return deny(a);
    return json({ ok: true, purged: await purgeOld(env, now) });
  }
  { // people, links and waiting room (people.ts): one list per inviter. Organizer, Host, Co-host and a level-1 guest only; an AI key and an AI work link are refused inside.
    const pm = p.match(/^\/api\/z\/([A-Za-z0-9_-]{4,40})\/(people|waiting|me)((?:\/[A-Za-z0-9_-]+){0,2})$/);
    if (pm) {
      const pe = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(pm[1]!).first<any>();
      if (!pe) return json({ error: "No such game." }, 404);
      const presented = req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
      const isDraftP = pe.pack === 0 && !(await isPublished(env, pe));
      return peopleRoute({
        req, env, now, url, e: pe, eid: pe.id, tail: pm[2]! + pm[3]!, a, keyId7: a.kind === "host" && a.hid ? a.hid.slice(0, 7) : presented ? (await sha("key|" + presented)).slice(0, 7) : "", /* a Host keeps one list on every device (their identity, not the device key) */ viaLink: req.headers.get("x-ct-link") === "1",
        origin: (env as PayEnv).PUBLIC_ORIGIN ?? url.origin, gameName: cfgOf(pe).name || pe.id, block: pe.rehearsal_of ? rehearsalBlock(pe.id, pe.run_no) : undefined, invites: cfgOf(pe).invites ?? { on: false, per: 4, cats: [] }, started: now >= roundMs(pe.start_round), draft: isDraftP, cancelled: !!pe.cancelled_ms || !!pe.unplayed_ms,
        json, body, spend: (n = 1) => spend(env, now, n), busy: BUSY, endBound: () => endBoundMs(env as any, pe), istTime,
        sendMail: (to, subject, text) => sendMail(env as PayEnv, env.DB, to, subject, text, now), orgEmail: async () => (await teamEmails(env as PayEnv, pe.org, pe.id)).organizer,
      });
    }
  }
  const m = p.match(/^\/api\/z\/([A-Za-z0-9_-]{4,40})\/(join|logo|rehearsals|rehearsal|rehearsalclose|gamelog|changes|claims|bogey|settle|results|info|participants|erase|discard|reuse|roster|settings|publish|summary|announce|unbind|seats|names|mark|won|over|invites|life|vote|confirm|myname|prizes|prizegiven|myprizes|reportlink|person|forget|cohost|cancel-preview|cancel|reopen|clone|leave|datareq|checkin|checkins|presence|who|override)$/);
  if (!m) return json({ error: "Not found", hint: "Read the list of what you can do at /api/z/ai-manifest. Game routes look like /api/z/{id}/summary, /settings, /roster, /participants, /results, /publish." }, 404);
  const [, eid, action] = m;
  const e = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(eid).first<any>();
  if (!e) return json({ error: "No such game." }, 404);
  const digitsOf = (raw: unknown): string | null => { // a number typed with its country code (+65 ..., 0044 ...) may be as short as 8 digits in all: some countries have 5-digit numbers; a number typed without a code is 10 to 15 digits as before
    const s = String(raw ?? ""), d = s.replace(/\D/g, ""), withCode = /^\s*(\+|00)/.test(s), n = withCode && !/^(00)?91/.test(d) ? d.replace(/^00/, "") : d;
    if (n.length < (withCode ? 8 : 10) || n.length > 15) return null;
    if (withCode && !/^(00)?91/.test(n) && !knownDial(n.replace(/^00/, ""))) return null; // a +code the country list does not have
    const ind = n.length === 12 && n.startsWith("91") ? n.slice(2) : !withCode && n.length === 10 ? n : !withCode && n.length === 11 && n[0] === "0" ? n.slice(1) : null; // an Indian mobile number (typed with +91, 91, 0 or nothing in front) starts with 6, 7, 8 or 9, the same rule as a list
    return ind !== null && !/^[6-9]/.test(ind) ? null : n;
  };
  const phoneHash = async (raw: unknown): Promise<string | null> => {
    const d = digitsOf(raw);
    if (!d) return null;
    return sha(`${env.PHONE_SALT ?? env.ORGANIZER_SECRET ?? "unset"}|${d.slice(-10)}`); // +91 98765 43210, 098765 43210 and 9876543210 are the same person; one hash in every engagement so a roster can be reused without storing the number
  };
  const pidOf = async (ph: string) => (await sha(`${eid}|${ph}`)).slice(0, 16);
  const lateNow = async () => { const nr = roundOfMs(now); if (cfgOf(e).startMode === "manual") { const g = await goRoundOf(d1kv(env), e, cfgOf(e)); return g !== null && nr > g ? nr : 0; } return nr > e.start_round + GRACE_ROUNDS ? nr : 0; }; // joined after the first number: that round, else 0
  /** Gives a person a seat (and so a collision-free ticket) and a sealed record of their name and number. The rows go in together, with the head-count and (for a person who joins under a limited inviter: a Co-host or a level-1 guest) that inviter's list limit checked inside the insert, so a crowd arriving at the same instant can never pass a limit or share a seat. `ownerId` also puts the person on the inviter's list (people.ts); roster / reuse give none. */
  const addSeat = async (ph: string, pii: string, dev: string | null, jr: number, o: { extra?: D1Stmt[]; inv?: number | null; cat?: string | null; src: string; guardId?: string | null; guardLimit?: number | null; ownerId?: string | null; role?: string | null; joinedMs?: number }) => {
    const tail = (await pidOf(ph)).slice(0, 12);
    await env.DB.batch([
      env.DB.prepare(`WITH c AS MATERIALIZED (SELECT COUNT(*) AS n FROM seat s0 WHERE s0.eid=? AND s0.blocked IS NOT 1) INSERT OR IGNORE INTO seat(eid,seq,pid,ph,dev,jr,inv,cat,src,role) SELECT ?, s, s || 'x' || ?, ?, ?, ?, ?, ?, ?, ? FROM (SELECT COALESCE(MAX(seq),0)+1 AS s FROM seat WHERE eid=?), c WHERE c.n < ? AND (EXISTS (SELECT 1 FROM person WHERE eid=? AND ph=? AND status='invited') OR c.n + (SELECT COUNT(*) FROM person p WHERE p.eid=? AND p.status='invited' AND NOT EXISTS (SELECT 1 FROM seat s2 WHERE s2.eid=p.eid AND s2.ph=p.ph)) < ?) AND (? IS NULL OR (SELECT COUNT(*) FROM person WHERE eid=? AND inviter=? AND status<>'removed' AND role IS NULL) < ?) AND (? IS NULL OR NOT EXISTS (SELECT 1 FROM seat WHERE eid=? AND dev=?))`)
        .bind(eid, eid, tail, ph, dev, jr, o.inv ?? null, o.cat ?? null, o.src, o.role ?? null, eid, e.cap, eid, ph, eid, e.cap, o.guardId ?? null, eid, o.guardId ?? null, o.guardLimit ?? 0, dev, eid, dev),
      env.DB.prepare("INSERT OR IGNORE INTO participant(eid,pid,phone_hash,name,pii,joined_ms) SELECT eid, pid, ph, NULL, ?, ? FROM seat WHERE eid=? AND ph=?").bind(pii, o.joinedMs ?? now, eid, ph),
      env.DB.prepare("UPDATE person SET status='joined', joined_ms=? WHERE eid=? AND ph=? AND status='invited' AND EXISTS (SELECT 1 FROM seat WHERE eid=? AND ph=?)").bind(now, eid, ph, eid, ph),
      env.DB.prepare("INSERT OR IGNORE INTO person(eid,id,ph,pii,inviter,role,status,added_ms,joined_ms) SELECT ?, ?, ph, ?, ?, ?, 'joined', ?, ? FROM seat WHERE eid=? AND ph=? AND ? IS NOT NULL").bind(eid, randHex(6), pii, o.ownerId ?? null, o.role ?? null, now, now, eid, ph, o.ownerId ?? null),
      ...(o.extra ?? []),
    ]);
  };
  const cleanName = (n: unknown) => cleanPersonName(n) || null; // the same cleaner the lists use: no control or hidden characters, nothing at the front that a spreadsheet would run as a formula

  if (a.kind === "host" && req.headers.get("x-ct-link") === "1" && !HOST_ACTIONS.has(action!)) return deny(a); // a Host's AI work link keeps its narrow rights; the Host in the console may do everything inside a game
  const unpaid = e.pack === 0;
  const isDraft = unpaid && !(await isPublished(env, e));
  const payment = await paymentOf(env, e, unpaid, now);
  const cancelled = !!e.cancelled_ms; // a cancelled game can only be read (and its guests' data deleted on request): nobody joins, nothing is changed, published or paid
  const didNotStart = !!e.unplayed_ms; // a game nobody paid for whose time and 20 hours went by: its guest data is auto-deleted and it is closed. Nobody joins, nobody pays; settings stay 30 days so a new game can be made like it.
  const DNS_MSG = "This game did not start. Your details have been auto-deleted.";
  if (didNotStart && req.method === "POST" && action === "join") return json({ error: DNS_MSG, code: "did-not-start", didNotStart: true }, 403);
  if (didNotStart && req.method !== "GET" && !["erase", "forget", "person", "cancel", "clone", "leave", "datareq"].includes(action!)) return json({ error: DNS_MSG, code: "did-not-start", didNotStart: true }, 409);
  if (e.rehearsal_of && req.method === "POST" && action === "join" && (await rehearsalFinished(env, e, now))) return json({ error: OVER_MSG, code: "rehearsal-over", realId: e.rehearsal_of }, 410); // an ended rehearsal takes nobody in; the page offers the real game
  if (cancelled && req.method === "POST" && action === "join") return json({ error: "This game was cancelled by the organizer.", code: "cancelled", cancelled: true }, 403);
  if (cancelled && req.method !== "GET" && !["erase", "forget", "person", "cancel", "reopen", "clone", "leave", "datareq"].includes(action!)) return json({ error: "This game was cancelled by the organizer.", code: "cancelled", cancelled: true }, 409);
  if (action === "cancel-preview" && req.method === "GET") { // what cancelling would do, and the refund in numbers: Organizer and Host only
    if (!can(a, e, true)) return deny(a);
    return json(await cancelPreview(env as PayEnv, e, now));
  }
  if (action === "cancel" && req.method === "POST") { // three confirmations in the console, three required here
    if (!can(a, e, true)) return deny(a);
    const cb = await body(req, 512);
    if (cb?.confirmations !== 3) return json({ error: "Please confirm three times to cancel the game.", code: "confirmations" }, 400);
    if (!cancelled && !(await spend(env, now, 14))) return BUSY();
    const out = await cancelGame(env as PayEnv, e, now, a.plat ? "platform" : a.kind!);
    return json(out.body, out.status);
  }
  if (action === "reopen" && req.method === "POST") { // a cancelled PAID game moved to a new date within 365 days of the payment (cancel.ts): Organizer and Host only, never an AI key or a Co-host
    if (!can(a, e, true)) return deny(a);
    const rb = await body(req, 512);
    if (!(await spend(env, now, 14))) return BUSY();
    const out = await reopenGame(env as PayEnv, e, rb?.startRound, now, a.plat ? "platform" : a.kind!);
    return json(out.body, out.status);
  }
  if (action === "logo" && req.method === "GET") { // the organizer's logo as a picture, for the e-mails (public like the game page itself; raster pictures only, never anything that can run)
    const m = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(cfgOf(e).brand?.logo ?? ""));
    if (!m) return new Response("No logo.", { status: 404, headers: { "content-type": "text/plain", "cache-control": "no-store" } });
    const bin = atob(m[2]!), bytes = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
    return new Response(bytes, { headers: { "content-type": m[1]!, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" } });
  }
  if (action === "presence" && req.method === "POST") { // a phone in front says "I am listening" (sampled, see presence.ts); counts only
    const b = await body(req);
    if (!b || typeof b.pid !== "string") return json({ error: "Bad request." }, 400);
    const who = await env.DB.prepare("SELECT 1 AS ok FROM participant WHERE eid=? AND pid=?").bind(eid, b.pid).first<{ ok: number }>();
    if (!who) return json({ error: "Not a participant of this game." }, 403);
    if (await spend(env, now, 1)) await reportPresence(env.DB, eid!, e.cap, b.k, now);
    return json({ ok: true });
  }
  if (action === "presence" && req.method === "GET") { // the console's "listening now" (Organizer, Host, Co-host; never an AI key)
    if (!can(a, e, true) && a.kind !== "cohost") return deny(a);
    return json(await readPresence(env.DB, eid!, now));
  }
  if (action === "rehearsals" && req.method === "GET") { // the three rehearsal cards of a real game (Organizer, Host, platform; never an AI key or a Co-host)
    if (!can(a, e, true)) return deny(a);
    return json(await listRehearsals(env, e, now));
  }
  if (action === "rehearsal" && req.method === "POST") { // start the next rehearsal of this real game (rehearsal.ts)
    if (!can(a, e, true)) return deny(a);
    return startRehearsal(env, e, (await body(req, 512)) ?? {}, now, (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, (n) => spend(env, now, n), json);
  }
  if (action === "rehearsalclose" && req.method === "POST") { // close a rehearsal early: it counts as finished
    if (!can(a, e, true)) return deny(a);
    return closeRehearsal(env, e, now, json);
  }
  if (action === "clone" && req.method === "POST") { // "Create a new game like this one": Organizer and Host (equal rights), never an AI key or a Co-host (clone.ts)
    if (!can(a, e, true)) return deny(a);
    return cloneGame(env, e, (await body(req, 512)) ?? {}, now, (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin, (n) => spend(env, now, n), json, { cohostLinks: true });
  }
  if (action === "cohost" && req.method === "GET") { // the small game header a Co-host sees: no names, no list, no settings
    if (!a.plat && !(a.org && a.org === e.org)) return deny(a);
    if (a.kind === "cohost" && a.eid && a.eid !== e.id) return json({ error: `Your Co-host link is for the game ${a.eid}, not ${e.id}. Open the game ${a.eid}.` }, 403); // a Co-host belongs to one game
    const kid = a.kind === "cohost" ? (await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))).slice(0, 7) : null;
    const c = cfgOf(e), origin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin;
    const joined = (await env.DB.prepare(`SELECT ${SEATED_SQL} AS c`).bind(eid).first<{ c: number }>())?.c ?? 0; // people removed after the start are not counted (D4)
    const savedLog = await readSavedGameLog(env, eid!); // a Co-host sees their own part only: how the game ended, in one line, and (below) how many people they brought
    const pk = unpaid ? PACKS.find((x) => x[0] >= e.cap)?.[0] ?? null : PACKS.some((x) => x[0] === e.pack) ? e.pack : null; // a demo (or free-launch) game is "paid" with its own size, which is no pack: no price to show
    const lockedC = unpaid && !isDraft && !cancelled && !e.unplayed_ms && roundMs(e.start_round) - LOCK_LEAD_MS <= now;
    const roleAccepted = a.kind === "cohost" ? await hasConsent(env.DB, "c:" + (await sha("key|" + (req.headers.get("x-organizer") || (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")))).slice(0, 16), "K5", true) : undefined;
    return json({ ...(roleAccepted === undefined ? {} : { roleAccepted }), ...(savedLog ? { ended: { atMs: savedLog.endedAtMs, reason: savedLog.endReason, numbers: savedLog.numbersCalled } } : {}), name: c.name || e.id, ...(c.demo ? { demo: true } : {}), startMs: roundMs(e.start_round), cap: e.cap, joined, brought: await broughtBy(env, e.org, kid), price: pk ? price(pk, "INR").total : null, payment, ...(!unpaid ? { paid: true } : {}) /* 1.17.11 (F4): a Co-host is told too, or a paid game would read "payment pending" on their dashboard */, ...(cancelled ? { cancelled: true } : {}), waitingFor: lockedC ? "organizer" : null, didNotStart: !!e.unplayed_ms, erasureMs: await erasureOf(env, e, now), ...(await creditFields(env, a, e, unpaid && !cancelled && !e.unplayed_ms, now)), inviteLink: kid && !isDraft && !cancelled ? `${origin}/z.html?e=${e.id}&from=${COHOST_FROM + parseInt(kid, 16)}` : null });
  }
  const locked = unpaid && !isDraft && !cancelled && !didNotStart && roundMs(e.start_round) - LOCK_LEAD_MS <= now; // published but not paid by its start time: it does not begin
  if (isDraft && (((action === "join" || action === "who") && req.method === "POST") || (action === "info" && !can(a, e)))) return json({ error: "This game is not open yet." }, 403);
  if (locked && !can(a, e) && (action === "info" || action === "join")) await nudge(env, e.id, "lockmail", now, `Your game ${e.id} could not begin: payment is due`, `Your game ${e.id} could not begin: payment is due.\n\nPay now and the first number comes 2 minutes after your payment is confirmed: ${consolePayUrl(env)}`);
  if (action === "who" && req.method === "POST") { // "Is this you?": the page learns only whether the ID is on the list. It NEVER gets a name back (owner decision 29 Dec 2026, as in Bingo and Lucky Draw): anyone with the link could otherwise walk the IDs and read the names of listed people. The person sees their own name after they join. A wrong ID still counts like a wrong ID at the door.
    const b = await body(req), vf = verifyOf(e), id = normIdFor(b?.empId, vf.idKind, e);
    if (vf.mode === "mobile" || !id) return json({ known: false });
    const ck = consentMissing(b, "K4"); if (ck) return ck;
    const hit = await personByEmpId(env, eid!, id, legacyEmpFor(b?.empId, e));
    if (!hit || hit.status === "removed") {
      try {
        const ipk = (await netHash(env, "jip", (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16), k = `idmiss/${eid}/${new Date(now).toISOString().slice(0, 15)}/${ipk}`;
        const n = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? 0);
        if (n >= ID_MISS_PER_10MIN) return json({ error: "Too many tries with an Employee, Associate, Vendor or Member ID that is not on the list. Please ask your organizer for help.", code: "too-many-tries" }, 429);
        await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, String(n + 1)).run();
      } catch { /* a counter never blocks */ }
      return json({ known: false });
    }
    return json({ known: true });
  }
  if (action === "join" && req.method === "POST") {
    const b = await body(req);
    // a personal link (/j/<token>) stands for one listed person: their number is then not typed at all. The strong proof is the secret in the link, a typed number is only matched to a list.
    let tok: PersonRow | null = null, tokPii: { phone: string; name: string | null } | null = null;
    if (typeof b?.token === "string" && b.token) {
      tok = await personByToken(env, eid!, b.token);
      if (!tok || tok.status === "removed") return json({ error: "This link is not valid any more. Please ask the person who invited you to send it again.", code: "link-gone" }, 404);
      tokPii = await openPii(env, tok.pii);
    }
    const typedGiven = typeof b?.phone === "string" ? b.phone.trim() !== "" : b?.phone != null;
    let typedDigits = digitsOf(b?.phone), typedPh = await phoneHash(b?.phone);
    if (typedDigits) typedDigits = keptPhone(b?.phone); // kept with its country: 91 + 10 digits for India, +<code><number> for any other country
    if (typedGiven && !typedPh) return json({ error: "Enter a valid mobile number." }, 400);
    // What the organizer asked people to give: a mobile number (default), an employee ID, or both. An outsider (a vendor, a customer, a family member) has no ID and gives a mobile number.
    const vf = verifyOf(e), empNorm = normIdFor(b?.empId, vf.idKind, e);
    if (empNorm === null) return json({ error: badIdMessageFor(b?.empId, vf.idKind, e, "An Employee, Associate, Vendor or Member ID has letters and numbers only."), code: "bad-id" }, 400);
    if (owner28On(e) && vf.mode === "id" && !empNorm && !tok) return json({ error: `Enter your ${idWord(vf.idKind)}.`, code: "need-id" }, 400); // 28 Dec 2026: where the page asks for the ID only, a mobile number alone does not join
    if (vf.employeesOnly && vf.mode !== "mobile" && vf.mode !== "either" && !empNorm && !tok) return json({ error: vf.mode === "id" ? `Enter your ${idWord(vf.idKind)}.` : `Enter your ${idWord(vf.idKind)} and your mobile number.`, code: "need-id" }, 400);
    if (vf.employeesOnly && vf.mode === "either" && !empNorm && !typedGiven && !tok) return json({ error: `Enter your mobile number or your ${idWord(vf.idKind)}.`, code: "need-id" }, 400);
    let extraDigits: string | null = null, idHit = false; // a mobile number given together with an employee ID that is on the list: kept as the person's contact, never a reason to refuse
    if ((vf.mode === "either" || vf.mode === "id") && empNorm && !tok) { // "mobile number or employee ID" (and ID alone): an ID on the list is as good as the listed mobile number (the person is then known by their listed number)
      const hit = await personByEmpId(env, eid!, empNorm, legacyEmpFor(b?.empId, e)); // the cleaned form first, then (an older game only) the form an older release stored
      if (hit) { tok = hit; tokPii = await openPii(env, hit.pii); extraDigits = typedDigits; idHit = true; typedPh = null; typedDigits = null; }
    }
    const idOnly = (vf.mode === "id" || vf.mode === "either") && !!empNorm && !typedGiven && !tok; // known by employee ID alone
    let digits = typedDigits ?? tokPii?.phone ?? (idOnly ? "" : null);
    const ph = idOnly ? await empHashOf(env, empNorm) : typedPh ?? tok?.ph ?? null;
    if (!ph || (!digits && !idOnly && !((vf.mode === "id" || vf.mode === "either") && tokPii))) return json({ error: vf.mode === "id" ? "Enter your Employee, Associate, Vendor or Member ID, or your mobile number if you have no Employee, Associate, Vendor or Member ID." : vf.mode === "either" ? "Enter your mobile number or your Employee, Associate, Vendor or Member ID." : "Enter a valid mobile number." }, 400);
    const ck = consentMissing(b, "K4"); // K4: both boxes, checked on the server before any name or number is kept
    const k4 = (subject: string) => recordConsent(env.DB, { subject, kind: "K4", ref: eid!, now, idJoin: owner28On(e) && verifyOf(e).mode === "id" });
    const otherNumber = !!(tok && typedPh && typedPh !== tok.ph); // somebody else opened this person's link
    const dev = typeof b?.device === "string" && /^[0-9a-f]{16,64}$/.test(b.device) ? (await sha(`dev|${eid}|${b.device}`)).slice(0, 32) : null; // one ticket, one device: the phone's own random id, only its hash is kept
    const reply = (pid: string, extra: object = {}) => json({ pid, startRound: e.start_round, callSeconds: e.call_seconds, trackClaims: tracks(e), ...pub(e), ...extra });
    const lateRound = await lateNow();
    const have = await env.DB.prepare("SELECT p.pid AS pid, s.dev AS dev, s.pid AS seat, s.jr AS jr, s.blocked AS blocked, s.role AS role FROM participant p LEFT JOIN seat s ON s.eid=p.eid AND s.pid=p.pid WHERE p.eid=? AND p.phone_hash=?").bind(eid, ph).first<{ pid: string; dev: string | null; seat: string | null; jr: number | null; blocked: number | null; role: string | null }>();
    const removedReply = () => json({ error: "You were removed from this game by the organizer.", code: "removed", removed: true }, 403);
    if (have) {
      if (have.blocked) return removedReply();
      const hadK4 = !!(await env.DB.prepare("SELECT 1 AS x FROM consent_log WHERE kind='K4' AND ref=? AND subject IN (?,?)").bind(eid, have.pid, await pidOf(ph)).first()); // already ticked when this person first came in
      if (!hadK4 && ck) return ck;
      if (have.seat && have.dev && have.dev !== dev) {
        if (idHit) return json({ error: "This Employee, Associate, Vendor or Member ID already has a ticket on another phone. A ticket plays on one phone only. If this is you, ask the Organizer to confirm: they press Move to this phone.", code: "id-used" }, 423);
        if (tok && !typedPh) return json({ error: "This link is already open on another phone. If this is you, ask the Organizer to confirm: they press Move to this phone. If you are someone else, type your own mobile number to ask to join.", code: "link-used", needPhone: true }, 423);
        return json({ error: "This ticket is already open on another phone, or in a different browser or app. A ticket plays on one device only. Open your link in the same browser or app you used first. If this is you, ask the Organizer to confirm: they press Move to this phone.", code: "other-phone" }, 423);
      }
      if (have.seat && !have.dev && dev && (await env.DB.prepare("SELECT 1 AS x FROM seat WHERE eid=? AND dev=?").bind(eid, dev).first())) return json({ error: "This phone already holds a ticket in this game. One phone, one ticket. Ask the person to open the link on their own phone.", code: "device-used" }, 409);
      if (have.seat && !have.dev && !dev) return json({ error: "Please refresh this page and try again." }, 400); // an unbound ticket is handed over only to a phone that proves its device, like a new person
      if (have.seat && !have.dev && dev) { // first device to open the link of someone who was on the list (or whom the organizer let move) keeps the ticket
        if (!(await spend(env, now, 2))) return BUSY();
        await env.DB.batch([env.DB.prepare("UPDATE seat SET dev=? WHERE eid=? AND pid=? AND dev IS NULL").bind(dev, eid, have.pid), env.DB.prepare("UPDATE participant SET joined_ms=? WHERE eid=? AND pid=? AND joined_ms<?").bind(now, eid, have.pid, now), env.DB.prepare("UPDATE person SET status='joined', joined_ms=? WHERE eid=? AND ph=? AND status='invited'").bind(now, eid, ph)]);
        const nm = cleanName(b?.name);
        if (nm) { const old = await env.DB.prepare("SELECT pii FROM participant WHERE eid=? AND pid=?").bind(eid, have.pid).first<{ pii: string | null }>(); const o = await openPii(env, old?.pii); if (o && !o.name) await env.DB.prepare("UPDATE participant SET pii=? WHERE eid=? AND pid=?").bind(await sealPii(env, { phone: o.phone, name: nm, ...(o.empId ? { empId: o.empId } : {}) }), eid, have.pid).run(); }
      }
      if (!hadK4) await k4(have.pid);
      return reply(have.pid, { again: true, jr: have.jr ?? 0, ...(have.role ? { role: have.role } : {}) }); // same number twice = same participant
    }
    // A NEW person cannot take a place when the game could not begin because payment is due (a person who already holds a ticket is handled above and keeps it).
    // (A person who opens the link AFTER the game is over still gets a ticket: the page then shows "Game complete", the thank-you and the share button. That is designed, so there is no "ended" refusal here.)
    if (locked) return json({ error: "This game could not begin because the organizer's payment is not complete. Please ask your organizer.", code: "locked" }, 403);
    let pr = await personByPhone(env, eid!, ph); // is this number (or employee ID) on any list of the game?
    const admitted = vf.mode !== "mobile" && !!pr && !!(await env.DB.prepare("SELECT 1 AS x FROM waiting WHERE eid=? AND ph=? AND status='admitted'").bind(eid, ph).first()); // the organizer already said yes to this person: the ID typed is not checked again, or they would wait for ever
    let idMiss = false, needIdAfterConsent = false; // an employee ID that does not match the list: the organizer decides
    if (vf.mode !== "mobile" && empNorm && !tok && !admitted) {
      if (vf.mode === "both") { /* 21 Nov 2026 (audit 2, M1): an ID stored in an older form (A-1101) is compared in its cleaned form (A1101), like the typed one */ const pp0 = pr ? await openPii(env, pr.pii) : null; if (!pr || (pp0?.empId && (normIdFor(pp0.empId, vf.idKind, e) ?? pp0.empId) !== empNorm)) { pr = null; idMiss = true; } }
      else if (!pr) idMiss = true; // ID alone, not on the list
      if (idMiss) { // guessing IDs: only so many wrong IDs per network per game per 10 minutes
        try {
          const ipk = (await netHash(env, "jip", (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16), k = `idmiss/${eid}/${new Date(now).toISOString().slice(0, 15)}/${ipk}`;
          const n = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? 0);
          if (n >= ID_MISS_PER_10MIN) return json({ error: "Too many tries with an Employee, Associate, Vendor or Member ID that is not on the list. Please ask your organizer for help.", code: "too-many-tries" }, 429);
          await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, String(n + 1)).run();
        } catch { /* a counter never blocks a join */ }
      }
    } else if (vf.mode === "both" && pr && !tok && !admitted) { const pp0 = await openPii(env, pr.pii); if (pp0?.empId) needIdAfterConsent = true; } // asked only after the consent box is ticked: an untick-and-ask cannot be used to find out who is on the list
    if (pr?.status === "removed") return removedReply();
    const tickedBefore = !!(await env.DB.prepare("SELECT 1 AS x FROM consent_log WHERE kind='K4' AND ref=? AND subject=?").bind(eid, await pidOf(ph)).first()); // ticked when they asked to come in; the page does not keep it across a reload
    if (ck && !tickedBefore) return ck;
    if (needIdAfterConsent) return json({ error: "Enter your Employee, Associate, Vendor or Member ID.", code: "need-id" }, 400);
    // An open game may also keep an Email ID (1.8.0). Optional here; when it is given it must look right, and one email holds one ticket.
    let joinEmail: string | null = null, emailKey = "";
    if (EMAIL_ENABLED && !e.closed && approvalRulesOn(e) && b?.email !== undefined && b?.email !== null && String(b.email).trim() !== "") {
      joinEmail = cleanEmail(b.email);
      if (!joinEmail) return json({ error: "Please check your email ID. It looks incomplete.", code: "bad-email" }, 400);
      emailKey = `email/${eid}/${(await sha("em|" + eid + "|" + joinEmail)).slice(0, 32)}`;
      const seen = (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(emailKey).first<{ v: string }>())?.v; // only a look here: the email is claimed inside the final join batch, so a join that fails later claims nothing
      if (seen && seen !== ph) {
        try { // guessing emails: only so many "cannot use" answers per network per game per 10 minutes
          const ipk = (await netHash(env, "eip", (req.headers.get("cf-connecting-ip") ?? "local"))).slice(0, 16), k = `emailmiss/${eid}/${new Date(now).toISOString().slice(0, 15)}/${ipk}`;
          const n = Number((await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? 0);
          if (n >= EMAIL_MISS_PER_10MIN) return json({ error: "Too many tries. Please wait a few minutes and ask your organizer if you need help.", code: "too-many-tries" }, 429);
          await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, String(n + 1)).run();
        } catch { /* a counter never blocks a join */ }
        return json({ error: EMAIL_UNUSABLE_MESSAGE, code: "email-unusable" }, 409);
      }
    }
    if (!dev) return json({ error: "Please refresh this page and try again." }, 400);
    if (await env.DB.prepare("SELECT 1 AS x FROM seat WHERE eid=? AND dev=?").bind(eid, dev).first()) return json({ error: "This phone already holds a ticket in this game. One phone, one ticket. Others can join from their own phones, using your game link if the organizer allowed it.", code: "device-used" }, 409);
    const n = await env.DB.prepare(`SELECT ${SEATED_SQL} AS c`).bind(eid).first<{ c: number }>(); // a person removed after the start no longer holds a place (D4)
    if ((n?.c ?? 0) >= e.cap) return json({ error: GAME_FULL_MSG }, 409);
    // who owns the link this person came through? Only used when they are on no list.
    const inviteCfg = cfgOf(e).invites;
    let owner: string | null = null, cat: string | null = null;
    const fo = parseFrom(b?.from);
    if (otherNumber) owner = tok!.inviter; // a different number on a personal link asks the link owner's chain
    else if (fo?.kind === "org" && e.org) owner = "o";
    else if ((fo?.kind === "host" || fo?.kind === "cohost") && e.org) { // a Host's or a Co-host's own common link
      if (await env.DB.prepare("SELECT 1 AS x FROM organizer_key WHERE org=? AND kind=? AND revoked=0 AND (eid IS NULL OR eid=?) AND substr(hash,1,7)=?").bind(e.org, fo.kind, e.id, fo.hex).first()) owner = inviterOf(fo);
    } else if (fo?.kind === "guest" && inviteCfg?.on) { // a level-1 guest's common link, only while the organizer allows guest invitations
      const inviter = await env.DB.prepare("SELECT seq, role, inv, blocked FROM seat WHERE eid=? AND seq=?").bind(eid, fo.seq).first<{ seq: number; role: string | null; inv: number | null; blocked: number | null }>();
      // only two levels: a person who was themselves invited by a participant cannot invite; their link still lets the guest in, but records no inviter
      if (inviter && !inviter.blocked && (inviter.role || inviter.inv === null)) { owner = "s:" + inviter.seq; cat = typeof b?.cat === "string" && inviteCfg.cats.includes(b.cat) ? b.cat : null; }
    }
    const via = otherNumber ? "personal-link" : fo ? "common-link" : "direct";
    const target = owner ?? "o";
    const askPlace = owner28On(e) && vf.mode === "id"; // 28 Dec 2026: a person who is not on the list also types a name and a location
    const [typedName, typedPlace = ""] = String(b?.name ?? "").split(" \u00b7 ");
    const place = askPlace ? cleanLocation(b?.location ?? typedPlace) : "";
    const lateName = cleanName(askPlace ? typedName : b?.name);
    const wait = async (overlimit: boolean, limit: number | null) => { // the waiting room: no place is used while someone waits
      if (askPlace && !(lateName && place)) return json({ error: NEED_NAME_LOCATION_MSG, code: "need-name-location" }, 400);
      if (await joinOverLimit(env, req, now, 0, undefined, runnerTestGame(env, req, e))) return json({ error: "It is busy right now. Please try again in a few minutes.", code: "busy" }, 429);
      if (!(await spend(env, now, 2))) return json({ error: "It is very busy right now. Please try again in a few minutes.", code: "busy" }, 503);
      if (!ck) await k4(await pidOf(ph)); // the person ticked to ask to come in; the row goes with the rest of their data
      const w = await addWaiting({ env, eid: eid!, e, now }, { ph, digits: askPlace ? "" : digits ?? "", loc: place, empId: empNorm || null, name: lateName || tokPii?.name || null, via, inviter: target, overlimit });
      if ("full" in w) return json({ error: "Many people are waiting for an answer right now. Please try again a little later.", code: "waiting-full" }, 429);
      if (w.status === "declined") return json({ error: "This game could not add you. Please talk to whoever invited you.", code: "declined", declined: true, wid: w.id }, 403);
      const who = await waitingWho({ env, e, eid: eid! }, overlimit ? "o" : target);
      const idGame = vf.mode === "id"; // an ID game asks for no mobile number: its waiting words must not suggest one (D1, 3 Nov 2026)
      const msg = `Your request is with ${idGame && who === "the organizer" ? "the Organizer" : who}. You can come in as soon as they say yes.`;
      return overlimit
        ? json({ error: `This invitation has already been used by ${limit} people, which is the most one person can invite. ${msg}`, code: "invite-full", waiting: true, wid: w.id, with: who }, 409)
        : json({ error: idGame ? msg : `This game is by invitation. ${msg}`, code: "waiting", waiting: true, wid: w.id, with: who }, 403); // "This game is by invitation" is what the guide answers with "ask them to add your mobile number"
    };
    let inviter: string | null = null, role: string | null = null, guardId: string | null = null, guardLimit: number | null = null, pii: string;
    if (pr) { inviter = pr.inviter; role = pr.role; const pp = await openPii(env, pr.pii); digits = pp?.phone || digits; const addName = !!(lateName && pp && !pp.name), addPhone = !!(extraDigits && pp && !pp.phone); pii = addName || addPhone ? await sealPii(env, { phone: addPhone ? extraDigits! : pp!.phone, name: addName ? lateName : pp!.name, ...(pp!.empId ? { empId: pp!.empId } : {}) }) : pr.pii; }
    else {
      if (e.closed || idMiss) return wait(false, null); // "Only people on a list" (or an employee ID not on the list): the person waits for an answer
      const limit = await limitOfInviter({ env, eid: eid!, e, invites: inviteCfg ?? { on: false, per: 4 } }, target);
      if (limit !== null && (await listCount(env.DB, eid!, target)) >= limit) return wait(true, limit);
      inviter = target; if (limit !== null) { guardId = target; guardLimit = limit; }
      pii = await sealPii(env, { phone: digits ?? "", name: lateName || tokPii?.name || null, empId: vf.mode !== "mobile" && empNorm ? empNorm : null, ...(joinEmail ? { email: joinEmail } : {}) });
    }
    const joinExtra: D1Stmt[] = []; // everything a join writes goes into ONE database batch (one transaction): the seat, the person rows, the two per-address counters and the consent record
    if (await joinOverLimit(env, req, now, e.pack ?? 0, joinExtra, runnerTestGame(env, req, e))) return json({ error: "It is busy right now. Please try again in a few minutes.", code: "busy" }, 429);
    if (!(await spend(env, now, JOIN_WRITES))) return json({ error: "It is very busy right now. Please try again in a few minutes.", code: "busy" }, 503);
    const inv = inviter.startsWith("s:") ? Number(inviter.slice(2)) : null;
    if (!ck) joinExtra.push(await consentFromSeat(env.DB, { kind: "K4", ref: eid!, now, eid: eid!, ph, idJoin: owner28On(e) && vf.mode === "id" }));
    if (emailKey) joinExtra.push(env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(emailKey, ph)); // claimed together with the seat
    await addSeat(ph, pii, dev, lateRound, { inv, cat: inv !== null ? cat : null, src: srcOf(inviter), ownerId: inviter, guardId, guardLimit, role, extra: joinExtra });
    const row = await env.DB.prepare("SELECT p.pid AS pid, s.dev AS dev, s.jr AS jr, s.role AS role FROM participant p LEFT JOIN seat s ON s.eid=p.eid AND s.pid=p.pid WHERE p.eid=? AND p.phone_hash=?").bind(eid, ph).first<{ pid: string; dev: string | null; jr: number | null; role: string | null }>();
    if (row && emailKey && (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(emailKey).first<{ v: string }>())?.v !== ph) { // lost the race for this email: undo this join
      const madeNow = Number((await env.DB.prepare("SELECT joined_ms FROM participant WHERE eid=? AND pid=?").bind(eid, row.pid).first<{ joined_ms: number }>())?.joined_ms) === now; // only a seat THIS request made is taken back: a ticket that already existed (the same phone joining twice at once) is never erased
      if (!madeNow) return reply(row.pid, { again: true, jr: row.jr ?? 0, ...(row.role ? { role: row.role } : {}) });
      await env.DB.batch([env.DB.prepare("DELETE FROM participant WHERE eid=? AND pid=?").bind(eid, row.pid), env.DB.prepare("DELETE FROM seat WHERE eid=? AND pid=?").bind(eid, row.pid), env.DB.prepare("DELETE FROM person WHERE eid=? AND ph=? AND role IS NULL").bind(eid, ph)]);
      return json({ error: EMAIL_UNUSABLE_MESSAGE, code: "email-unusable" }, 409);
    }
    if (!row) return (await env.DB.prepare("SELECT 1 AS x FROM seat WHERE eid=? AND dev=?").bind(eid, dev).first()) ? json({ error: "This phone already holds a ticket in this game. One phone, one ticket.", code: "device-used" }, 409) : guardId !== null ? wait(true, guardLimit) : json({ error: GAME_FULL_MSG }, 409); // lost a race for the last place
    if (row.dev && row.dev !== dev) return json({ error: "This ticket is already open on another phone, or in a different browser or app. A ticket plays on one device only. Open your link in the same browser or app you used first. If this is you, ask the Organizer to confirm: they press Move to this phone.", code: "other-phone" }, 423);
    return reply(row.pid, { jr: row.jr ?? 0, ...(row.role ? { role: row.role } : {}) }); // (the K4 consent record went in with the seat, in the same batch)
  }
  if ((action === "leave" || action === "datareq") && req.method === "POST") { // a player's own rights (rights.ts): leave at any time, and "what do you hold about me / correct / delete me"; the player's card id AND their phone's own device id are the proof
    const rc = { env: env as PayEnv, db: env.DB, e, eid: eid!, now, started: now >= roundMs(e.start_round), b: await body(req, 2_048), json, ip: req.headers.get("cf-connecting-ip") ?? "local", gameName: cfgOf(e).name || e.id, orgEmail: async () => (await teamEmails(env as PayEnv, e.org, e.id)).organizer, erasureMs: () => erasureOf(env, e, now), spend: (n: number) => spend(env, now, n) };
    return action === "leave" ? leaveRoute(rc) : requestRoute(rc);
  }
  if (action === "seats" && req.method === "GET") {
    // Public: seat number, participant id and join round of everyone who joined (no names, no phone numbers). Every phone reads this to work out the winners itself.
    // The first answer after the game began is saved once as one stored text (so 10,000 phones read one row, not 10,000), and later joiners come as a small tail.
    if (isDraft) return json({ error: "This game is not open yet." }, 403);
    if (now < roundMs(e.start_round + GRACE_ROUNDS)) return json({ ready: false });
    const after = Math.max(0, Math.floor(Number(url.searchParams.get("after")) || 0));
    const key = `seats-base/${eid}`;
    let base = (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(key).first<{ v: string }>())?.v ?? null;
    let n = base ? Number(base.slice(base.lastIndexOf('"upto":') + 7, -1)) : 0;
    if (!base) {
      const rows = (await env.DB.prepare("SELECT seq, pid, COALESCE(jr,0) AS jr, CASE WHEN role IS NULL THEN 0 ELSE 1 END AS ex FROM seat WHERE eid=? ORDER BY seq").bind(eid).all<{ seq: number; pid: string; jr: number; ex: number }>()).results ?? [];
      n = rows.length ? rows[rows.length - 1]!.seq : 0;
      base = `{"ready":true,"seats":[${rows.map((r) => `[${r.seq},"${r.pid}",${r.jr},${r.ex}]`).join(",")}],"upto":${n}}`;
      if (await spend(env, now)) await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(key, base).run();
    }
    const blk = (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`seats-blk/${eid}`).first<{ v: string }>())?.v ?? "[]"; // removed seats: still listed, never a winner of Unlucky
    // the public claims and Bogeys ride along (opaque ticket ids only, never a name or number): every phone works the winners out from them. `cafter` = the newest time the phone already has.
    const cafter = Math.max(0, Math.floor(Number(url.searchParams.get("cafter")) || 0));
    const claims = await publicClaims(env.DB, eid!, cafter);
    if (after < n) return new Response(base.slice(0, -1) + `,"blk":${blk},"claims":${JSON.stringify(claims)}}`, { headers: { "content-type": "application/json", "cache-control": "public, max-age=20" } }); // the saved text as it is: nothing to parse
    const rows = (await env.DB.prepare("SELECT seq, pid, COALESCE(jr,0) AS jr, CASE WHEN role IS NULL THEN 0 ELSE 1 END AS ex FROM seat WHERE eid=? AND seq>? ORDER BY seq LIMIT 2000").bind(eid, after).all<{ seq: number; pid: string; jr: number; ex: number }>()).results ?? [];
    return json({ ready: true, seats: rows.map((r) => [r.seq, r.pid, r.jr, r.ex]), upto: rows.length ? rows[rows.length - 1]!.seq : after, blk: JSON.parse(blk), claims });
  }
  if (action === "bogey" && req.method === "POST") { // a phone refused a claim (the marks did not stand up against the called numbers): recorded for every phone, so the two-Bogey rule is the same everywhere
    const b = await body(req);
    if (!b || typeof b.pid !== "string" || !patOk(b?.pattern) || b.pattern === "lucky") return json({ error: "Bad claim." }, 400);
    const round = b.round === undefined ? 1 : b.round;
    if (!Number.isInteger(round) || round < 1 || round > cfgOf(e).rounds) return json({ error: "Bad claim." }, 400);
    const who = await env.DB.prepare("SELECT p.pid AS pid, s.blocked AS blocked FROM participant p LEFT JOIN seat s ON s.eid=p.eid AND s.pid=p.pid WHERE p.eid=? AND p.pid=?").bind(eid, b.pid).first<{ pid: string; blocked: number | null }>();
    if (!who) return json({ error: "Not a participant of this game." }, 403);
    if (who.blocked) return json({ error: "You were removed from this game by the organizer.", code: "removed", removed: true }, 403);
    if (checkinRequired(e)) { const st = seatOfPidText(b.pid); if (!st || (await presentMsOf(env.DB, eid!, st)) === null) return json({ error: "Mark yourself present first: the check-in is on your ticket page.", code: "not-present" }, 403); } if (!(await ticketDeviceOk(env, e, eid!, b.pid, b.device))) return json({ error: "This ticket belongs to another phone.", code: "other-phone" }, 403); // the participant id is public: only the ticket's own phone may act for it
    const have = (await env.DB.prepare("SELECT COUNT(*) AS c FROM bogey WHERE eid=? AND pid=? AND pattern=? AND round=?").bind(eid, b.pid, b.pattern, round).first<{ c: number }>())?.c ?? 0;
    // A15: the phone numbers its Bogeys on a house (1, then 2). A Bogey it sends AGAIN (the answer was lost) is the same Bogey: stored once, answered with the time it was stored. An older phone sends no number: two at most, as before.
    const nth = Number.isInteger(b.n) && b.n >= 1 ? Math.min(b.n, 2) : 2, again = async () => { const o = await env.DB.prepare("SELECT at_ms FROM bogey WHERE eid=? AND pid=? AND pattern=? AND round=? ORDER BY id LIMIT 1 OFFSET ?").bind(eid, b.pid, b.pattern, round, nth - 1).first<{ at_ms: number }>(); return json({ ok: true, atMs: o?.at_ms ?? now, stored: 0 }); };
    if (have >= 2 && !(Number.isInteger(b.n) && b.n >= 1)) return json({ ok: true, atMs: now, stored: 0 }); // two are enough to put the ticket out: nothing more is written
    if (have >= nth) return again();
    if (!(await spend(env, now))) return json({ error: "Busy day. Your claim is kept on your phone and will be sent again.", stored: 0 }, 503);
    const put = await env.DB.prepare("INSERT INTO bogey(eid,pid,pattern,round,at_ms) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM bogey WHERE eid=? AND pid=? AND pattern=? AND round=?) < ?").bind(eid, b.pid, b.pattern, round, now, eid, b.pid, b.pattern, round, nth).run(); // one statement: two calls at the same moment cannot both pass the count
    if (put.meta && put.meta.changes === 0) return again();
    await bumpCv(env.DB, eid!);
    return json({ ok: true, atMs: now, stored: 1 });
  }
  if ((action === "person" || action === "forget") && req.method === "POST") { // a participant asks the organizer to see, or to delete, their own data: the organizer does it in the console (never an AI)
    if (!can(a, e, true)) return deny(a);
    if (action === "forget" && (await isHeld(env.DB, eid!))) return json({ error: "This game is on hold for legal reasons. Nothing has been deleted. Please use the Contact page.", code: "legal-hold" }, 423); // legal hold: delete nothing
    const b = await body(req);
    const ph = await phoneHash(b?.phone);
    if (!ph) return json({ error: "Enter a valid mobile number." }, 400);
    const seat = await env.DB.prepare("SELECT seq, pid, role FROM seat WHERE eid=? AND ph=?").bind(eid, ph).first<{ seq: number; pid: string; role: string | null }>();
    if (!seat) return json({ error: "That number has not joined this game." }, 404);
    if (action === "person") {
      const row = await env.DB.prepare("SELECT pii FROM participant WHERE eid=? AND pid=?").bind(eid, seat.pid).first<{ pii: string | null }>();
      const who = await openPii(env as any, row?.pii);
      return json({ ok: true, seat: seat.seq, name: who?.name ?? "", role: seat.role ?? "" });
    }
    const running = now >= roundMs(e.start_round) && now < (await endBoundMs(env as any, e));
    if (running) return json({ error: "The game is running. Please delete this person after it ends." }, 409);
    if (!(await spend(env, now, 4))) return BUSY();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM participant WHERE eid=? AND pid=?").bind(eid, seat.pid), env.DB.prepare("DELETE FROM seat WHERE eid=? AND seq=?").bind(eid, seat.seq), env.DB.prepare("DELETE FROM consent_log WHERE kind='K4' AND ref=? AND subject=?").bind(eid, seat.pid),
      env.DB.prepare("DELETE FROM claim WHERE eid=? AND pid=?").bind(eid, seat.pid), env.DB.prepare("DELETE FROM bogey WHERE eid=? AND pid=?").bind(eid, seat.pid),
      env.DB.prepare("UPDATE prize SET pii=NULL, orig=NULL, trail=NULL WHERE eid=? AND seat=?").bind(eid, seat.seq), // the prize record keeps no identity once the person asks
    ]);
    return json({ ok: true, deleted: true });
  }
  if (action === "unbind" && req.method === "POST") { // the organizer (or their AI) lets one person move their ticket to a new phone: the first device that comes back keeps it
    if (!canAi(a, e)) return deny(a);
    const b = await body(req);
    const seatNo = Number.isInteger(b?.seat) && b.seat > 0 ? (b.seat as number) : 0;
    if (a.kind === "ai" && !seatNo) return CONSOLE_ONLY(); // an AI names the ticket by its number, never by a mobile number
    // REG-S1320: in an ID-only game there is no mobile number, so the Organizer names the person by their ID (same cleaning as joining).
    let idPh = "", idHit = "";
    if (!seatNo && typeof b?.empId === "string" && b.empId.trim()) {
      const vf = verifyOf(e), idNorm = normIdFor(b.empId, vf.idKind, e);
      if (idNorm) { idHit = (await personByEmpId(env, eid!, idNorm, legacyEmpFor(b.empId, e)))?.ph ?? ""; idPh = idHit || (await empHashOf(env, idNorm)); }
    }
    // a short number can be an ID or a mobile number: the box sends it as both, and a person listed under that ID wins
    const ph = seatNo ? "" : idHit || (await phoneHash(b?.phone)) || idPh;
    if (!seatNo && !ph) return json({ error: "Enter their ID, their mobile number, or # and their ticket number." }, 400);
    if (!(await spend(env, now))) return BUSY();
    const r = seatNo ? await env.DB.prepare("UPDATE seat SET dev=NULL WHERE eid=? AND seq=?").bind(eid, seatNo).run() : await env.DB.prepare("UPDATE seat SET dev=NULL WHERE eid=? AND ph IN (?,?)").bind(eid, ph, idPh || ph).run();
    return (r.meta?.changes ?? 0) > 0 ? json({ ok: true }) : json({ error: "That number has not joined this game." }, 404);
  }
  if (action === "claims" && req.method === "POST") {
    const b = await body(req);
    const list = Array.isArray(b?.claims) ? b.claims.slice(0, 7) : null;
    if (!b || typeof b.pid !== "string" || !list) return json({ error: "Bad claim." }, 400);
    const who = await env.DB.prepare("SELECT p.pid AS pid, s.blocked AS blocked FROM participant p LEFT JOIN seat s ON s.eid=p.eid AND s.pid=p.pid WHERE p.eid=? AND p.pid=?").bind(eid, b.pid).first<{ pid: string; blocked: number | null }>();
    if (!who) return json({ error: "Not a participant of this game." }, 403);
    if (who.blocked) return json({ error: "You were removed from this game by the organizer.", code: "removed", removed: true }, 403); // the seat stays in the public list, the phone stops
    if (checkinRequired(e)) { const st = seatOfPidText(b.pid); if (!st || (await presentMsOf(env.DB, eid!, st)) === null) return json({ error: "Mark yourself present first: the check-in is on your ticket page.", code: "not-present" }, 403); } if (!(await ticketDeviceOk(env, e, eid!, b.pid, b.device))) return json({ error: "This ticket belongs to another phone.", code: "other-phone" }, 403); // the participant id is public: only the ticket's own phone may act for it
    // D2: charged only now, after the ticket's own checks, so junk posts never use an office's allowance (a paid game raises the cap to pack x 300)
    // only a person who checked in can win
    let stored = 0, late = 0;
    const toCheck: Waiting[] = []; // every claim stored by this post, extra ones too: the claim hold waits for each
    /* the game waits for everyone while these claims are checked (flag CLAIM_HOLD). The hold is a convenience: a database error while writing it must never fail a claim that is already stored, or skip the claim signal (1.17.3) */
    const hold = async () => { try { if (await startClaimHold(env, eid!, now, toCheck)) await mirrorControl(env, eid!); } catch { /* see above */ } };
    const maxRound = cfgOf(e).rounds;
    for (const c of list) {
      const round = c?.round === undefined ? 1 : c.round;
      if (!patOk(c?.pattern) || !Number.isInteger(c?.idx) || c.idx < 0 || c.idx > 89 || !Number.isInteger(round) || round < 1 || round > maxRound) continue;
      // M1 (15 Dec 2026): a repeat of a stored claim is never charged. A late repeat is still answered 409 claim-late (the player-visible contract, claim-window.test.ts), and it is answered before the full-network 429.
      const already = await env.DB.prepare("SELECT 1 AS x FROM claim WHERE eid=? AND pid=? AND pattern IN (?,?) AND round=? AND idx=?").bind(eid, b.pid, c.pattern, `${c.pattern}~${c.idx}`, round, c.idx).first();
      {
        const cw = claimWindowOf(cfgOf(e)); const nextAt = c.idx + cw <= 89 ? await callTimeMs(env as any, e, round, c.idx + cw) : await (async () => { const last = await callTimeMs(env as any, e, round, 89); return last === null ? null : last + (cfgOf(e).callMode === "host" ? 12 : Number(e.call_seconds)) * 1000; })(); // the last number of a round closes one gap (12.000 s) after it is announced; null: a Host who has not pressed yet, a game that was ended
        if (nextAt !== null && now >= nextAt) { // a late claim: refused with the friendly 409; it stores no row, so it is not charged
          if (already) { late++; continue; } // a late repeat of a stored claim: 409 claim-late, the earlier row stays, nothing charged
          // 17 Dec 2026 (audit P05-A2 m2): a late claim can never be stored, so it gets the 409 "stop sending", never the 429 "try later", even when the network is full
          late++; await noteLateClaim(env.DB, eid!, b.pid, String(c.pattern), now); continue; } // a late claim stores no row, so it is not charged (M1: charge only rows actually stored)
      }
      if (already) continue; // a repeat of a stored claim: stored once, never charged
      // D-22 (REG-S1205): the per-ticket bound is for first claims; extra claims of a taken slot have their own bound below.
      const slotTaken = await env.DB.prepare("SELECT 1 AS x FROM claim WHERE eid=? AND pid=? AND pattern=? AND round=?").bind(eid, b.pid, c.pattern, round).first();
      if (!slotTaken) { const base = String(c.pattern).split("@")[0]; /* AZ2 M1 (14 Dec 2026): house, house@1 and house@2 are one house for the bound */ const have = await env.DB.prepare("SELECT COUNT(*) AS c FROM claim WHERE eid=? AND pid=? AND (pattern=? OR pattern=? OR pattern=?) AND round=?").bind(eid, b.pid, base, base + "@1", base + "@2", round).first<{ c: number }>(); if ((have?.c ?? 0) >= Math.max(1, Math.min(3, cfgOf(e).tickets ?? 1))) continue; } // per-ticket bound (13 Dec 2026, PR 69 audit B2): a person may hold at most one stored claim per ticket for each house and round, so junk rows for numbers they never won are not stored or charged
      // 13 Dec 2026 (N4): the full-network check comes AFTER the repeat and late-claim answers, so a repeat is still answered as already stored
      if (await writeOverFull(env, req, now, "claims", (await floorOf(env, e)) * 300)) { // the rows stored so far get the same hold and clock bump as the normal path (13 Dec 2026, AZ1)
        if (stored > 0) { await hold(); await bumpCv(env.DB, eid!); }
        return dayLimit429(now, claimLimitText(stored), stored); } // read only: charged once a claim is really stored
      if (!(await spend(env, now))) { if (stored > 0) await hold(); return json({ error: "Busy day. Your claim is kept on your phone and will be sent again.", stored }, 503); } // rows already stored were charged one by one // a refusal from the shared budget still charges the rows stored before it
      // D-22 (REG-S1205): a stored claim is NEVER changed: the server holds no numbers, so it cannot show either one false. A different claim for a taken slot is kept beside it
      // under "<house>~<call>" (at most CLAIM_EXTRAS of them), and settlement counts whichever names the call at which the ticket really completed. Each insert is one statement.
      let r = await env.DB.prepare("INSERT OR IGNORE INTO claim(eid,pid,pattern,round,idx,at_ms) VALUES(?,?,?,?,?,?)").bind(eid, b.pid, c.pattern, round, c.idx, now).run();
      if (!(r.meta?.changes ?? 0)) r = await env.DB.prepare("INSERT OR IGNORE INTO claim(eid,pid,pattern,round,idx,at_ms) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM claim WHERE eid=? AND pid=? AND round=? AND pattern LIKE ?) < ?").bind(eid, b.pid, `${c.pattern}~${c.idx}`, round, c.idx, now, eid, b.pid, round, `${c.pattern}~%`, CLAIM_EXTRAS).run();
      const got = r.meta?.changes ?? 0; stored += got; // a claim sent twice is stored once
      if (got > 0) toCheck.push({ pid: b.pid, pattern: c.pattern, round, n: Math.max(1, c.pattern === "lucky" ? cfgOf(e).breaks.filter((x) => x.kind === "lucky").length : linesFor(cfgOf(e).rewards, c.pattern).length) });
      if (got > 0) await writeCharge(env, req, now, "claims", got); // 17 Dec 2026 (audit P05-A2 m1): charged per row, inside the loop, so the allowance is checked against the real count for every row of this POST
    }
    if (stored) await hold();
    if (stored || late) await bumpCv(env.DB, eid!);
    if (late && !stored) return json({ error: claimLateText(claimWindowOf(cfgOf(e))), code: "claim-late", stored: 0, atMs: now }, 409); // nothing was recorded: the phone says it kindly and stops sending it
    // one charge per stored row (charged above, before the clock bump): a POST of 7 new claims adds 7 // charged only when this post stored something new
    return json({ ok: true, stored, ...(late ? { late } : {}), atMs: now }); // atMs: the store's clock, the time that decides whether the claim came before the next number
  }
  if (action === "results" && req.method === "GET") {
    const r = await env.DB.prepare("SELECT pattern,ordinal,round,idx,pids FROM settled WHERE eid=? ORDER BY round, pattern, ordinal").bind(eid).all<any>();
    // public: counts only, no ids. The exceptions are a lucky draw and Unlucky, whose winners are shown by their opaque ticket ids so each phone can tell whether it won,
    // and every house in a game where people who finish on the same number take the next positions (a phone must be told which of them won which position; the ids are the same opaque ticket ids as in the public seat list, never names or numbers)
    const turns = cfgOf(e).ties === "next";
    return json({ results: (r.results ?? []).map((x: any) => ({ pattern: x.pattern, ordinal: x.ordinal, round: x.round, idx: x.idx, count: JSON.parse(x.pids).length, tickets: (JSON.parse(x.pids) as string[]).slice(0, 5).map((p) => Number(seatOfPidText(p))).filter((n) => Number.isInteger(n) && n > 0), ...(x.pattern === "lucky" || x.pattern === "unlucky" || turns ? { winners: JSON.parse(x.pids) } : {}) })) });
  }
  if (action === "info" && req.method === "GET") return json({ ...(await rehearsalFacts(env, e, now)), ...(await endedAtOf(env, e, now)), ...(cancelled ? { cancelled: true, message: "This game was cancelled by the organizer.", cancelledMs: e.cancelled_ms } : {}), ...(didNotStart ? { message: DNS_MSG } : {}), ...(isDraft ? { draft: true } : {}), ...(unpaid && !isDraft ? { ...(can(a, e) ? { unpaid: true } : {}), locked } : {}), ...(!unpaid && can(a, e) ? { paid: true } : {}), /* 1.17.11 (F4): the info answer SAYS paid:true to the organizer side; the page counts a game as paid only on this word, never on a missing unpaid flag */
    waitingFor: locked ? "organizer" : null, didNotStart, erasureMs: await erasureOf(env, e, now), ...(await creditFields(env, a, e, unpaid && !cancelled && !didNotStart, now)), ...(!unpaid && !cancelled && can(a, e) ? { moveUntilMs: await paidWindowEndMs(env.DB, e.id) } : {}), startMs: roundMs(e.start_round), cap: e.cap, startRound: e.start_round, callSeconds: e.call_seconds, trackClaims: tracks(e), controlUrl: controlUrl(env, e.id), whoCanJoin: e.closed ? "list" : "anyone", ...pub(e, true) });

  // everything below is for the organizer (or their AI, where allowed)
  if (action === "announce" && req.method === "POST") { // a message to every phone and the big screen. Organizer, their AI or a co-host; never a stranger
    if (!can(a, e)) return deny(a);
    if (isDraft) return json({ error: "Publish the game first. Nobody can see a draft." }, 400);
    const b = await body(req, 2_048);
    const text = typeof b?.text === "string" ? b.text.replace(/[<>`]/g, "").replace(/\s+/g, " ").trim() : null;
    if (text === null) return json({ error: "Write the message to send." }, 400);
    if (text.length > 160) return json({ error: `A message can be at most 160 characters. Yours has ${text.length}. Please shorten it.`, code: "too-long" }, 400); // refused, not silently cut: guests would read half a sentence
    const last = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`ann/${eid}`).first<{ v: string }>();
    if (last && now - (JSON.parse(last.v).at ?? 0) < 5_000) return json({ error: "Please wait a few seconds before sending another message." }, 429);
    if (!(await spend(env, now))) return BUSY();
    if (!text) { await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`ann/${eid}`).run(); return json({ ok: true, cleared: true }); }
    const ann = { id: randHex(4), text, at: now };
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`ann/${eid}`, JSON.stringify(ann)).run();
    const live = !!(await readPublished(d1kv(env), eid!)); // phones read the message with the pause file, which exists once the organizer's console has been opened
    return json({ ok: true, sent: ann, ...(live ? { reachesPhonesWithin: "about a minute, on games with pause available" } : { reachesPhones: false, note: "Saved, but it will not reach the phones yet: open the organizer console on this game once (it prepares the screen the phones read), then send it again." }) });
  }
  if (action === "summary" && req.method === "GET") { // one read-back of everything saved, so the organizer's AI can confirm it with them
    if (!can(a, e)) return deny(a);
    const n = (await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 0;
    const c = cfgOf(e), origin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin;
    const demoGame = !!c.demo;
    const upgradeOpen = demoGame && !cancelled && !didNotStart && (env as { PAY_VIA_CONSOLE?: string }).PAY_VIA_CONSOLE !== "0"
      && !(await env.DB.prepare("SELECT 1 AS x FROM life WHERE eid=? AND end_ms IS NOT NULL AND end_ms<=?").bind(e.id, now).first())
      && (await realEndMs(env as any, e, now)) === null; // ended early (Stop, all prizes awarded): no upgrade from that moment
    // the pay link is given already for a draft (the organizer pays after publishing, but the AI must be able to hand it over now); the game link and the number screen only exist once published
    // The payment page address and amount: only while this game is published, unpaid and can still be paid for.
    const owed = payInfo(gamePayLink(consolePayUrl(env), e.id), { cap: e.cap, published: !isDraft, unpaid, cancelled, ended: didNotStart, demo: demoGame, confirming: payment.status === "confirming" });
    const links = { console: `${origin}/zc.html?e=${e.id}`, ...(isDraft ? { publishHandover: `${origin}/zc.html?e=${e.id}&do=publish` } : { guest: `${origin}/z.html?e=${e.id}`, bigScreen: `${origin}/big.html?e=${e.id}` }), ...(owed ? { pay: owed.payUrl } : {}), ...(demoGame && !isDraft ? { makeRealGame: consolePayUrl(env) } : {}), testBrandMoment: `${origin}/preview.html`, demo: `${origin}/demo.html` };
    const nextSteps = [
      { step: "Name the prizes", who: "the organizer, or the AI if told what each prize is", done: c.rewards.some((r) => r.text.length > 0) },
      { step: demoGame ? "Publish: the organizer confirms their e-mail and mobile and taps once. A DEMO GAME starts without any payment" : "Publish: the organizer confirms their e-mail and mobile and taps once", who: "the organizer", done: !isDraft, ...(isDraft ? { link: `${origin}/zc.html?e=${e.id}&do=publish` } : {}) },
      // a demo game: the bigger size is offered only while it can still be paid for (not ended or cancelled, payments open), and names who can pay
      ...(demoGame ? (upgradeOpen ? [{ step: `Optional: make it a real game (this is a DEMO GAME for up to ${DEMO_CAP} people). ${payViaConsoleOn(env as { PAY_VIA_CONSOLE?: string }) ? "The Organizer chooses the bigger size in step 8 and pays in the console" : "Choose the number of people and pay"} before the game ends; the game then carries on as a real game`, who: payViaConsoleOn(env as { PAY_VIA_CONSOLE?: string }) ? "the organizer" : "the organizer, a Host or a Co-host", done: false, ...(!isDraft ? { link: links.makeRealGame } : {}) }] : [])
        : [{ step: "Pay (the game does not begin until it is paid)", who: "the organizer, a Host or a Co-host", done: !isDraft && !unpaid, ...(owed ? { link: owed.payUrl, amount: owed.payAmount.words, startsAt: istTime(roundMs(e.start_round)), canPayUntil: istTime(await erasureOf(env, e, now)) } : {}) }]),
      { step: "Share the game link and load the guest list", who: "the organizer", done: n > 0 },
    ];
    const cpv = cancelled ? await cancelPreview(env as PayEnv, e, now) : null; // what a cancelled game left in the account (credit, never a refund)
    const startPending = !!(await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`startpending/${e.id}`).first());
    const creditNow = mayPay(a, e) && unpaid && !cancelled && !didNotStart ? await activeCreditSummary(env.DB, e.org!, now) : null;
    return json({ id: e.id, ...(cancelled ? { cancelled: true, cancelledMs: e.cancelled_ms, cancelledBy: e.cancelled_by, cancelCredit: cpv?.credit ?? null, ...(cpv && e.pack !== 0 ? { rescheduleUntilMs: cpv.rescheduleUntilMs, canReschedule: cpv.canReschedule, ...(cpv.consoleCredit ? { consoleCredit: true, rescheduleReason: cpv.rescheduleReason } : {}) } : {}) } : {}),
      waitingFor: locked ? "organizer" : null, didNotStart, erasureMs: await erasureOf(env, e, now), ...(startPending ? { startPending: true } : {}),
      credit: creditNow ? creditNow.activeTotalInr : null, creditExpiresMs: creditNow ? creditNow.nextExpiryMs : null, creditApplied: creditNow ? await creditAppliedFor(env.DB, e.id) : null, payable: creditNow ? payablePublic(await adjustAnyCur(env.DB, e.id, packOf(e.cap))) : null,
      status: didNotStart ? "did not start (closed)" : cancelled ? "cancelled by the organizer" : isDraft ? (demoGame ? "draft (DEMO GAME, Free up to 10 people)" : "draft") : demoGame ? "published, DEMO GAME (Free up to 10 people; no payment needed)" : unpaid ? (locked ? "published, NOT PAID, held because the start time passed" : "published, payment due before the start") : "published and paid",
      ...(demoGame ? { demo: true, demoCap: DEMO_CAP } : {}),
      startsAtIST: istTime(roundMs(e.start_round)), startMs: roundMs(e.start_round), startRound: e.start_round, callSeconds: e.call_seconds, limit: e.cap, closed: !!e.closed, whoCanJoin: e.closed ? "list" : "anyone", coHostLimit: e.cohost_limit ?? COHOST_LIMIT_DEFAULT, guestInvites: cfgOf(e).invites,
      ...(c.prizePlan ? { prizePlan: c.prizePlan } : {}), tickets: c.tickets, ties: c.ties ?? "share", rounds: c.rounds, rewards: c.rewards, breaks: c.breaks, opening: c.opening, closing: c.closing, invites: c.invites, verify: c.verify ?? "mobile", employeesOnly: !!c.employeesOnly, idKind: c.idKind === "email" ? "email" : "emp", callMode: c.callMode ?? "auto", startMode: c.startMode ?? "auto", afterPrizes: c.keepCalling ? "keep" : "end", ...(c.claimWindow ? { claimWindow: c.claimWindow } : {}), brandMomentsAllowed: brandMomentsFor(c.tickets), participants: n, ...(c.name ? { name: c.name } : {}), ...(c.brand ? { brand: c.brand } : {}),
      paid: !unpaid, payment, ...(unpaid ? { pack: PACKS.find((x) => x[0] >= e.cap)?.[0] ?? null, priceInr: PACKS.find((x) => x[0] >= e.cap) ? price(PACKS.find((x) => x[0] >= e.cap)![0], "INR").total : null, startsAt: istTime(roundMs(e.start_round)), payUntil: istTime(await erasureOf(env, e, now)) } : { pack: e.pack }),
      gameMinutes: Math.round((90 * e.call_seconds * c.rounds + c.breaks.reduce((t: number, b: any) => t + b.seconds, 0) + (c.rounds - 1) * 90) / 60),
      links, nextSteps, consoleUrl: `${origin}/zc.html?e=${e.id}`, ...(isDraft ? {} : { shareUrl: `${origin}/z.html?e=${e.id}` }), ...(owed ?? {}) });
  }
  if (action === "publish" && req.method === "POST") { // free: the organizer confirms their details, shares the link, and pays before the start (or it will not begin)
    const origin = (env as PayEnv).PUBLIC_ORIGIN ?? new URL(req.url).origin;
    const payUrl = gamePayLink(consolePayUrl(env), eid!), shareUrl = `${origin}/z.html?e=${eid}`;
    const demo = isDemo(e);
    const publishDemo = demo;
    const owedAt = (published: boolean, unpaidNow: boolean) => payInfo(payUrl, { cap: e.cap, published, unpaid: unpaidNow, cancelled: !!e.cancelled_ms, ended: !!e.unplayed_ms, demo: publishDemo, confirming: payment.status === "confirming" });
    if (a.kind === "ai" && can(a, e)) return json({ ok: true, published: !isDraft, needsOrganizer: isDraft, ...(demo ? { demo: true } : {}), ...(isDraft ? { consoleUrl: `${origin}/zc.html?e=${eid}` } : { ...(owedAt(!isDraft, unpaid) ?? {}), shareUrl }), message: isDraft
      ? (demo ? "Everything is ready. This is a game for up to 10 people (Free up to 10 people). Please give this link to the organizer: they open it, confirm their email and mobile number and press Publish. Nothing is paid: a demo game starts without payment. The organizer can make it a real game at any time from the Pay step (choose the number of people and pay). The AI never publishes or pays." : "Everything is ready. Please give this link to the organizer: they open it, confirm their email and mobile number and press Publish. After publishing, the game does not begin until it is paid for (any time until the guest data is auto-deleted; a late payment starts the game 2 minutes after it is confirmed). The organizer does both themself: the AI never publishes or pays.")
      : demo ? "It is published as a game for up to 10 people (Free up to 10 people). It starts without payment. To make it bigger the organizer chooses the number of people and pays in their console." : unpaid ? `It is published. The game does not begin until it is paid for (any time until the guest data is auto-deleted; a late payment starts it 2 minutes after confirmation). Show the organizer the payment page address (payUrl) with the amount to pay${owedAt(true, true) ? ": " + owedAt(true, true)!.payAmount.words : ""}; they open it and pay themself. You never pay.` : "Already published and paid." });
    if (!can(a, e, true)) return deny(a);
    if (!isDraft) { // already published (for example the game was paid for first): the organizer's confirmed e-mail and mobile number are still kept if they have none on file, because the end-of-game report is sent to that e-mail
      const pb0 = await body(req); const ce = typeof pb0?.email === "string" ? strictAccountEmail(pb0.email) : "", cp = String(pb0?.phone ?? "").replace(/\D/g, "");
      if (pb0 && !consentMissing(pb0, "K1") && ce && cp.length >= 8 && cp.length <= 17 && cleanPhone(pb0.phone).ok && !(await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`contact/${eid}`).first())) {
        await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO NOTHING").bind(`contact/${eid}`, JSON.stringify({ email: ce, phone: cp.slice(-10) })).run();
      }
      // held for payment before, and the organizer has a free or bought pack now (for example a demo link opened after the first Publish): the pack is used now, exactly as on the first Publish (found with a real prospect)
      let nowPaid = !unpaid;
      if (unpaid && !demo && e.org) {
        const ent2 = await env.DB.prepare("SELECT id, pack FROM entitlement WHERE org=? AND eid IS NULL AND pack>=? ORDER BY pack, created_ms LIMIT 1").bind(e.org, e.cap).first<{ id: string; pack: number }>();
        if (ent2 && (await spend(env, now, 4))) {
          await env.DB.batch([
            env.DB.prepare("UPDATE engagement SET pack=? WHERE id=? AND pack=0").bind(ent2.pack, eid),
            env.DB.prepare("UPDATE entitlement SET eid=? WHERE id=? AND eid IS NULL").bind(eid, ent2.id),
          ]);
          nowPaid = true;
        }
      }
      { // a Publish whose confirmation e-mail was lost to a passing database hiccup: the e-mail is still owed (recorded in the same step as the publish), so it goes out now, once
        const owed = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`mailowed/${eid}`).first<{ v: string }>();
        if (owed) { const m = JSON.parse(owed.v) as { to: string; subject: string; text: string }; await sendMail(env as PayEnv, env.DB, m.to, m.subject, m.text, now, { idem: `pubmail-${eid}` }); await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`mailowed/${eid}`).run(); }
      }
      return json({ ok: true, published: true, already: true, paid: nowPaid, ...(demo ? { demo: true } : {}), startMs: roundMs(e.start_round), ...(owedAt(true, !nowPaid) ?? {}), shareUrl });
    }
    // the organizer confirms (and may correct) their email and mobile number
    const pb = await body(req);
    { const cm = consentMissing(pb, "K1"); if (cm) return cm; } // K1: the Terms box and the organizer's promise, checked here on the server
    const cEmail = typeof pb?.email === "string" ? strictAccountEmail(pb.email) : "", cPhone = String(pb?.phone ?? "").replace(/\D/g, "");
    if (!cEmail) return json({ error: "Please confirm a valid email address." }, 400);
    if (cPhone.length < 8 || cPhone.length > 17 || !cleanPhone(pb?.phone).ok) return json({ error: "Please confirm a valid mobile number. " + (cleanPhone(pb?.phone) as any).why }, 400);
    if (roundMs(e.start_round) <= now || (await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`startpending/${eid}`).first())) return json({ error: "The start time has passed or has not been chosen. Please choose a new start time first.", code: "start-pending" }, 400);
    if (demo && e.cap > DEMO_CAP) return json({ error: DEMO_CAP_MSG, code: "demo-cap" }, 400); // cannot happen through create/settings; a plain refusal if it ever does
    const ent = demo ? null : await env.DB.prepare("SELECT id, pack FROM entitlement WHERE org=? AND eid IS NULL AND pack>=? ORDER BY pack, created_ms LIMIT 1").bind(e.org, e.cap).first<{ id: string; pack: number }>(); // a demo never uses up a bought pack
    const free = demo || (!ent && freeLaunch(env as PayEnv) && e.cap <= FREE_CAP); // a DEMO GAME publishes free (pack = its own size, nothing bought, never held for payment); the optional FREE_LAUNCH switch does the same for small engagements while the gateway is off
    if (!(await spend(env, now, 4))) return BUSY();
    const paid = !!(ent || free), startMs = roundMs(e.start_round);
    const mailSubject = demo ? `Your game ${eid} is published (Free up to 10 people, it starts ${istTime(startMs)})` : paid ? `Your game ${eid} is published and paid` : `Your game ${eid} is published: payment pending (it starts ${istTime(startMs)})`,
      mailText = demo ? `Your game ${eid} is live. It is for up to ${e.cap} people (Free up to 10 people), and it starts on time without any payment.\n\nShare this link: ${shareUrl}\n\nWant more people? Before your game ends, choose a bigger size (100 people or more) in step 8 of your game, then pay in your console; the game carries on: ${payUrl}\n\nBig screen for the room: ${origin}/big.html?e=${eid}` : `Your game ${eid} is live.\n\nShare this link: ${shareUrl}\n\n${paid ? "" : `Payment pending: the game does not begin until it is paid for. You can pay at any time until the guest data is auto-deleted; if you pay late, the first number comes 2 minutes after the payment is confirmed (about 2 minutes to pay): ${payUrl}\n\n`}Big screen for the room: ${origin}/big.html?e=${eid}`;
    const pubRes: any = await env.DB.batch([
      env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`contact/${eid}`, JSON.stringify({ email: cEmail, phone: cPhone.slice(-10) })),
      // "e-mail owed": same all-or-nothing step as the publish, deleted once the mail is handed over. Written only by the request that really publishes (placed BEFORE the pub row, which makes the NOT EXISTS test true only for the first), so a second tab at the same moment neither re-creates a marker nor sends a second mail.
      env.DB.prepare("INSERT OR REPLACE INTO kv(k,v) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM kv WHERE k=?)").bind(`mailowed/${eid}`, JSON.stringify({ to: cEmail, subject: mailSubject, text: mailText }), `pub/${eid}`),
      env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`pub/${eid}`, String(now)),
      ...(ent || free ? [env.DB.prepare("UPDATE engagement SET pack=? WHERE id=? AND pack=0").bind(ent?.pack ?? e.cap, eid)] : []),
      ...(ent ? [env.DB.prepare("UPDATE entitlement SET eid=? WHERE id=? AND eid IS NULL").bind(eid, ent.id)] : []),
      await consentStatement(env.DB, { subject: e.org ?? "platform", kind: "K1", ref: eid!, now }), // the K1 record is part of the same all-or-nothing step (a repeat after a later hiccup used to skip it)
    ]);
    const iPublished = (pubRes?.[2]?.meta?.changes ?? 1) !== 0; // 0 = another tab published this game a moment ago: that request sends the mail and counts the funnel step
    if (!iPublished) return json({ ok: true, published: true, already: true, paid, ...(demo ? { demo: true } : {}), startMs, payUrl, shareUrl });
    try { await recordFunnelForOrg(env as VisitEnv, e.org, "published", now); } catch { /* a statistic only: never a reason to repeat the publish */ }
    await sendMail(env as PayEnv, env.DB, cEmail, mailSubject, mailText, now, { idem: `pubmail-${eid}` }); // same key on a repeat: the mail service sends it once
    await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`mailowed/${eid}`).run(); // sent: nothing is owed any more
    return json({ ok: true, published: true, paid, ...(demo ? { demo: true, free: true } : {}), startMs, ...(owedAt(true, !paid) ?? {}), shareUrl, confirmed: { email: cEmail, phone: cPhone.slice(-10) } });
  }
  const canRead = can(a, e) || (a.kind === "cohost" && !!a.org && e.org === a.org && (!a.eid || a.eid === e.id)); // a Co-host may READ the live panels (ticket numbers only); controls stay with the Organizer and Hosts
  if (action === "claims" && req.method === "GET") {
    if (!canRead) return deny(a);
    const r = await env.DB.prepare("SELECT pid,pattern,round,idx,at_ms AS atMs FROM claim WHERE eid=? ORDER BY round,idx,pid").bind(eid).all<any>();
    const b = await env.DB.prepare("SELECT pid,pattern,round,at_ms AS atMs FROM bogey WHERE eid=? ORDER BY at_ms").bind(eid).all<any>();
    const lateRow = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`claimlate/${eid}`).first<{ v: string }>(); let tooLate: any[] = []; try { tooLate = lateRow ? JSON.parse(lateRow.v) : []; } catch { tooLate = []; }
    return json({ tooLate: tooLate.map((x) => ({ ticket: x.t, pattern: x.p, atMs: x.at })), claims: [...(r.results ?? []).map((x: any) => ({ ...x, pattern: houseOfRow(x.pattern) })), ...(b.results ?? []).map((x: any) => ({ ...x, idx: -1, bogey: true }))] }); // the Bogeys ride along, flagged: the console settles exactly as the phones do
  }
  if (action === "participants" && req.method === "GET") {
    if (!can(a, e)) return deny(a);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || PAGE, 1), PAGE), offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);
    const r = await env.DB.prepare("SELECT p.pid AS pid, COALESCE(s.jr,0) AS jr, s.role AS role, s.inv AS inv, s.cat AS cat, s.blocked AS removed FROM participant p LEFT JOIN seat s ON s.eid=p.eid AND s.pid=p.pid WHERE p.eid=? ORDER BY p.joined_ms, p.pid LIMIT ? OFFSET ?").bind(eid, limit, offset).all<any>(); // ids only: names are sealed and are opened one small batch at a time (see /names)
    const total = (await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 0; // every row, for paging: a removed seat stays in the list (the console works the winners out exactly as the phones do)
    const inGame = (await env.DB.prepare(`SELECT ${SEATED_SQL} AS c`).bind(eid).first<{ c: number }>())?.c ?? 0; // the people who hold a place now (D4): a person removed after the start is flagged `removed` and not counted
    const rows = (r.results ?? []).map((x: any) => { if (x.removed === 1) x.removed = true; else delete x.removed; return x; });
    return json({ participants: rows, total, inGame, offset, limit, closed: !!e.closed, cap: e.cap, ...pub(e) });
  }
  if (action === "names" && req.method === "GET") { // the organizer's console asks for the names of a few people (winners); never a whole list in one request
    if (!can(a, e, true)) return deny(a);
    const ids = (url.searchParams.get("pids") ?? "").split(",").filter((x) => /^[0-9a-z]{3,40}$/.test(x)).slice(0, 60);
    const out: Record<string, string> = {};
    for (const id of ids) { const r = await env.DB.prepare("SELECT pii FROM participant WHERE eid=? AND pid=?").bind(eid, id).first<{ pii: string | null }>(); const o = await openPii(env, r?.pii); if (o?.name) out[id] = o.name; }
    return json({ names: out });
  }
  if (action === "mark" && req.method === "POST") { // the organizer says which seat is the organizer's, a host's or a co-host's: they may play, are flagged in the report, stay out of lucky draws and may invite without a limit
    if (!canAi(a, e)) return deny(a);
    const b = await body(req);
    const seatNo = Number.isInteger(b?.seat) && b.seat > 0 ? (b.seat as number) : 0;
    if (a.kind === "ai" && !seatNo) return CONSOLE_ONLY();
    const ph = seatNo ? "" : await phoneHash(b?.phone);
    const role = b?.role === "none" ? null : ["organizer", "host", "co-host"].includes(b?.role) ? b.role : undefined;
    if ((!ph && !seatNo) || role === undefined) return json({ error: "Give the ticket number (or the mobile number) and a role (organizer, host, co-host or none)." }, 400);
    if (now >= roundMs(e.start_round + GRACE_ROUNDS)) return json({ error: "Flag your own team before the game begins. Every phone draws the lucky winners from the same list, so it cannot change once the game has started." }, 409);
    if (!(await spend(env, now))) return BUSY();
    const r = seatNo ? await env.DB.prepare("UPDATE seat SET role=? WHERE eid=? AND seq=?").bind(role, eid, seatNo).run() : await env.DB.prepare("UPDATE seat SET role=? WHERE eid=? AND ph=?").bind(role, eid, ph).run();
    return (r.meta?.changes ?? 0) > 0 ? json({ ok: true }) : json({ error: "That number has not joined yet. Ask them to open the game link first." }, 404);
  }
  if (action === "checkin" && (req.method === "GET" || req.method === "POST")) return checkinRoute({ env, e, eid: eid!, now, startMs: roundMs(e.start_round), json, spend: (n = 1) => spend(env, now, n), busy: BUSY, body, req, url, called: async () => (await lateNow()) > 0 });
  if (action === "checkins" && req.method === "GET") { if (!can(a, e)) return deny(a); return presenceRoute(env, eid!, json); } // the organizer, a Host or a Co-host: how many have checked in now (its own path: "presence" above is the phones-listening count and used to answer first, so this card read "Present: undefined of undefined")
  if (action === "invites" && req.method === "GET") { // how many people this participant has invited so far (their own id is the key to ask)
    const pid = url.searchParams.get("pid") ?? "";
    const me = await env.DB.prepare("SELECT seq, role, inv, blocked FROM seat WHERE eid=? AND pid=?").bind(eid, pid).first<{ seq: number; role: string | null; inv: number | null; blocked: number | null }>();
    if (!me) return json({ error: "Not a participant of this game." }, 403);
    if (!(await ticketDeviceOk(env, e, eid!, pid, url.searchParams.get("device") || req.headers.get("x-ct-dev")))) return json({ error: "This ticket belongs to another phone.", code: "other-phone" }, 403);
    const c = cfgOf(e).invites;
    const used = Math.max((await env.DB.prepare("SELECT COUNT(*) AS c FROM seat WHERE eid=? AND inv=?").bind(eid, me.seq).first<{ c: number }>())?.c ?? 0, await listCount(env.DB, eid!, "s:" + me.seq)); // people on their list (joined or not) or seats under them
    return json({ on: !!c?.on, per: c?.per ?? 0, used, unlimited: !!me.role, canInvite: !me.blocked && (!!me.role || me.inv === null), seat: me.seq, cats: c?.cats ?? [], removed: !!me.blocked, whoCanJoin: e.closed ? "list" : "anyone" });
  }
  if (action === "life" && req.method === "GET") { // the organizer's view of when the game ends and when each kind of data is deleted
    if (!can(a, e)) return deny(a);
    const l = await env.DB.prepare("SELECT * FROM life WHERE eid=?").bind(eid).first<any>();
    const end = l && l.end_src === "phones" ? l.end_ms : await endBoundMs(env, e);
    return json({ endMs: end, endSrc: l?.end_src ?? "schedule", reportSent: !!l?.report_ms, reportState: l?.report_state ?? null, purged: !!l?.purged_ms, personalDeleteAtMs: personalDeleteAt(end), fullDeleteAtMs: fullDeleteAt(end), started: now >= roundMs(e.start_round + GRACE_ROUNDS) });
  }
  if (action === "won" && req.method === "POST") return acceptWon(env, e, eid!, await body(req), now, json, spend);
  if (action === "over" && req.method === "POST") { // D2: "over" is sent once per phone, so a small daily allowance per network is ample
    if (await writeOverFull(env, req, now, "over", (await floorOf(env, e)) * 3)) return dayLimit429(now, DAY_LIMIT_MSG + " Your report was NOT counted.");
    const ovBefore = await overvoteCount(env, eid!);
    const res = await acceptOver(env, e, eid!, await body(req), now, json, spend);
    if (res.ok && (await overvoteCount(env, eid!)) > ovBefore) await writeCharge(env, req, now, "over"); // charged only when a new over report was written: not before the game ended, not a repeat
    return res;
  }
  if (action === "settle" && req.method === "POST") return json({ error: "Winners are decided by the software, from the public numbers, when several phones agree. Nobody can post or change them." }, 403);
  if (action === "reportlink" && req.method === "POST") { // the organizer replaces the report link (lost it, shared it by mistake): the old link stops at once. Never an AI or a co-host.
    if (!can(a, e, true)) return deny(a);
    if (!(await spend(env, now, 2))) return BUSY();
    await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`rptsalt/${eid}`, randHex(12)).run();
    return json({ ok: true, url: await reportLink(env as any, eid!) });
  }
  if (action === "reportlink" && req.method === "GET") { // the organizer's / co-host's way to the report page (the PDF is made on their own device)
    if (!can(a, e)) return deny(a);
    const life = await env.DB.prepare("SELECT report_ms FROM life WHERE eid=?").bind(eid).first<{ report_ms: number | null }>();
    const st = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(`rpt/${eid}`).first<{ v: string }>();
    const stage = st ? (JSON.parse(st.v).stage as string) : null;
    const ready = stage === "send" || stage === "done";
    if (a.kind === "ai" || a.viaLink) return json({ ready, sent: !!life?.report_ms, url: null, note: "The report holds every participant's name and number, so its address goes only to the organizer (it is e-mailed to them). Tell them to open their e-mail or their console." }); // the address is a key to personal data: it never travels through an outside AI (an Organizer-AI key, or a Host key used through an AI work link, a.viaLink)
    return json({ ready, sent: !!life?.report_ms, url: ready ? await reportLink(env as any, eid!) : null });
  }
  if (action === "vote" && req.method === "POST") { // D2: a vote is a few per phone a round; the allowance is per network, raised for a paid office
    if (await writeOverFull(env, req, now, "vote", Math.max((await floorOf(env, e)) * 60, 40 * (Number(e.cap) || 0)))) return dayLimit429(now, DAY_LIMIT_MSG + " Your vote was NOT counted."); // 17 Dec 2026 (PM decision, audit P05-A2 F2): every game gets 40 vote rows a seat a UTC day, so a 100-seat free game has 4000
    return chargedWhenOk(acceptVotes(env as any, e, eid!, await body(req, 65_536), now, json, spend), env, req, now, "vote");
  }
  // A participant may add or change the optional name until the first number is called; after that it is refused. GET shows the saved name (without the location).
  if (action === "myname" && (req.method === "GET" || req.method === "POST")) {
    const b = req.method === "POST" ? await body(req) : { pid: url.searchParams.get("pid"), device: url.searchParams.get("device") };
    if ((cfgOf(e).verify ?? "mobile") === "id") return json({ error: "This game does not ask for a name." }, 400);
    if (!b || typeof b.pid !== "string" || !(await ticketDeviceOk(env, e, eid!, b.pid, b.device))) return json({ error: "This ticket belongs to another phone.", code: "other-phone" }, 403);
    const row = await env.DB.prepare("SELECT pii FROM participant WHERE eid=? AND pid=?").bind(eid, b.pid).first<{ pii: string | null }>();
    const old = await openPii(env, row?.pii);
    if (!old) return json({ error: "Your name could not be saved." }, 404);
    if (req.method === "GET") return json({ name: splitPlace(old.name).name });
    if ((await lateNow()) > 0) return json({ error: "The first number has been called, so the name can no longer be changed.", code: "name-locked" }, 409);
    const typed = cleanName(b.name);
    if (!typed && splitPlace(old.name).place) return json({ error: "Please type your name." }, 400); // the location was asked with a name: an empty box must not drop it
    const next = typed ? cleanName(withPlace(typed, old.name)) : null;
    if (!(await spend(env, now))) return BUSY();
    await env.DB.prepare("UPDATE participant SET pii=?, name=NULL WHERE eid=? AND pid=?").bind(await sealPii(env, { ...old, name: next }), eid, b.pid).run();
    return json({ ok: true, name: splitPlace(next).name });
  }
  if (action === "confirm" && req.method === "POST") return confirmPrize(env as any, eid!, await body(req), now, json, spend);
  if (action === "myprizes" && req.method === "GET") return myPrizes(env as any, eid!, url, json);
  if (action === "prizes" && req.method === "GET") { if (!can(a, e)) return deny(a); const outside = a.kind === "ai" || a.scopeKind === "lh" || (a.kind === "host" && req.headers.get("x-ct-link") === "1"); return listPrizes(env as any, eid!, json, outside, !outside && !owner28On(e) && (a.plat || a.kind === "master" || a.kind === "host"), owner28On(e)); } // an AI (or a co-host's AI link) sees ticket numbers only
  if (action === "override" && req.method === "POST") { if (!can(a, e) || !(a.plat || a.kind === "master" || a.kind === "host")) return deny(a); if (owner28On(e)) return json({ error: WINNER_FIXED_MSG, code: "winner-fixed" }, 403); return overridePrize(env as any, eid!, await body(req), a.kind, now, json, spend); } // the organizer (or a Host) has the final say on who receives a prize
  if (action === "prizegiven" && req.method === "POST") { if (!can(a, e)) return deny(a); return markGiven(env, eid!, await body(req), a.kind, now, json, spend, owner28On(e)); }
  if (action === "erase" && req.method === "POST") { // right to deletion: every name, number, seat and invite of this engagement's people. The winners record and the organizer's own details stay, as the report says.
    if (!can(a, e, true)) return deny(a);
    if (await isHeld(env.DB, eid!)) return json({ error: "This game is on hold for legal reasons. Nothing has been deleted. Please use the Contact page.", code: "legal-hold" }, 423); // legal hold: delete nothing
    if (now >= roundMs(e.start_round) && !e.cancelled_ms && (await realEndMs(env as any, e, now)) === null) return json({ error: "The game is being played right now. You can delete the participants' data as soon as it ends.", code: "game-running" }, 409); // deleting mid-game would wipe every ticket and the Co-host keys under the players' feet. "Ends" is the REAL end (D5): every prize awarded, the organizer's Stop or the phones' confirmed end, not only the scheduled last number (Auto) or the last press plus an hour (Host)
    if (await reportStillOwed(env, e, roundMs(e.start_round), now)) return json({ error: REPORT_NOT_SENT, code: "report-not-sent" }, 409); // the report is made from this data: it goes out first
    const n = await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>();
    if (!(await spend(env, now, (n?.c ?? 0) + 1))) return BUSY();
    await erasePersonal(env, eid!, now, "organizer");
    return json({ ok: true, erased: n?.c ?? 0 });
  }
  if (action === "discard" && req.method === "POST") { // an unpublished draft the organizer no longer wants: gone at once, so the 10-draft limit can never trap anyone. A published, paid, cancelled or started game is never touched here.
    if (!(a.plat || (a.kind === "master" && !!a.org && e.org === a.org))) return deny(a);
    const published = await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`pub/${eid}`).first();
    if (e.pack !== 0 || published || e.unplayed_ms != null || e.cancelled_ms != null) return json({ error: "Only a game that is not published yet can be deleted here. A published game is cancelled from step 10.", code: "not-a-draft" }, 409);
    if (await isHeld(env.DB, eid!)) return json({ error: "This game is on hold for legal reasons. Nothing has been deleted. Please use the Contact page.", code: "legal-hold" }, 423);
    if (!(await spend(env, now, 20))) return BUSY();
    await eraseEverything(env as any, eid!, now);
    return json({ ok: true });
  }
  if (action === "reuse" && req.method === "POST") { // copy the people of an earlier engagement into this one (while that list still exists); the sealed records are copied as they are
    if (!can(a, e)) return deny(a);
    const b = await body(req);
    if (!b || !ID.test(b.from ?? "") || b.from === eid) return json({ error: "Pick an earlier game." }, 400);
    const src = await env.DB.prepare("SELECT org FROM engagement WHERE id=?").bind(b.from).first<{ org: string | null }>();
    if (!src || !can(a, src)) return json({ error: "Pick an earlier game." }, 400); // someone else's roster is never reachable
    const old = await env.DB.prepare("SELECT phone_hash, pii FROM participant WHERE eid=? ORDER BY joined_ms, pid").bind(b.from).all<any>();
    const rows = old.results ?? [];
    if (!rows.length) return json({ error: "That game's people list has already been deleted (personal data is deleted within 24 hours of a game ending). Details of winners are the exception: they are kept 365 days. Upload your list again.", code: "gone" }, 410);
    if (rows.length > e.cap) return json({ error: "This game is smaller than the earlier roster." }, 409);
    if (!(await spend(env, now, rows.length * 2))) return BUSY();
    let copied = 0; const jr = await lateNow();
    for (const r of rows) {
      if (await env.DB.prepare("SELECT 1 AS x FROM participant WHERE eid=? AND phone_hash=?").bind(eid, r.phone_hash).first()) continue;
      await addSeat(r.phone_hash, r.pii, null, jr, { src: "reuse" });
      copied++;
    }
    return json({ ok: true, copied });
  }
  if (action === "roster" && req.method === "POST") { // an invite list: these people are on the engagement before they open the link
    if (!can(a, e)) return deny(a);
    if (a.kind === "ai") return CONSOLE_ONLY();
    const b = await body(req, 32_768);
    if (!b || !Array.isArray(b.people) || b.people.length < 1 || b.people.length > 100) return json({ error: "Send between 1 and 100 people at a time." }, 400);
    { const cm = consentMissing(b, "K6"); if (cm) return cm; } // K6: "I am allowed to use these names and numbers"
    await recordConsent(env.DB, { subject: e.org ?? "platform", kind: "K6", idList: isIdList(b, verifyOf(e).mode), ref: eid!, now });
    const have = await env.DB.prepare(`SELECT ${SEATED_SQL} AS c`).bind(eid).first<{ c: number }>();
    let room = e.cap - (have?.c ?? 0);
    const todo: { ph: string; digits: string; name: string | null }[] = []; let invalid = 0;
    for (const x of b.people) { const ph = await phoneHash(x?.phone), digits = digitsOf(x?.phone); if (!ph || !digits) { invalid++; continue; } todo.push({ ph, digits, name: cleanName(x?.name) }); }
    if (!(await spend(env, now, todo.length * 2))) return BUSY();
    let added = 0, skipped = 0; const jr = await lateNow();
    for (const t of todo) {
      if (room <= 0) { skipped++; continue; }
      if (await env.DB.prepare("SELECT 1 AS x FROM participant WHERE eid=? AND phone_hash=?").bind(eid, t.ph).first()) { skipped++; continue; }
      await addSeat(t.ph, await sealPii(env, { phone: t.digits, name: t.name }), null, jr, { src: "roster" });
      added++; room--;
    }
    return json({ ok: true, added, skipped, invalid });
  }
  if (action === "gamelog" && req.method === "GET") { // the vital details of the game in plain words: live while it runs, saved when it ends. Tickets by number only; never a name or a mobile number
    if (!canRead) return deny(a);
    return json((await readSavedGameLog(env, eid!)) ?? (await buildGameLog(env, d1kv(env), e, cfgOf(e), now)));
  }
  if (action === "changes" && req.method === "GET") { // "what changed, who, when": plain words, never a player's name, number or ticket
    if (!can(a, e)) return deny(a);
    const cfgC = cfgOf(e), go = await goRoundOf(d1kv(env), e, cfgC);
    return json({ changes: changesView(await readChanges(env.DB, eid!)), startsAtMs: roundMs(e.start_round), startMode: cfgC.startMode ?? "auto", callMode: cfgC.callMode ?? "auto", started: cfgC.startMode === "manual" ? go !== null : roundMs(e.start_round) <= now, ...(go !== null ? { startedAtMs: roundMs(go) } : {}) });
  }
  if (action === "settings" && (req.method === "PATCH" || req.method === "POST")) { // only before the first number can possibly have been called
    if (!can(a, e)) return deny(a);
    const cfgNow = cfgOf(e);
    const manualWaiting = cfgNow.startMode === "manual" && (await goRoundOf(d1kv(env), e, cfgNow)) === null; // a game that waits for somebody to press Start can still be changed after its time (until Start is pressed)
    if (cfgNow.startMode === "manual" && !manualWaiting) return json({ error: STARTED_MSG }, 409);
    if (!unpaid && !manualWaiting && roundMs(e.start_round) <= now) return json({ error: "The game has already started, so it can no longer be changed." }, 409);
    const b = await body(req, BRAND_BODY_MAX);
    if (!b) return json({ error: "Check the details." }, 400);
    if (b.whoCanJoin !== undefined && b.whoCanJoin !== "list" && b.whoCanJoin !== "anyone") return json({ error: "Who can join: choose \"list\" (only people on a list) or \"anyone\" (anyone with the link)." }, 400);
    if (b.coHostLimit !== undefined && (!Number.isInteger(b.coHostLimit) || b.coHostLimit < COHOST_LIMIT_MIN || b.coHostLimit > COHOST_LIMIT_MAX)) return json({ error: `A Co-host can list ${COHOST_LIMIT_MIN} to ${COHOST_LIMIT_MAX} people.` }, 400);
    // REG-S1437: leaving two tickets without sending prizes keeps Early Five (it goes back to the one ticket), instead of dropping the Ticket 1 line
    const stored = cfgOf(e), leavingTwo = stored.tickets === 2 && b.tickets !== undefined && b.tickets !== 2 && b.rewards === undefined;
    const baseCfg = leavingTwo ? { ...stored, rewards: stored.rewards.map((l) => (l.pattern === "early5" && l.scope === "ticket_1" ? { ...l, scope: "ticket" as const } : l)) } : stored;
    const vc = validateCfg({ tickets: b.tickets, ties: b.ties, rewards: b.rewards, breaks: b.breaks, rounds: b.rounds, invites: b.invites !== undefined ? b.invites : b.guestInvites, opening: b.opening, closing: b.closing, name: b.name, brand: b.brand, demo: b.demo, verify: b.verify, employeesOnly: b.employeesOnly, idKind: b.idKind, prizePlan: b.prizePlan, callMode: b.callMode, startMode: b.startMode, afterPrizes: b.afterPrizes, claimWindow: b.claimWindow }, baseCfg); // guestInvites is the console's name for invites
    if (!vc.ok) return json({ error: vc.error }, 400);
    { const pr = prizesRefusal(e, b, vc.cfg.rewards); if (pr) return json({ error: pr, code: "prizes-old-game" }, 409); }
    // REG-S1437: a game that already offered Early Five on both of its two tickets keeps it as it was
    if (prizesOn(e) && !(cfgNow.tickets === 2 && cfgNow.rewards.some((l) => l.pattern === "early5" && l.scope === "ticket"))) vc.cfg.rewards = earlyFiveOnTicketOne(vc.cfg.rewards, vc.cfg.tickets); // 1.9.0: only games made after the release instant
    const invited = owner28On(e) && !e.rehearsal_of && !vc.cfg.demo && !(await demoPassGame(env.DB, e.org, eid!));
    if (invited) { const no = inviteOnlyError(b); if (no) return json(no, 400); vc.cfg.verify = "id"; }
    const wasDemo = isDemo(e);
    if (wasDemo && !vc.cfg.demo && e.pack !== 0 && !a.plat) return json({ error: DEMO_PAY_MSG, code: "demo-pay" }, 402); // a published demo becomes a real game only through a paid conversion (pay.ts), never by flipping the mark
    const next = { start_round: b.startRound ?? e.start_round, call_seconds: b.callSeconds ?? e.call_seconds, cap: e.rehearsal_of ? e.cap : (b.cap ?? e.cap), closed: invited || vc.cfg.employeesOnly ? 1 : b.whoCanJoin !== undefined ? (b.whoCanJoin === "list" ? 1 : 0) : b.closed === undefined ? e.closed : b.closed ? 1 : 0, cohost_limit: b.coHostLimit ?? e.cohost_limit ?? null }; // whoCanJoin "list" is the same switch as the older `closed`
    if (Number.isInteger(next.call_seconds) && !GAPS.includes(next.call_seconds)) return json({ error: GAP_MSG }, 400);
    if (only12(env) && vc.cfg.callMode !== "host" && next.call_seconds !== 12 && next.call_seconds !== e.call_seconds) return json({ error: ONLY_12S_MSG }, 400); // an older game keeps its own speed; nothing new may pick another
    { const big = Number.isInteger(next.cap) ? modeTooBig(vc.cfg, next.cap, { startMode: cfgNow.startMode, cap: e.cap }) : null; if (big) return json({ error: big, code: "manual-limit" }, 409); }
    if (addsUnlucky(vc.cfg.rewards, cfgNow.rewards)) return json({ error: UNLUCKY_GONE_MSG, code: "unlucky-gone" }, 400); // REG-S1437: a game that has it keeps it
    if (((needsControl(vc.cfg) && !needsControl(cfgNow)) || !!vc.cfg.keepCalling !== !!cfgNow.keepCalling) && !(await readPublished(d1kv(env), eid!)) && ((await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 0) > 0) return json({ error: NEEDS_CONSOLE_MSG, code: "console-first" }, 409); // phones that already joined can only learn of a Start / Next button through the signed control file
    if (!Number.isInteger(next.start_round)) return json({ error: "Pick the day and time the game starts." }, 400);
    if (roundMs(next.start_round) <= now) return json({ error: "The start time must be in the future. Pick a later day and time.", code: "start-in-past" }, 400); // same rule on change
    if (!Number.isInteger(next.call_seconds) || next.call_seconds % 3 || next.call_seconds < 6) return json({ error: GAP_MSG }, 400);
    if (!Number.isInteger(next.cap) || next.cap < 1 || next.cap > 100000) return json({ error: "Please enter the number of people as a whole number from 1 up." }, 400);
    if (roundMs(next.start_round) <= now && !(manualWaiting && next.start_round === e.start_round)) return json({ error: manualWaiting ? "The start time has passed. Press Start, or pick a new start time in the future." : "Pick a start time in the future." }, 400);
    if (next.start_round !== e.start_round) { // an unpaid game: at most 30 days ahead. A paid game (not yet started): any day while its credit lasts, up to 365 days from the payment
      const end = e.pack !== 0 ? await paidWindowEndMs(env.DB, eid!) : null, cap = end ? end - 1 : now + MAX_AHEAD_MS;
      if (roundMs(next.start_round) > cap) return json({ error: end ? AFTER_PAID_WINDOW(cap + 1) : TOO_FAR, code: end ? "after-paid-window" : "too-far" }, 400);
    }
    const have = await env.DB.prepare("SELECT COUNT(*) AS c FROM participant WHERE eid=?").bind(eid).first<{ c: number }>();
    if ((vc.cfg.tickets === 3) !== (cfgNow.tickets === 3) && (have?.c ?? 0) > 0) return json({ error: TICKETS_LOCKED_MSG, code: "tickets-locked" }, 409); // 1.14.0: a 3-ticket game lays its tickets out three to a seat; changing it after seats exist would change everybody's tickets
    const kindChanged = (vc.cfg.idKind === "email") !== (cfgNow.idKind === "email"), verifyChanged = (vc.cfg.verify ?? "mobile") !== (cfgNow.verify ?? "mobile");
    if (kindChanged || verifyChanged) { // D: a changed kind of Employee or Email ID (or way of checking it) would orphan the stored hashes of everybody listed or joined
      const listed = (await env.DB.prepare("SELECT COUNT(*) AS c FROM person WHERE eid=?").bind(eid).first<{ c: number }>())?.c ?? 0;
      const idxRows = (await env.DB.prepare("SELECT COUNT(*) AS c FROM kv WHERE k LIKE ?").bind(`idx/${eid}/%`).first<{ c: number }>())?.c ?? 0, holdsId = ["id", "both"].includes(vc.cfg.verify ?? "mobile") && (have?.c ?? 0) + listed > 0; // in an ID-only game everybody holds an ID hash; in "either" and "mobile" games only the idx rows prove one. Only people who hold an ID hash are orphaned: a mobile-number game with people but no ID hash can still change
      if (holdsId || idxRows > 0) return json({ error: kindChanged ? "You already have people listed. Start a new game to use a different kind of ID." : "You already have people listed. Start a new game to use a different way of asking for Employee, Associate, Vendor or Member IDs.", code: "id-kind-locked" }, 409);
    }
    if (vc.cfg.demo && next.cap > DEMO_CAP) return json({ error: DEMO_CAP_MSG, code: "demo-cap" }, 400); // the one size rule of a demo game, before and after publishing
    if (!a.plat && e.pack !== 0 && !vc.cfg.demo && next.cap > (e.pack ?? e.cap)) return json({ error: `Your pack allows up to ${e.pack ?? e.cap} people. For more people, make a new game like this one.` }, 402);
    const listed = await env.DB.prepare("SELECT COUNT(*) AS c FROM person WHERE eid=? AND status<>'removed'").bind(eid).first<{ c: number }>().catch(() => null); // people on the lists who have not come in yet count too
    if (next.cap < Math.max(have?.c ?? 0, listed?.c ?? 0)) return json({ error: "The limit cannot be lower than the people already on the list." }, 409);
    if (!(await spend(env, now))) return BUSY();
    const before = { start_round: e.start_round, call_seconds: e.call_seconds, cap: e.cap, closed: e.closed, cfg: cfgNow };
    // a published demo game is "paid" with its own size (pack = cap, nothing bought): a new size within the demo limit moves the pack with it
    // A change to or from 3 tickets is saved only while nobody has joined: the check and the write are one statement, so a join that lands after the count above still stops it.
    const threeFlips = (vc.cfg.tickets === 3) !== (cfgNow.tickets === 3);
    const saved = await env.DB.prepare("UPDATE engagement SET start_round=?, call_seconds=?, cap=?, closed=?, tickets=?, config=?, cohost_limit=?, pack=CASE WHEN pack<>0 AND ? THEN ? ELSE pack END WHERE id=?" + (threeFlips ? " AND NOT EXISTS (SELECT 1 FROM participant WHERE eid=engagement.id)" : "")).bind(next.start_round, next.call_seconds, next.cap, next.closed, vc.cfg.tickets, cfgJson(vc.cfg), next.cohost_limit, vc.cfg.demo ? 1 : 0, next.cap, eid).run();
    if (threeFlips && !saved.meta?.changes) return json({ error: TICKETS_LOCKED_MSG, code: "tickets-locked" }, 409);
    if (next.start_round !== e.start_round) { // a new time: for a game nobody paid for, the auto-deletion clock follows it (the lifecycle tick re-reads the schedule), and the date has been chosen
      await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`startpending/${eid}`).run();
      if (unpaid) await env.DB.prepare("DELETE FROM life WHERE eid=? AND report_ms IS NULL").bind(eid).run();
    }
    { // the pause profile depends on the size: if no pause has been sent yet and the size moved to another profile, forget the unused key so the console registers the right one
      const f = await readPublished(d1kv(env), eid!);
      const sf = vc.cfg.startMode === "manual" ? startSafetyForCap(next.cap) : { safety: safetyForCap(next.cap), startOnly: false }; // a game that presses Start has a profile at every size
      if (f && f.messages.length === 0 && (!sf.safety || sf.safety.leadRounds !== f.leadRounds || !!f.startOnly !== sf.startOnly)) {
        await env.DB.prepare("DELETE FROM kv WHERE k=?").bind(`control/${eid}.json`).run();
        try { await env.CONTROL_R2?.delete(controlKey(eid!)); } catch { /* the object expires with its engagement anyway */ }
      }
    }
    { // every change is written down in plain words (who, when, what), and the control file every phone polls is refreshed so the phones, the big screen and the Hosts' screens all follow the new time or mode
      const changed = describeChanges(before, { ...next, cfg: vc.cfg });
      await logChanges(env.DB, eid!, now, whoLabel(a, a.kind === "host" && req.headers.get("x-ct-link") === "1"), changed);
      if (changed.length) await mirrorControl(env, eid!);
    }
    return json({ ok: true, afterPrizes: vc.cfg.keepCalling ? "keep" : "end", ...(vc.cfg.claimWindow ? { claimWindow: vc.cfg.claimWindow } : {}), startMode: vc.cfg.startMode ?? "auto", startRound: next.start_round, callSeconds: next.call_seconds, cap: next.cap, closed: !!next.closed, whoCanJoin: next.closed ? "list" : "anyone", coHostLimit: next.cohost_limit ?? COHOST_LIMIT_DEFAULT, guestInvites: vc.cfg.invites, tickets: vc.cfg.tickets, rewards: vc.cfg.rewards, breaks: vc.cfg.breaks, opening: vc.cfg.opening, closing: vc.cfg.closing, ...(vc.cfg.name ? { name: vc.cfg.name } : {}), ...(vc.cfg.brand ? { brand: vc.cfg.brand } : {}), ...(vc.cfg.demo ? { demo: true } : {}), rounds: vc.cfg.rounds, invites: vc.cfg.invites, callMode: vc.cfg.callMode ?? "auto" });
  }
  return json({ error: "Not found" }, 404);
}

/** Deletes engagements (and their people, claims and results) older than the 365-day retention period. */
/**
 * Housekeeping for everything that is not an engagement (see docs/RETENTION.md for the schedule). Runs with the daily purge. Never throws.
 * network-address hashes (start/, linkfail/, plim/) and the per-network write counters (wlim/, 13 Dec 2026): 2 days; sign-in codes: 1 day after they expire; partner sign-up codes (penr/): 1 day;
 * "new place" records (seen/, alert/): when their key is no longer live; e-mailed 24-hour keys: 7 days after they expire; retired keys: 90 days; daily counters: 90 days.
 */
export async function retentionSweep(env: Env, now: number): Promise<void> {
  const DAY = 86_400_000, db = env.DB;
  const safe = async (f: () => Promise<unknown>) => { try { await f(); } catch { /* one failing step must not stop the others */ } };
  const cutoff = new Date(now - 2 * DAY).toISOString().slice(0, 10);
  // 14 Dec 2026 (M2): the write counters (wlim/) get their own pass, so older prefixes can never starve them; each pass takes the first 2000 keys in key order
  for (const pattern of ["wlim/claims/%", "wlim/vote/%", "wlim/over/%", "start/%", "linkfail/%", "plim/%", "jlim/%", "jbm/%"]) {
    await safe(async () => {
      const r = await db.prepare("SELECT k FROM kv WHERE k LIKE ? ORDER BY k LIMIT 2000").bind(pattern).all<{ k: string }>();
      for (const x of r.results ?? []) { const d = x.k.match(/\d{4}-\d{2}-\d{2}/)?.[0]; if (d && d < cutoff) await db.prepare("DELETE FROM kv WHERE k=?").bind(x.k).run(); }
    });
  }
  await safe(() => db.prepare("DELETE FROM login_code WHERE expires_ms < ?").bind(now - DAY).run());
  await safe(async () => {
    const r = await db.prepare("SELECT k, v FROM kv WHERE k LIKE 'penr/%' OR k LIKE 'delreq/%' LIMIT 2000").all<{ k: string; v: string }>();
    for (const x of r.results ?? []) { let t = 0; try { t = JSON.parse(x.v).t ?? 0; } catch { /* unreadable: drop it */ } if (now - t > DAY) await db.prepare("DELETE FROM kv WHERE k=?").bind(x.k).run(); }
  });
  await safe(async () => { // a demo-pass secret held for a sign-in that never finished (see holdPassForSignIn): usable for 2 hours, so nothing older may stay
    const r = await db.prepare("SELECT k, v FROM kv WHERE k LIKE 'loginpass/%' LIMIT 2000").all<{ k: string; v: string }>();
    for (const x of r.results ?? []) { let at = 0; try { at = Number(JSON.parse(x.v).at) || 0; } catch { /* unreadable: drop it */ } if (now - at > 2 * 3_600_000) await db.prepare("DELETE FROM kv WHERE k=?").bind(x.k).run(); }
  });
  await safe(() => db.prepare("DELETE FROM kv WHERE (k LIKE 'seen/%' OR k LIKE 'alert/%') AND substr(k, instr(k, '/') + 1) NOT IN (SELECT substr(hash, 1, 10) FROM organizer_key WHERE revoked=0 AND (expires_ms IS NULL OR expires_ms > ?))").bind(now).run());
  await safe(() => pruneSeen(db, now)); // 365 days at most, also for keys still live
  await safe(() => db.prepare("DELETE FROM organizer_key WHERE expires_ms IS NOT NULL AND expires_ms < ?").bind(now - 7 * DAY).run());
  await safe(() => db.prepare("DELETE FROM organizer_key WHERE revoked=1 AND created_ms < ?").bind(now - 90 * DAY).run());
  await safe(() => db.prepare("DELETE FROM credit_use WHERE credit_id IN (SELECT id FROM credit WHERE expires_ms < ?)").bind(now - 365 * DAY).run()); // credit records are kept a year after they lapse or are used up, like the payment records they come from
  await safe(() => db.prepare("DELETE FROM credit WHERE expires_ms < ?").bind(now - 365 * DAY).run());
  await safe(() => db.prepare("DELETE FROM usage WHERE day < ?").bind(new Date(now - 90 * DAY).toISOString().slice(0, 10)).run());
}
export async function purgeOld(env: Env, now: number): Promise<number> {
  await retentionSweep(env, now);
  // an engagement goes at 00:00 IST at the end of the 365th day after its game ended (created + 365 days if it never ran), and a draft nobody published after DRAFT_DAYS
  const loose = now - (RETENTION_DAYS - 2) * 86_400_000;
  const old = await env.DB.prepare("SELECT e.id AS id, e.created_ms AS created_ms, e.pack AS pack, e.unplayed_ms AS unplayed_ms, l.end_ms AS end_ms FROM engagement e LEFT JOIN life l ON l.eid=e.id WHERE e.created_ms < ? OR (e.pack=0 AND e.created_ms < ?) OR (e.unplayed_ms IS NOT NULL AND e.unplayed_ms < ?)").bind(loose, now - DRAFT_DAYS * 86_400_000, now - SETTINGS_KEEP_MS).all<{ id: string; created_ms: number; pack: number; unplayed_ms: number | null; end_ms: number | null }>();
  await env.DB.prepare("DELETE FROM ai_audit WHERE at_ms < ?").bind(now - RETENTION_DAYS * 86_400_000).run().catch(() => undefined);
  await v2Purge(env, now); // V2: old support tickets, and the V2 rows of games that no longer exist
  await sweepAudit(env.DB, now, RETENTION_DAYS); // the AI's audit trail is kept as long as the organizer's own details
  let n = 0; const dormant = new Set<string>();
  for (const x of old.results ?? []) {
    const draftDue = x.pack === 0 && x.unplayed_ms == null && x.created_ms < now - DRAFT_DAYS * 86_400_000 && !(await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`pub/${x.id}`).first()); // a draft nobody published is forgotten after 30 days, even with a start time (and so a life row)
    let endMs: number | null = x.end_ms; // a game that never held personal data has no end clock yet: its end is the cancel time, or the scheduled end
    if (endMs == null && x.unplayed_ms == null && !draftDue) { const row = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(x.id).first<any>(); if (row && row.pack !== 0) endMs = Math.max(x.created_ms, row.cancelled_ms ?? (await endBoundMs(env as any, row))); }
    const due = draftDue ? true : x.unplayed_ms != null ? now >= x.unplayed_ms + SETTINGS_KEEP_MS : endMs != null ? now >= fullDeleteAt(endMs) : x.created_ms < now - RETENTION_DAYS * 86_400_000 || (x.pack === 0 && x.created_ms < now - DRAFT_DAYS * 86_400_000);
    if (!due) continue;
    const orgOf = (await env.DB.prepare("SELECT org FROM engagement WHERE id=?").bind(x.id).first<{ org: string | null }>())?.org ?? null;
    await eraseEverything(env, x.id, now);
    if (orgOf) dormant.add(orgOf);
    try { await env.CONTROL_R2?.delete(controlKey(x.id)); } catch { /* the object expires with its engagement anyway */ }
    n++;
  }
  // the organizer's e-mail, hash and sign-in key go with the last game (the privacy page: kept until 365 days after the game), unless a game remains or credit is still valid
  for (const org of dormant) {
    if (await env.DB.prepare("SELECT 1 AS x FROM engagement WHERE org=?").bind(org).first()) continue;
    if ((await activeCreditSummary(env.DB, org, now)).activeTotalInr > 0) continue;
    const keys = (await env.DB.prepare("SELECT hash FROM organizer_key WHERE org=?").bind(org).all<{ hash: string }>()).results ?? [];
    for (const k of keys) await env.DB.prepare("DELETE FROM kv WHERE k=? OR k=?").bind(`seen/${k.hash.slice(0, 10)}`, `alert/${k.hash.slice(0, 10)}`).run();
    await env.DB.batch([env.DB.prepare("DELETE FROM kv WHERE k=? OR k=?").bind(`orgmail/${org}`, `aikey/${org}`), env.DB.prepare("DELETE FROM organizer_email WHERE org=?").bind(org), env.DB.prepare("DELETE FROM organizer_key WHERE org=?").bind(org), env.DB.prepare("DELETE FROM organizer_terms WHERE org=?").bind(org)]);
  }
  return n;
}

export default { fetch: (req: Request, env: Env) => handle(req, env), scheduled: async (_e: unknown, env: Env) => { await lifecycleTick(env as any, Date.now()); await purgeOld(env, Date.now()); await retryOutbox(env as PayEnv, Date.now()); } };
