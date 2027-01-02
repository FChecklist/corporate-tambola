// Corporate Housie (Tambola)'s side of the master console bridge: the only game-specific file. The bridge itself (console-bridge/, copied from the console repo) never reads Bingo's tables;
// everything it needs goes through this adapter. Dark by default: with no CONSOLE_PUBKEYS the bridge answers nothing (the game's ordinary 404).
import { sameSecret } from "./secret-compare";
import type { Env } from "./worker";
import type { Adapter, KeyAuth, RoleRow } from "./console-bridge/bridge";
import type { D1 as BridgeD1 } from "./console-bridge/d1";
import { PACKS } from "../../../packages/shared/src/pricing";
import { DEMO_CAP } from "../../../packages/beacon/src/config";
import { sendMail } from "./mail";
import { MAX_DRAFTS, LATE_PAY_LEAD_ROUNDS, type PayEnv } from "./payments";
import { GRACE_ROUNDS } from "../../../packages/beacon/src/config";
import { pendingEmail } from "./payfirst";
import { openText, sealText } from "./pii";
import { testFlag } from "./mode";
import { REPORT_LINK_MS, realEndMs } from "./lifecycle";
import { ownerAddress } from "./owner-mail";
import { activeCreditSummary } from "./credit";
import RELEASES from "./releases.json";
import { BRAND } from "./brand";
import { payViaConsoleOn } from "./pay-flag";
import { owner28On } from "./owner28";
import { startFitsSize } from "./modes";

/** the biggest game that is published at Rs 0 in this game (0 = this game has none yet) */
const FREE_DEMO: number = DEMO_CAP;
const GENESIS_S = 1692803367; // drand quicknet: round r is published at GENESIS_S + (r-1)*3 s
const startMsOf = (round: number) => (GENESIS_S + (round - 1) * 3) * 1000;
const roundOf = (ms: number) => Math.floor((ms / 1000 - GENESIS_S) / 3) + 1;
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const randHex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
const nameOf = (config: string | null, eid: string): string => { try { const n = JSON.parse(config || "{}").name; return typeof n === "string" && n.trim() ? n.trim().slice(0, 80) : eid; } catch { return eid; } };
const brandOf = (config: string | null): string | null => { try { const n = JSON.parse(config || "{}").brand?.name; return typeof n === "string" && n.trim() ? n.trim().slice(0, 80) : null; } catch { return null; } };
const PREFIX = { master: "ctk_", host: "cth_", cohost: "ctc_" } as const;
export const CONSOLE_KEY_LABEL = "console";
/** The key a hand-off makes for the Organizer after the game has ended: it only reads that game's results, until the organizer's report link would close (REPORT_LINK_MS). */
export const REPORT_KEY_LABEL = "console-report";
/** Only the bridge writes "c:<person>" and "r:<role>" as a key's creator. A label alone proves nothing: the names of Hosts, Co-hosts and game keys are typed by people. "c:<account>" is the bridge's stand-in for a key with no creator, so it is not a person either. */
export const consoleMade = (createdBy: string | null | undefined, org: string | null): boolean => /^[cr]:./.test(String(createdBy ?? "")) && createdBy !== "c:" + org;

const GAME_ROWS = "SELECT e.id, e.org, e.start_round, e.created_ms, e.cap, e.pack, e.config, e.cancelled_ms, e.unplayed_ms, " +
  "(SELECT end_ms FROM life WHERE eid=e.id) AS end_ms, " +
  "(SELECT 1 FROM kv WHERE k='pub/'||e.id) AS pub, " +
  "(SELECT 1 FROM payment p WHERE p.status='paid' AND (p.eid=e.id OR p.id IN (SELECT payment_id FROM entitlement WHERE eid=e.id)) LIMIT 1) AS paid, " +
  "(SELECT p.amount FROM payment p WHERE p.status='paid' AND (p.eid=e.id OR p.id IN (SELECT payment_id FROM entitlement WHERE eid=e.id)) ORDER BY p.paid_ms DESC LIMIT 1) AS amount, " +
  "(SELECT p.currency FROM payment p WHERE p.status='paid' AND (p.eid=e.id OR p.id IN (SELECT payment_id FROM entitlement WHERE eid=e.id)) ORDER BY p.paid_ms DESC LIMIT 1) AS currency " +
  "FROM engagement e";

/** the seven words the console uses, derived from Bingo's own state (same rule as the owner desk's organizerLookup, in the console's vocabulary) */
export function statusOf(r: { cancelled_ms: number | null; end_ms: number | null; unplayed_ms: number | null; paid: unknown; pub: unknown; cap: number; start_round: number }, now: number) {
  const startMs = startMsOf(Number(r.start_round));
  const freePublished = !!r.pub && Number(r.cap) <= FREE_DEMO; // a game for up to 10 people is published at Rs 0
  const paidish = !!r.paid || freePublished;
  const status = r.cancelled_ms ? "cancelled" : r.end_ms && Number(r.end_ms) <= now ? "finished" : r.unplayed_ms ? "not_started" : paidish ? (startMs > now ? "ready" : "playing") : r.pub ? "waiting_payment" : "draft";
  const nextAction = status === "draft" ? "publish" : status === "waiting_payment" ? "pay" : status === "ready" ? "share" : status === "playing" ? "run" : "none";
  const payment: any = status === "cancelled" ? { state: "none" } : r.paid ? { state: "paid" } : freePublished ? { state: "free" } : r.pub ? { state: "waiting" } : { state: "none" };
  return { status, nextAction, payment, startMs };
}

/** A published free game (up to FREE_DEMO people, nothing paid) that may still be made bigger with a paid size (owner rule, 27 Dec 2026). null: not such a game. */
async function freeUpgrade(env: Env, eid: string, now: number): Promise<{ org: string | null; cap: number; chosen: number | null } | null> {
  const r = await env.DB.prepare(GAME_ROWS + " WHERE e.id=?").bind(eid).first<any>();
  if (!r || !r.pub || r.paid || r.cancelled_ms || r.unplayed_ms || (r.end_ms && Number(r.end_ms) <= now) || Number(r.cap) > FREE_DEMO || Number(r.pack ?? 0) > FREE_DEMO) return null;
  if (await endedEarly(env, eid, now)) return null; // ended before the scheduled time: no upgrade from that moment
  const c = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind("upsize/" + eid).first<{ v: string }>();
  return { org: r.org, cap: Number(r.cap), chosen: PACKS.find((p) => p[0] === Number(c?.v))?.[0] ?? null };
}

/** true once the game is really over (Stop, every prize awarded, or the schedule), even while the stored end is still later. */
async function endedEarly(env: Env, eid: string, now: number): Promise<boolean> {
  const e = await env.DB.prepare("SELECT * FROM engagement WHERE id=?").bind(eid).first<any>();
  return !!e && (await realEndMs(env, e, now)) !== null;
}

/**
 * Money arrived for a free game's bigger size and the game cannot take it: keep a review flag (kv `review/upgrade/<order id>`) and e-mail the owner.
 * The flag is claimed with INSERT OR IGNORE, so repeated notices send one e-mail. A failure here never changes the refusal given to the console.
 */
async function flagLateUpgrade(env: Env, o: { eid: string; item: string; orderRef: string; nowMs: number }, reason: string): Promise<void> {
  try {
    if (!(await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind("upsize/" + o.eid).first())) return; // not a free-game upgrade
    const claim = await env.DB.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`review/upgrade/${o.orderRef}`, JSON.stringify({ eid: o.eid, item: o.item, reason, ms: o.nowMs })).run();
    if ((claim.meta?.changes ?? 0) === 0) return;
    const text = [`A payment to make a game bigger arrived, and the new size was not applied. Please review it.`, "", `Game ID: ${o.eid}`, `Size paid for: ${o.item}`, `Order: ${o.orderRef}`, `Why: ${reason}`].join("\n");
    await sendMail(env as PayEnv, env.DB, ownerAddress(env), `Review needed: game payment not applied (${o.eid})`, text, o.nowMs, { owner: true });
  } catch (err) { console.error("[upgrade-review] could not flag or tell the owner", o.orderRef, err); }
}

/** POST /api/z/:id/upsize {pack}: the Organizer of a published free game notes the paid size wanted. Nothing is unlocked and no price is taken from the request: the console's payment does that. */
export async function upsizeRoute(req: Request, env: Env, now: number, a: { org?: string | null; kind: string | null; eid?: string | null }): Promise<Response | null> {
  const m = /^\/api\/z\/([A-Za-z0-9_-]{4,40})\/upsize$/.exec(new URL(req.url).pathname);
  if (!m || req.method !== "POST") return null;
  const say = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  const eid = m[1] as string, g = await env.DB.prepare("SELECT org FROM engagement WHERE id=?").bind(eid).first<{ org: string | null }>();
  if (!g || !a.org || g.org !== a.org) return say({ error: "This game cannot be made bigger." }, 404);
  if (a.kind !== "master" || (a.eid && a.eid !== eid)) return say({ error: "Only the Organizer can choose a bigger size." }, 403);
  if (!payViaConsoleOn(env as { PAY_VIA_CONSOLE?: string })) return say({ error: "Bigger sizes cannot be paid for just now. This game carries on as it is.", code: "payments-off" }, 409);
  if (!(await freeUpgrade(env, eid, now))) return say({ error: "This game cannot be made bigger." }, 409);
  let pack = 0;
  try { pack = Number(((await req.json()) as { pack?: unknown })?.pack); } catch { /* refused below */ }
  if (!PACKS.some((p) => p[0] === pack)) return say({ error: "Choose a size from the list." }, 400);
  await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind("upsize/" + eid, String(pack)).run();
  return say({ ok: true, pack });
}

export function consoleAdapter(clock: number = Date.now()): Adapter<Env> {
  const db = (env: Env) => env.DB as unknown as BridgeD1;
  const ad: Adapter<Env> = {
    game: "tambola", gameName: "Corporate Housie (Tambola)", gameVersion: String((RELEASES as Array<{ version: string }>)[0]?.version ?? "0.0.0"),
    nowMs: () => clock,
    origin: (env) => ((env as PayEnv).PUBLIC_ORIGIN || BRAND.defaultOrigin).replace(/\/$/, ""), // what every console assertion must be addressed to
    pubkeys: (env) => (env as any).CONSOLE_PUBKEYS,
    db,

    organizerOf: async (env, eh) => { const r = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>(); return r ? { org: r.org } : null; },
    createOrganizer: async (env, email, eh) => {
      const org = randHex(8), aiKey = "cba_" + randHex(24), test = await testFlag(env), now = clock;
      await env.DB.prepare("INSERT INTO organizer_email(email_hash,org,is_test) VALUES(?,?,?)").bind(eh, org, test).run();
      await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,?)").bind(await sha("key|" + aiKey), org, "ai", now, test).run();
      await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`orgmail/${org}`, await sealText(env as any, email)).run();
      await env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(`aikey/${org}`, await sealText(env as any, aiKey)).run();
      return { org };
    },
    mintKey: async (env, k) => {
      const key = PREFIX[k.kind] + randHex(24), test = await testFlag(env);
      let label = CONSOLE_KEY_LABEL, expires = k.expiresMs;
      if (k.kind === "master" && k.eid && k.createdBy.startsWith("c:")) { // the Organizer opens a game that is over: a key that only reads its results
        const until = await reportUntil(env, k.eid, clock);
        if (until !== null) { label = REPORT_KEY_LABEL; expires = Math.min(expires, until); }
      }
      await env.DB.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test,expires_ms,label,eid,created_by) VALUES(?,?,?,0,?,?,?,?,?,?)").bind(await sha("key|" + key), k.org, k.kind, clock, test, expires, label, k.eid, k.createdBy).run();
      return key;
    },
    revokeKeys: async (env, createdBy) => { await env.DB.prepare("UPDATE organizer_key SET revoked=1 WHERE created_by=? AND label IN (?,?)").bind(createdBy, CONSOLE_KEY_LABEL, REPORT_KEY_LABEL).run(); },
    // the console routes accept ONLY a key the console itself made: a Host's, Co-host's, Help Desk or approval key can never be turned into a console key (which would be wider, and would outlive its retirement)
    authOfKey: async (env, key, now): Promise<KeyAuth | null> => {
      if (!key) return null;
      if (env.ORGANIZER_SECRET && sameSecret(key, env.ORGANIZER_SECRET)) return { org: null, kind: "platform", eid: null };
      const r = await env.DB.prepare("SELECT org, kind, eid, label, created_by FROM organizer_key WHERE hash=? AND revoked=0 AND scope_eid IS NULL AND (expires_ms IS NULL OR expires_ms>?)").bind(await sha("key|" + key), now).first<any>(); // a key the game made for ONE game (scope_eid) is not a console key
      if (!r || r.label !== CONSOLE_KEY_LABEL || !consoleMade(r.created_by, r.org)) return null;
      if (r.eid && (await keyGameEnded(env, r.eid, now))) return null;
      return { org: r.org, kind: r.kind, eid: r.eid ?? null, createdBy: r.created_by };
    },
    engagement: async (env, eid) => {
      const r = await env.DB.prepare("SELECT org, config, cancelled_ms, (SELECT end_ms FROM life WHERE eid=engagement.id) AS end_ms FROM engagement WHERE id=?").bind(eid).first<any>();
      return r ? { org: r.org, name: nameOf(r.config, eid), ended: !!r.cancelled_ms || (!!r.end_ms && Number(r.end_ms) <= clock) } : null;
    },

    listGames: async (env, a) => {
      const now = clock, rows: any[] = [];
      const toRow = (r: any, role: string, state?: RoleRow["state"], invitedBy?: string | null) => {
        const s = statusOf(r, now);
        const payment = { ...s.payment };
        if (s.payment.state === "paid" && r.amount != null && (role === "organizer" || role === "host")) { payment.amountMinor = Math.round(Number(r.amount) * 100); payment.currency = r.currency === "USD" ? "USD" : "INR"; }
        return { game: "tambola", eid: r.id, role, status: s.status, startMs: s.startMs, cap: Number(r.cap), pack: Number(r.pack ?? 0), name: nameOf(r.config, r.id), payment, invitedBy: role === "organizer" ? null : (brandOf(r.config) ?? invitedBy ?? null), liveNow: s.status === "playing", nextAction: state === "invited" ? "accept" : s.nextAction, createdMs: Number(r.created_ms) };
      };
      if (a.org) for (const r of (await env.DB.prepare(GAME_ROWS + " WHERE e.org=? ORDER BY e.created_ms DESC LIMIT 500").bind(a.org).all<any>()).results ?? []) {
        const up = payViaConsoleOn(env as { PAY_VIA_CONSOLE?: string }) ? await freeUpgrade(env, r.id, now) : null; // tells the console which size to take payment for
        rows.push({ ...toRow(r, "organizer"), ...(up?.chosen ? { upgradeTo: up.chosen } : {}) });
      }
      for (const ro of a.roles) {
        if (ro.state === "ended") continue;
        const r = await env.DB.prepare(GAME_ROWS + " WHERE e.id=?").bind(ro.eid).first<any>();
        if (r) rows.push(toRow(r, ro.role, ro.state));
      }
      rows.sort((x, y) => y.createdMs - x.createdMs || x.eid.localeCompare(y.eid));
      const off = Number(a.cursor || 0) || 0;
      return { games: rows.slice(off, off + a.limit), next: off + a.limit < rows.length ? String(off + a.limit) : null };
    },

    billing: async (env, a) => {
      if (!a.org) return { rows: [], credit: null, next: null };
      const now = clock, out: any[] = [];
      const paid = (await env.DB.prepare("SELECT p.id, p.currency, p.amount, p.paid_ms, p.created_ms, p.eid AS peid, (SELECT eid FROM entitlement WHERE payment_id=p.id LIMIT 1) AS eeid, (SELECT token FROM invoice WHERE payment_id=p.id) AS inv FROM payment p WHERE p.org=? AND p.status='paid' ORDER BY p.paid_ms DESC LIMIT 500").bind(a.org).all<any>()).results ?? [];
      for (const p of paid) {
        const eid: string | null = p.peid ?? p.eeid ?? null;
        const g = eid ? await env.DB.prepare("SELECT config FROM engagement WHERE id=?").bind(eid).first<{ config: string | null }>() : null;
        const by = eid ? (await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind("paidby/" + eid).first<{ v: string }>())?.v : null;
        let who = "organizer"; try { const j = JSON.parse(by || "{}").by; who = j === "host" ? "host" : j === "co-host" ? "cohost" : j === "link" ? "link" : "organizer"; } catch { /* organizer */ }
        out.push({ tsMs: Number(p.paid_ms ?? p.created_ms), game: "tambola", eid: eid ?? "UNKNOWN", gameName: g ? nameOf(g.config, eid!) : "Game", what: "pack", amountMinor: Math.round(Number(p.amount) * 100), currency: p.currency === "USD" ? "USD" : "INR", status: "paid", paidBy: who, invoice: p.inv ? "/api/invoice/" + p.inv : null });
      }
      const waiting = (await env.DB.prepare(GAME_ROWS + " WHERE e.org=? AND e.cancelled_ms IS NULL ORDER BY e.created_ms DESC LIMIT 200").bind(a.org).all<any>()).results ?? [];
      for (const r of waiting) {
        const s = statusOf(r, now);
        if (s.status !== "waiting_payment") continue;
        const pack = PACKS.find((p) => p[0] >= Number(r.cap)); if (!pack) continue;
        out.push({ tsMs: Number(r.created_ms), game: "tambola", eid: r.id, gameName: nameOf(r.config, r.id), what: "pack", amountMinor: pack[1] * 100, currency: "INR", status: "waiting", paidBy: "organizer", invoice: null });
      }
      out.sort((x, y) => y.tsMs - x.tsMs);
      const rows = out.filter((x) => (!a.fromMs || x.tsMs >= a.fromMs) && (!a.toMs || x.tsMs <= a.toMs));
      const off = Number(a.cursor || 0) || 0;
      const c = await activeCreditSummary(env.DB, a.org, now);
      return { rows: rows.slice(off, off + 50), credit: c.activeTotalInr > 0 && c.nextExpiryMs ? { balanceMinor: Math.round(c.activeTotalInr * 100), currency: "INR", expiresMs: c.nextExpiryMs } : null, next: off + 50 < rows.length ? String(off + 50) : null };
    },

    invitedCards: async () => [], // participant e-mail invitations arrive with the parity package (W17)
    purgePerson: async () => 0,
    live: async (env) => {
      const now = clock, lo = roundOf(now - 3 * 3600_000), hi = roundOf(now + 3600_000);
      const rows = (await env.DB.prepare(GAME_ROWS + " WHERE e.start_round BETWEEN ? AND ? AND e.cancelled_ms IS NULL").bind(lo, hi).all<any>()).results ?? [];
      let playing = 0, soon = 0;
      for (const r of rows) { const s = statusOf(r, now); if (s.status === "playing") playing++; else if (s.status === "ready" && s.startMs - now <= 3600_000) soon++; }
      return { playing, startingWithin60: soon };
    },
    capabilities: async () => ({
      sizes: [...(FREE_DEMO > 0 ? [{ pack: FREE_DEMO, inrMinor: 0, usdMinor: 0, free: true }] : []), ...PACKS.map(([n, inr, usd]) => ({ pack: n, inrMinor: Math.round(inr * 100), usdMinor: Math.round(usd * 100), free: false }))],
      freeDemoCap: FREE_DEMO, currencies: ["INR", "USD"],
      features: { roles: true, log: false, upgrade: false, preview: false, trail: false, invited: false }, // the contract has no flag for pause or "from an earlier number": Housie has no /api/console/control or /api/console/earlier (a pause here is signed by the organizer's own browser), and the console decides those buttons from its own list
      limits: { drafts: MAX_DRAFTS }, options: {},
    }),

    // WO-29 (bridge rule WO-08b M2): the bridge reads a throw from here as "no mail left" and gives the invitation and all its allowances back.
    // sendMail (pay.ts) keeps that true: once Resend or Cloudflare has taken the mail, the counters, the mail log and the outbox row are written inside try/catch,
    // so nothing after the hand-over can throw. A throw can only come before the hand-over, or from the outbox row of a mail that was NOT sent.
    // Pinned by apps/edge/test/wo29-bridge-revendor.test.ts ("sends, then fails to log: does not throw").
    sendRoleInvite: async (env, m) => {
      const console_ = ((env as any).CONSOLE_ORIGIN as string | undefined) || "https://console.corporatetambola.com";
      const role = m.role === "host" ? "Host" : "Co-host";
      const text = `You have been invited to be a ${role} of the Corporate Housie (Tambola) game "${m.gameName}".\n\nTo accept: open ${console_} , sign in with THIS e-mail address (a code is sent to it), and press Accept under "Needs your attention".\n\nIf this was not meant for you, ignore this e-mail: nothing happens until you accept.`;
      await sendMail(env as PayEnv, env.DB, m.to, `You are invited as ${role}: ${m.gameName}`, text, clock);
    },
    // ---- the pay step (console drives; docs/PAY_STEP.md in the console repo). Tambola holds NO wallet and takes NO money here: Moneypenny charged the credits, the console says "paid", this game unlocks the game. ----
    payInfo: async (env, o) => { // read-only
      const g = await env.DB.prepare("SELECT org, cap, pack, config, cancelled_ms, unplayed_ms, (SELECT end_ms FROM life WHERE eid=engagement.id) AS end_ms FROM engagement WHERE id=?").bind(o.eid).first<{ org: string | null; cap: number; pack: number | null; config: string | null; cancelled_ms: number | null; unplayed_ms: number | null; end_ms: number | null }>();
      const who = await env.DB.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(o.sub).first<{ org: string }>();
      const owner = !!(g && who && g.org && who.org === g.org);
      if (!owner || !g) return { owner: false, item: null, paid: false };
      const up = await freeUpgrade(env, o.eid, clock);
      if (up) return { owner: true, item: payOff(env) || !up.chosen ? null : String(up.chosen), paid: false };
      const paid = Number(g.pack ?? 0) > FREE_DEMO && !!(await env.DB.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`pub/${o.eid}`).first());
      const size = PACKS.find((p) => p[0] >= Number(g.cap));
      // a game that is over (ended, cancelled or closed) with nothing paid has nothing to pay: no payment may start for it
      const over = !!g.cancelled_ms || !!g.unplayed_ms || (!!g.end_ms && Number(g.end_ms) <= clock);
      return { owner: true, item: payOff(env) || (over && !paid) ? null : paid ? String(g.pack) : size && Number(g.cap) > FREE_DEMO ? String(size[0]) : null, paid };
    },
    markPaid: async (env, o) => { // repeatable by orderRef; a definite refusal means NOTHING was changed
      const refuse = (m: string) => Object.assign(new Error(m), { definite: true });
      const db = env.DB, now = o.nowMs;
      if (payOff(env)) throw refuse("This game does not take payment through the console yet.");
      const g = await db.prepare("SELECT org, cap, pack, start_round, created_ms, cancelled_ms, unplayed_ms, (SELECT end_ms FROM life WHERE eid=engagement.id) AS end_ms FROM engagement WHERE id=?").bind(o.eid).first<any>();
      const who = await db.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(o.sub).first<{ org: string }>();
      if (!g || !who || !g.org || who.org !== g.org) throw refuse("This game does not belong to the person who paid.");
      if (await db.prepare("SELECT 1 AS x FROM payment WHERE id=? AND status='paid'").bind(o.orderRef).first()) return; // this order already marked it: repeat
      const late = async (m: string) => { await flagLateUpgrade(env, o, m); return refuse(m); };
      if (g.cancelled_ms || g.unplayed_ms) throw await late("This game was cancelled or closed.");
      // money for a game that has ended is never turned into a bigger or paid game: the console keeps it for a person to review
      if (g.end_ms && Number(g.end_ms) <= now) throw await late("This game has ended.");
      if (Number(g.cap) <= FREE_DEMO && (await db.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`pub/${o.eid}`).first()) && (await endedEarly(env, o.eid, now))) throw await late("This game has ended.");
      const up = await freeUpgrade(env, o.eid, now);
      if (!up && Number(g.pack ?? 0) > 0) throw await late("This game is already paid by another payment.");
      const pack = Number(o.item);
      const size = PACKS.find((p) => p[0] >= Number(g.cap));
      // a free game takes whichever paid size was really paid for (the choice may have changed since the payment opened); any other game only its own size
      if (up ? !PACKS.some((p) => p[0] === pack) : !size || size[0] !== pack) throw await late("The size paid for is not the size of this game.");
      const test = await testFlag(env);
      // the pack record: no money in this game's books (amount 0, no Razorpay ids); the order id of Moneypenny is the payment id. No invoice, no commission here: those belong to IT Services and Moneypenny.
      // ONE batch (D1 runs it as one transaction): a write that fails leaves no payment row behind, so the console's repeat does the whole thing again
      const writes = [
        db.prepare("INSERT OR IGNORE INTO payment(id,org,email,pack,currency,amount,tax,status,created_ms,paid_ms,meta,result,is_test) VALUES(?,?,?,?,?,0,0,'paid',?,?,?,?,?)").bind(o.orderRef, g.org, pendingEmail(o.orderRef), pack, "INR", now, now, JSON.stringify({ eid: o.eid, via: "console", orderRef: o.orderRef }), JSON.stringify({ ok: true, orderId: o.orderRef, pack, published: true, eid: o.eid, via: "console" }), test),
        db.prepare("INSERT OR IGNORE INTO entitlement(id,org,pack,payment_id,eid,created_ms) VALUES(?,?,?,?,?,?)").bind("ent_" + o.orderRef, g.org, pack, o.orderRef, o.eid, now),
        up // the free game keeps its id, ticket numbers and joined people: only the size rises and the demo mark goes
          ? db.prepare(`UPDATE engagement SET pack=?, cap=?, config=${owner28On(g) ? "json_set(json_remove(config,'$.demo'),'$.verify','id'), closed=1" : "json_remove(config,'$.demo')"} WHERE id=? AND org=? AND cancelled_ms IS NULL AND unplayed_ms IS NULL`).bind(pack, pack, o.eid, g.org) // 28 Dec 2026: a game made under the new rules is by invitation and ID only once it is paid
          : db.prepare("UPDATE engagement SET pack=?, cap=MIN(cap, ?) WHERE id=? AND org=? AND pack=0 AND cancelled_ms IS NULL AND unplayed_ms IS NULL").bind(pack, pack, o.eid, g.org),
        db.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`pub/${o.eid}`, String(now)),
        db.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`paidby/${o.eid}`, JSON.stringify({ by: "organizer", ms: now, via: "console" })),
      ];
      if (!up && (1692803367 + (Number(g.start_round) - 1) * 3) * 1000 <= now) { // a free game was never held: its numbers are not moved // it was held because it was not paid at its start time: the first number comes 2 minutes after the payment, as for any late payment (pay.ts)
        const restart = Math.floor((now / 1000 - 1692803367) / 3) + 2 + LATE_PAY_LEAD_ROUNDS - GRACE_ROUNDS;
        writes.push(db.prepare("UPDATE engagement SET start_round=? WHERE id=?").bind(restart, o.eid));
      }
      await db.batch(writes);
      if (up) await startFitsSize(env as any, o.eid, now, LATE_PAY_LEAD_ROUNDS); // REG-S0239: a free game that became a bigger paid one
    },
    // Housie 1.17.22 (WO-29, D-23; console bridge build 3): the bridge opens /api/console/payable and /api/console/paid only when this answers exactly "1".
    // It reads the game's ONE switch reader (pay-flag.ts), so the console pay step is open exactly when the game's own pay routes are shut (PAY_VIA_CONSOLE written and not "0").
    // Nothing about the switch itself changes: with the site's "0" both routes now give the ordinary 404 (closed), as the console contract asks.
    payFlag: (env) => (payViaConsoleOn(env as { PAY_VIA_CONSOLE?: string }) ? "1" : undefined),
    seal: async (env, t) => sealText(env as any, t),
    unseal: async (env, s) => (await openText(env as any, s)) ?? "",
  };
  return ad;
}

/** With PAY_VIA_CONSOLE written and not "1" (this site's setting is "0") the console takes no payment for this game: nothing is payable and no paid notice is accepted. The same rule as Corporate Lucky Draw. */
const payOff = (env: Env): boolean => { const f = (env as { PAY_VIA_CONSOLE?: string }).PAY_VIA_CONSOLE; return f !== undefined && !payViaConsoleOn(env as { PAY_VIA_CONSOLE?: string }); }; // 1.17.7: the shared reader (pay-flag.ts)

/** Until when the results of a game that is over may still be read through the console, or null (not over, cancelled, or the report period has passed). */
export async function reportUntil(env: Env, eid: string, now: number): Promise<number | null> {
  const r = await env.DB.prepare("SELECT cancelled_ms, (SELECT end_ms FROM life WHERE eid=engagement.id) AS end_ms FROM engagement WHERE id=?").bind(eid).first<{ cancelled_ms: number | null; end_ms: number | null }>();
  if (!r || r.cancelled_ms || !r.end_ms || Number(r.end_ms) > now) return null;
  const until = Number(r.end_ms) + REPORT_LINK_MS;
  return now < until ? until : null;
}

/** What the results key of a finished game may call: reading that game's results, log and winners. Nothing is changed with it. */
const REPORT_READS = new Set(["info", "participants", "summary", "claims", "results", "prizes", "life", "gamelog", "changes", "control", "control/request", "names", "seats", "reportlink"]);
export function reportKeyMayCall(eid: string, method: string, path: string): boolean {
  if (method !== "GET") return false;
  if (path === "/api/whoami" || path === "/api/notices") return true;
  const m = /^\/api\/z\/([^/]+)\/(.+)$/.exec(path);
  return !!m && decodeURIComponent(m[1] as string) === eid && REPORT_READS.has(m[2] as string);
}

/** true when the game a console key is tied to is over or cancelled: such a key stops at its very next request */
export async function keyGameEnded(env: Env, eid: string, now: number): Promise<boolean> {
  const r = await env.DB.prepare("SELECT cancelled_ms, (SELECT end_ms FROM life WHERE eid=engagement.id) AS end_ms FROM engagement WHERE id=?").bind(eid).first<{ cancelled_ms: number | null; end_ms: number | null }>();
  return !r || !!r.cancelled_ms || (!!r.end_ms && Number(r.end_ms) <= now);
}

/** What a console key that is tied to ONE game may call: that game's own addresses, who-am-I, notices, invoices and payment. Everything account-wide (history, team, keys, credit list, new games, owner tools) is refused. */
export function scopedKeyMayCall(eid: string, method: string, path: string): boolean {
  if (path === "/api/whoami" || path === "/api/notices") return true;
  if (path.startsWith("/api/invoice/") || path.startsWith("/api/paylink/")) return true;
  if (path === "/api/checkout" || path === "/api/payments/status" || path.startsWith("/api/payments/")) return true; // the payer is checked again against the game inside pay.ts
  const m = /^\/api\/z\/([^/]+)(\/.*)?$/.exec(path);
  if (m) return decodeURIComponent(m[1] as string) === eid;
  return false;
}

/** PAY_VIA_CONSOLE = "1" (owner order 27 Nov 2026): this game's own pay, credit and proforma routes answer 410 and nothing is opened with Razorpay. Money is the console's (-> Moneypenny -> IT Services). The code and tables stay for rollback (flag off = as before).
 *  NOT blocked: Razorpay's own notice (/api/payments/webhook) and read-only status, so a payment made before the switch is still recorded; invoices already issued stay readable. */
export const PAY_VIA_CONSOLE_BLOCKED = /^\/api\/(checkout|proforma|org\/credit|payments\/(test|paytest|verify))(\/|$)|^\/api\/z\/[A-Za-z0-9_-]{4,40}\/(pay-with-credit|apply-credit|paylink)$|^\/api\/paylink\/[0-9a-f]{48}(\/checkout)?$/;
export function payViaConsoleBlock(env: { PAY_VIA_CONSOLE?: string; CONSOLE_ORIGIN?: string }, method: string, path: string): Response | null {
  if (!payViaConsoleOn(env) || method === "OPTIONS" || !PAY_VIA_CONSOLE_BLOCKED.test(path)) return null; // 1.17.7 fix (B-7/A-L1): the ONE shared reader (pay-flag.ts)
  return new Response(JSON.stringify({ error: "Payments for this game are made in your console.", console: (env.CONSOLE_ORIGIN || "https://console.corporatetambola.com").replace(/\/$/, "") }), { status: 410, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
