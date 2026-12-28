// Payment records on the Worker (WO-24). Money is taken in the console (console-adapter.ts); this site opens NO payment order of its own.
//   webhook   -> Razorpay's signed notice for an order opened before WO-24 (signature checked), so money already paid is still recorded
//   fulfil    -> idempotent: one ENTITLEMENT for the pack, an invoice is issued, mail is sent
//   checkout  -> a labelled TEST payment only (TEST mode, or env TEST_MODE = "1"); nothing is charged
//   invoices and credit notes already issued stay readable.
// Needs the `nodejs_compat` flag (billing uses node:crypto HMAC).
import { recordFunnelForOrg } from "./visits";
import { owner28On } from "./owner28";
import {
  BRANDS, DEFAULT_COMPANY, companyGaps, createOrder, fetchPayment, capturePayment, paymentInfo, financialYear, formatInvoiceNumber, renderInvoiceHtml, renderInvoiceText, splitGst, toMinor,
  verifyPaymentSignature, verifyWebhookSignature, type Company, type CreatedOrder, type InvoiceData, type RazorpayConfig,
} from "../../../packages/billing/src";
import { PACKS, price } from "../../../packages/shared/src/pricing";
import { GRACE_ROUNDS } from "../../../packages/beacon/src/config";
import type { D1, Env } from "./worker";
import { sendMail } from "./mail";
import { keepLegalParty } from "./legal";
import { HELD_CREDIT_LINE } from "./console-words";
import { notifyOwnerOfPaidOrder, ownerAddress } from "./owner-mail";
import { PdfDoc, NAVY } from "./pdf";
import { BADGE_PX } from "./badge-px";
import { ledgerFields, logWebhook, siteOf, type HookRecord } from "./ledger";
import { partnerCode, phoneHashFor, recordCommission, refCode } from "./partners";
import { helperRefFor } from "./helpdesk";
import { attemptStatusOf, derivedEventKey, eventSeen, markEventSeen, recordAttempt, recordRefund, storePaymentDetails, txnIdOf } from "./ledgerc";
import { getMode, testFlag, type ModeEnv } from "./mode";
import { type LaneEnv } from "./mail-lanes";
import { strictAccountEmail, normAccountEmail } from "./empid";
import { INVOICE_AFTER_MS, chosenCountry, isPayFirst, isPendingEmail, orderCurrency, pendingEmail } from "./payfirst";
import { consentMissing, recordConsent } from "./consent";
import { PRICE_LINE, adjustFor, adjustMeta } from "./price-adjust";
import { creditAppliedFor, creditFromPayment, creditUsesFor, mailCreditCreated, restoreCreditUses, rs, teamEmails } from "./credit";

export interface PayEnv extends Env, Pick<ModeEnv, "OWNER_EMAIL" | "TEST_MAIL_ALLOW">, LaneEnv {
  RAZORPAY_KEY_ID?: string; RAZORPAY_KEY_SECRET?: string; RAZORPAY_WEBHOOK_SECRET?: string; RAZORPAY_BASE_URL?: string; RAZORPAY_INTERNATIONAL?: string;
  PARTNER_COMMISSION_RATE?: string; TEST_MODE?: string; COMPANY_JSON?: string; RESEND_API_KEY?: string; CF_EMAIL_TOKEN?: string; CF_ACCOUNT_ID?: string; FREE_LAUNCH?: string; MAIL_FROM?: string; MAIL_REPLY_TO?: string; PUBLIC_ORIGIN?: string; PAY_HOP_URL?: string; PAY_SERVICE_KEY?: string; PAY_VIA_CONSOLE?: string; PAY_SERVICE_URL?: string; PAY_SITE?: string;
}

export const PAY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS payment (id TEXT PRIMARY KEY, org TEXT, email TEXT NOT NULL, pack INTEGER NOT NULL, currency TEXT NOT NULL, amount REAL NOT NULL, tax REAL NOT NULL, rzp_order_id TEXT UNIQUE, rzp_payment_id TEXT, status TEXT NOT NULL, created_ms INTEGER NOT NULL, paid_ms INTEGER, meta TEXT NOT NULL, result TEXT, ref TEXT, buyer_phone_hash TEXT)`,
  `CREATE TABLE IF NOT EXISTS invoice (token TEXT PRIMARY KEY, payment_id TEXT UNIQUE NOT NULL, brand TEXT NOT NULL, fy TEXT NOT NULL, seq INTEGER NOT NULL, number TEXT NOT NULL, issued_ms INTEGER NOT NULL, data TEXT NOT NULL, UNIQUE (brand, fy, seq))`,
  `CREATE TABLE IF NOT EXISTS entitlement (id TEXT PRIMARY KEY, org TEXT NOT NULL, pack INTEGER NOT NULL, payment_id TEXT NOT NULL, eid TEXT, created_ms INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS organizer_email (email_hash TEXT PRIMARY KEY, org TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, to_addr TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, at_ms INTEGER NOT NULL, sent INTEGER NOT NULL DEFAULT 0)`,
];

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const randHex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, "0")).join("");
const brand = BRANDS.corporate_tambola;
/** Payment attempts one network address may start through pay links in a day. */
/** A DEMO GAME (worker.ts): config.demo is true. Free, up to 10 people; a paid order made for it (meta.convert) turns it into a real game of the paid size. */
const isDemoCfg = (config: string | null | undefined): boolean => { try { return !!(config && JSON.parse(config).demo === true); } catch { return false; } };

export const company = (env: PayEnv): Company => { try { return { ...DEFAULT_COMPANY, ...(env.COMPANY_JSON ? JSON.parse(env.COMPANY_JSON) : {}) }; } catch { return DEFAULT_COMPANY; } };
/** The gateway's keys, used ONLY to check its signed notice and read what it reports about an order opened before WO-24. No order is created with them. */
const rzpOf = (env: PayEnv): (RazorpayConfig) | null => (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET ? { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET, baseUrl: env.RAZORPAY_BASE_URL } : null);
/** Optional switch (env FREE_LAUNCH="1"): engagements of up to FREE_CAP participants may be published without a purchase. Building a draft is always free.
 *  FREE_CAP is 10 (owner decision, 17 Dec 2026: "housie is free for demo upto 10 people, not for 100"). Anything bigger needs a paid pack. */
export const FREE_CAP = 10, MAX_DRAFTS = 10;
/** A game held for payment begins this many rounds (3 s each = 2 minutes) after the payment is confirmed. */
export const LATE_PAY_LEAD_ROUNDS = 40;
export const freeLaunch = (env: PayEnv) => env.FREE_LAUNCH === "1";
export const payMode = (env: PayEnv) => (rzpOf(env) ? "razorpay" : env.TEST_MODE === "1" ? "test" : "off");

async function body(req: Request, max = 4096): Promise<any | null> { const t = await req.text(); if (t.length > max) return null; try { const v = JSON.parse(t); return v && typeof v === "object" ? v : null; } catch { return null; } }

/** This game's twins of the two helpers Bingo keeps in emailkey.ts: the lower-cased address of an account (empty when it holds a space or an invisible character), and the address Razorpay gave (null when it is refused). */
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const refusedMail = (raw: unknown): string | null => strictAccountEmail(raw) || null;
const accountEmail = (raw: unknown): string => normAccountEmail(raw);
/** The public "Payment Testing" page (Rs 1 / US$ 1, owner order 2026-10-10): a REAL payment that buys nothing. It never touches packs, credit, commission or the real invoice series; the receipt is numbered PAYTEST-<year>-<n> and the row is flagged is_test so it stays out of the owner's reports. */
async function fulfilPaytest(env: PayEnv, p: any, meta: any, now: number) {
  const db = env.DB;
  const co = company(env), fy = financialYear(new Date(now));
  const rz = rzpOf(env); let pinfo: ReturnType<typeof paymentInfo> | undefined;
  if (rz && p.rzp_payment_id) { try { pinfo = paymentInfo(await fetchPayment(rz, p.rzp_payment_id)); } catch { /* the receipt still prints without it */ } }
  const seq = -(((await db.prepare("SELECT COUNT(*) AS c FROM invoice WHERE brand=? AND fy=? AND seq<0").bind(brand.id, fy).first<{ c: number }>())?.c ?? 0) + 1);
  const number = `PAYTEST-${fy}-${-seq}`;
  const tax = splitGst(p.amount, p.currency, co.stateCode, undefined);
  const data: InvoiceData = { number, issuedAt: now, brand, company: co, draft: false, buyer: { name: meta.org || meta.name || p.email, gstin: meta.taxId || undefined, email: p.email, phone: meta.phone || undefined, country: meta.country }, currency: p.currency,
    lines: [{ description: `${brand.name}: payment test (nothing was bought)`, quantity: 1, amount: tax.taxable }], tax, paymentRef: p.rzp_payment_id ?? undefined, orderRef: p.id, paidAtMs: pinfo?.createdAtMs ?? now,
    organizer: { name: meta.name, email: p.email, phone: meta.phone || undefined }, ...(meta.testRef ? { game: { id: meta.testRef } } : {}), ...(pinfo ? { pay: pinfo } : {}), note: "This receipt is for a payment test. No game, pack or credit was bought." };
  const token = "inv_" + randHex(16);
  await db.prepare("INSERT OR IGNORE INTO invoice(token,payment_id,brand,fy,seq,number,issued_ms,data) VALUES(?,?,?,?,?,?,?,?)").bind(token, p.id, brand.id, fy, seq, number, now, JSON.stringify(data)).run();
  const origin = env.PUBLIC_ORIGIN ?? meta.origin ?? "";
  await sendMail(env, db, p.email, `${brand.name}: payment test received, receipt ${number}`, `Thank you. Your payment test worked. Nothing was bought.

INVOICE
${renderInvoiceText(data)}
View or print it: ${origin}/api/invoice/${token}`, now);
  const result = { ok: true, paytest: true, orderId: p.id, total: p.amount, currency: p.currency, invoiceUrl: `/api/invoice/${token}`, invoiceNumber: number, razorpayPaymentId: p.rzp_payment_id ?? null, payer: { email: isPendingEmail(p.email) ? null : p.email, phone: meta.phone ?? null, method: pinfo?.methodLabel ?? null, methodDetail: pinfo?.detail ?? null } };
  await db.prepare("UPDATE payment SET status='paid', paid_ms=?, result=? WHERE id=?").bind(now, JSON.stringify(result), p.id).run();
  return { result };
}

/** Completes a payment exactly once: the browser's verify call and the payment provider's webhook can arrive together, so the first to arrive takes the payment ('paying') and the other waits for its answer instead of making a second set of mails and invoice numbers. */
export async function fulfil(env: PayEnv, paymentId: string, now: number, spend: (n: number) => Promise<boolean>) {
  const db = env.DB;
  const cur = await db.prepare("SELECT status FROM payment WHERE id=?").bind(paymentId).first<{ status: string }>();
  if (!cur || cur.status === "paid") return fulfilInner(env, paymentId, now, spend);
  const got = await db.prepare("UPDATE payment SET status='paying', paid_ms=? WHERE id=? AND (status NOT IN ('paid','paying') OR (status='paying' AND (paid_ms IS NULL OR paid_ms < ?)))").bind(now, paymentId, now - 120_000).run(); // a 'paying' claim is a lease of two minutes: if the call that took it died, the next one takes over
  if (((got as any).meta?.changes ?? 0) === 0) {
    for (let i = 0; i < 25; i++) { // the other call is finishing it: wait for its answer (up to about 5 seconds) and give the same one
      const q = await db.prepare("SELECT status, result FROM payment WHERE id=?").bind(paymentId).first<{ status: string; result: string | null }>();
      if (q?.status === "paid") return { result: JSON.parse(q.result ?? "{}") };
      if (q?.status !== "paying") break;
      await new Promise((r) => setTimeout(r, 200));
    }
    return { error: "Your payment is being finished. Please wait a moment and refresh.", status: 409 };
  }
  try {
    const r: any = await fulfilInner(env, paymentId, now, spend);
    if (r && "error" in r) await db.prepare("UPDATE payment SET status=?, paid_ms=NULL WHERE id=? AND status='paying'").bind(cur.status, paymentId).run(); // not completed: back to what it was, so a retry can finish it
    return r;
  } catch (e) { await db.prepare("UPDATE payment SET status=?, paid_ms=NULL WHERE id=? AND status='paying'").bind(cur.status, paymentId).run(); throw e; }
}
async function fulfilInner(env: PayEnv, paymentId: string, now: number, spend: (n: number) => Promise<boolean>) {
  const db = env.DB;
  let p = await db.prepare("SELECT * FROM payment WHERE id=?").bind(paymentId).first<any>();
  if (!p) return { error: "Unknown payment.", status: 404 };
  if (p.status === "paid") return { result: JSON.parse(p.result ?? "{}") };
  if (!(await spend(6))) return { error: "Busy day. Your payment is safe; this will complete shortly.", status: 503 };
  let meta = JSON.parse(p.meta);
  ({ p, meta } = await adoptRazorpayPayer(env, p, meta)); // Razorpay-first: the payer's e-mail and mobile are the ones Razorpay checked
  if (meta.paytest) return fulfilPaytest(env, p, meta, now);
  const eh = await sha("email|" + normAccountEmail(p.email));
  let org: string | null = meta.orgId ?? (await db.prepare("SELECT org FROM organizer_email WHERE email_hash=?").bind(eh).first<{ org: string }>())?.org ?? null;
  let organizerKey: string | null = null;
  const test = p.is_test ? 1 : 0; // a payment made in TEST mode (mode.ts): everything it creates is flagged too
  if (meta.orgId) await db.prepare("INSERT OR IGNORE INTO organizer_email(email_hash,org) VALUES(?,?)").bind(eh, meta.orgId).run(); // the confirmed email can sign this organizer in too
  if (!org) { // a first purchase makes the organizer; the key is shown once (and mailed)
    org = randHex(8); organizerKey = "ctk_" + randHex(24);
    await db.batch([
      db.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) VALUES(?,?,?,0,?,?)").bind(await sha("key|" + organizerKey), org, "master", now, test),
      db.prepare("INSERT INTO organizer_email(email_hash,org,is_test) VALUES(?,?,?)").bind(eh, org, test),
    ]);
  }
  // NO REFUNDS (docs/ROLES_AND_CONSOLE_SPEC_6.md): a payment that arrives for a game that was cancelled, or that closed as "did not start", is kept as CREDIT for the account. It buys no pack.
  const closedGame = meta.eid ? await db.prepare("SELECT id, org, config, cancelled_ms, unplayed_ms FROM engagement WHERE id=? AND org=?").bind(meta.eid, org).first<any>() : null;
  const closed = !!(closedGame && (closedGame.cancelled_ms || closedGame.unplayed_ms));
  if (!closed) await db.prepare("INSERT OR IGNORE INTO entitlement(id,org,pack,payment_id,eid,created_ms) VALUES(?,?,?,?,NULL,?)").bind("ent_" + p.id, org, p.pack, p.id, now).run();
  let published: string | null = null, restart: number | null = null, converted = false;
  if (meta.eid && meta.convert && !closed) { // "Make this a real game": the DEMO GAME keeps its id, its people and its numbers; the demo mark goes, the size becomes the paid pack. Guarded on the mark itself, so a second paid order for the same game changes nothing more.
    const g = await db.prepare("SELECT config, created_ms, closed FROM engagement WHERE id=? AND org=?").bind(meta.eid, org).first<{ config: string | null; created_ms: number | null; closed: number | null }>();
    if (g && isDemoCfg(g.config)) {
      let c: any = {}; try { c = g.config ? JSON.parse(g.config) : {}; } catch { c = {}; }
      delete c.demo;
      // 28 Dec 2026: a demo game may be open to anyone; once it is a real game made under the new rules it is by invitation and ID only
      const idOnly = owner28On(g);
      if (idOnly) c.verify = "id";
      const up = await db.prepare("UPDATE engagement SET pack=?, cap=?, config=?, closed=? WHERE id=? AND org=? AND config=? AND cancelled_ms IS NULL AND unplayed_ms IS NULL").bind(p.pack, p.pack, JSON.stringify(c), idOnly ? 1 : g.closed, meta.eid, org, g.config).run();
      if ((up.meta?.changes ?? 0) > 0) {
        converted = true; published = meta.eid;
        restart = await startFitsSize(env as any, meta.eid, now, LATE_PAY_LEAD_ROUNDS); // REG-S0239: a Start-button game grown too large starts by itself, never in the past
        await db.prepare("UPDATE entitlement SET eid=? WHERE id=? AND eid IS NULL").bind(meta.eid, "ent_" + p.id).run();
        await db.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`pub/${meta.eid}`, String(now)).run(); // a demo draft paid for before publishing is published by the payment, like any draft
        if (meta.paidBy) await db.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`paidby/${meta.eid}`, JSON.stringify({ by: meta.paidBy, ms: now, converted: true })).run();
        await db.prepare("INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)").bind(`converted/${meta.eid}`, JSON.stringify({ ms: now, pack: p.pack, payment: p.id })).run(); // the trail: when the demo became a real game
      }
    }
  } else if (meta.eid) { // publish the draft this payment was made for (only if it is still an unpublished draft of the same organizer)
    const up = await db.prepare("UPDATE engagement SET pack=?, cap=MIN(cap, ?) WHERE id=? AND org=? AND pack=0 AND cancelled_ms IS NULL AND unplayed_ms IS NULL").bind(p.pack, p.pack, meta.eid, org).run(); /* the size can never end above what was paid for: a size raised in a second tab while the payment window was open is brought back to the pack */ // a cancelled game is never published by a late payment
    if ((up.meta?.changes ?? 0) === 0 && !closed && test) { // F-04 (TEST mode only, nothing was charged): a second test payment for a draft ANOTHER payment already published is refused. A LIVE second payment is never refused (the money is taken, no refunds): it keeps its own entitlement, a spare pack kept by the account (UC-15)
      const mine = await db.prepare("SELECT eid FROM entitlement WHERE id=?").bind("ent_" + p.id).first<{ eid: string | null }>(); // a retry of the payment that itself published it is not a duplicate
      const already = await db.prepare("SELECT 1 AS x FROM engagement WHERE id=? AND org=? AND pack>0").bind(meta.eid, org).first();
      if (already && !mine?.eid) { await db.prepare("DELETE FROM entitlement WHERE id=? AND eid IS NULL").bind("ent_" + p.id).run(); return { error: "This game is already published.", status: 409 }; }
    }
    if ((up.meta?.changes ?? 0) > 0) {
      await db.prepare("UPDATE entitlement SET eid=? WHERE id=? AND eid IS NULL").bind(meta.eid, "ent_" + p.id).run(); published = meta.eid;
      await db.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`pub/${meta.eid}`, String(now)).run(); // paying also publishes
      if (meta.paidBy) await db.prepare("INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)").bind(`paidby/${meta.eid}`, JSON.stringify({ by: meta.paidBy, ms: now, ...(meta.viaCredit ? { via: "credit" } : {}) })).run(); // who paid: organizer, host or co-host (and "credit" when credit paid for it)
      const st = await db.prepare("SELECT start_round FROM engagement WHERE id=?").bind(meta.eid).first<{ start_round: number }>();
      if (st && (1692803367 + (st.start_round - 1) * 3) * 1000 <= now) { // it was held because it was not paid at its start time: the first number now comes 2 minutes after the payment was confirmed, for everyone already waiting
        restart = Math.floor((now / 1000 - 1692803367) / 3) + 2 + LATE_PAY_LEAD_ROUNDS - GRACE_ROUNDS; // 2 minutes to the first number: the 2-minute setup window (GRACE_ROUNDS = 40) is all of it, so the clock start is the next round
        await db.prepare("UPDATE engagement SET start_round=? WHERE id=?").bind(restart, meta.eid).run();
      }
    }
  }
  if (published && typeof meta.creditInr === "number") await restoreCreditUses(db, published, now, meta.creditInr); // credit applied after this checkout was opened is given back: the game is already covered
  const cuses = published ? await creditUsesFor(db, published) : [];
  const creditTotal = Math.round(cuses.reduce((t, u) => t + u.amount, 0) * 100) / 100;
  if (meta.deferInvoice) return paidFirst(env, p, meta, { org, organizerKey, published, restart, closed, closedGame, converted, now }); // Razorpay-first: paid now, the tax invoice follows (issueInvoice below)
  // invoice: brand-wise numbering per financial year; the legal entity is always the supplier; missing supplier details => DRAFT, never a fake valid invoice
  const co = company(env);
  const fy = financialYear(new Date(now));
  const tax = splitGst(p.amount, p.currency, co.stateCode, meta.taxId);
  const token = "inv_" + randHex(16);
  // a test payment never uses a number of the real series: it gets a negative sequence and a TEST- number, and the invoice is marked as a draft
  const seq = test
    ? -(((await db.prepare("SELECT COUNT(*) AS c FROM invoice WHERE brand=? AND fy=? AND seq<0").bind(brand.id, fy).first<{ c: number }>())?.c ?? 0) + 1)
    : ((await db.prepare("SELECT COALESCE(MAX(seq),0) AS m FROM invoice WHERE brand=? AND fy=? AND seq>0").bind(brand.id, fy).first<{ m: number }>())?.m ?? 0) + 1;
  const number = test ? `TEST-${fy}-${-seq}` : formatInvoiceNumber(brand, fy, seq);
  // what Razorpay itself recorded (method, masked UPI id / card tail, bank reference, its own time): printed on the invoice and kept in the payment's meta. A failed lookup never blocks the invoice.
  const rz = rzpOf(env); let pinfo: ReturnType<typeof paymentInfo> | undefined;
  if (rz && p.rzp_payment_id && !test) { try { pinfo = paymentInfo(await fetchPayment(rz, p.rzp_payment_id)); await db.prepare("UPDATE payment SET meta=? WHERE id=?").bind(JSON.stringify({ ...meta, rzp: pinfo }), p.id).run(); } catch { pinfo = meta.rzp; } } else if (meta.rzp) pinfo = meta.rzp;
  const eidForInvoice = meta.eid ?? published ?? undefined;
  let gameName: string | undefined, gameStart: number | undefined, contact: any = {};
  if (eidForInvoice) {
    try { const g = await db.prepare("SELECT config, start_round FROM engagement WHERE id=?").bind(eidForInvoice).first<{ config: string | null; start_round: number }>(); if (g) { try { const c = g.config ? JSON.parse(g.config) : {}; if (typeof c.name === "string" && c.name) gameName = c.name.slice(0, 120); } catch { /* the id is the name */ } gameStart = (1692803367 + (g.start_round - 1) * 3) * 1000; } } catch { /* optional */ }
    try { const r = await db.prepare("SELECT v FROM kv WHERE k=?").bind(`contact/${eidForInvoice}`).first<{ v: string }>(); contact = r ? JSON.parse(r.v) : {}; } catch { contact = {}; }
  }
  const organizer = { name: meta.paidBy && meta.paidBy !== "organizer" ? contact.name : meta.name ?? contact.name, org: meta.org || undefined, email: contact.email ?? p.email, phone: contact.phone ? String(contact.phone) : meta.phone };
  const cp = meta.priceAdjust && !closed && creditTotal === 0 ? meta.priceAdjust as { listMinor: number; adjustMinor: number; netMinor: number } : null; // the owner set a price for this game: the invoice shows ONE line with the amount actually charged
  const cpnLines = cp && Math.round(p.amount * 100) === cp.netMinor ? [{ description: `${brand.name}: up to ${p.pack} participants (one game), ${PRICE_LINE}`, quantity: 1, amount: tax.taxable }] : null;
  const data: InvoiceData = { number, issuedAt: now, brand, company: co, draft: !!test || companyGaps(co).length > 0, buyer: { name: meta.org || meta.name || "", gstin: meta.taxId || undefined, email: p.email, phone: meta.phone || undefined, country: meta.country }, currency: p.currency,
    lines: cpnLines ?? [{ description: closed ? `${brand.name}: payment received after the game closed (kept as credit)` : `${brand.name}: up to ${p.pack} participants (one game)${creditTotal > 0 ? (p.amount > 0 ? ", balance after credit" : ", paid from credit") : ""}`, quantity: 1, amount: tax.taxable }], tax, paymentRef: p.rzp_payment_id ?? undefined, orderRef: p.id, paidAtMs: pinfo?.createdAtMs ?? now, ...(eidForInvoice ? { game: { id: eidForInvoice, ...(gameName ? { name: gameName } : {}), ...(gameStart ? { startMs: gameStart } : {}) } } : {}), organizer, ...(pinfo ? { pay: pinfo } : {}),
    ...(creditTotal > 0 ? { note: `${cuses.map((u) => `Paid from credit of invoice ${u.invoice ?? u.credit_id}: ${rs(u.amount, p.currency)}`).join("; ")}.` } : {}) };
  await db.prepare("INSERT OR IGNORE INTO invoice(token,payment_id,brand,fy,seq,number,issued_ms,data) VALUES(?,?,?,?,?,?,?,?)").bind(token, p.id, brand.id, fy, seq, number, now, JSON.stringify(data)).run();
  const origin = env.PUBLIC_ORIGIN ?? meta.origin ?? "";
  const keptCredit = closed ? await creditFromPayment(db, { ...p, paid_ms: now }, org, meta.eid, now, "late") : null; // a payment for a cancelled or closed game: credit, never a refund
  const lines = [
    closed ? `Thank you. Your payment was received after the game "${meta.eid}" had been cancelled or closed. It stays as credit${keptCredit ? ` until ${new Date(keptCredit.expires_ms - 1).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}` : ""}. ${HELD_CREDIT_LINE}` : `Thank you. Payment received for up to ${p.pack} participants.`,
    closed ? "The organizer has been told." : converted ? `Your demo game is now a real game for up to ${p.pack} people. It carries on exactly as it is: the same link, the same people, the same numbers; more people can join, up to the number you chose. Your console: ${origin}/zc.html?e=${published}` : published ? `Your game is live. Share the link from your console: ${origin}/zc.html?e=${published}` : organizerKey ? `Your organizer key (keep it to yourself, it is shown only once): ${organizerKey}\nOpen ${origin}/zc.html and paste it to begin.` : `Use your existing organizer key at ${origin}/zc.html to create this game.`,
    `\nINVOICE\n${renderInvoiceText(data)}\nView or print it: ${origin}/api/invoice/${token}`,
  ];
  await sendMail(env, db, p.email, `${brand.name}: payment received, invoice ${number}`, lines.join("\n\n"), now);
  // the same invoice goes to the organizer's own e-mail when someone else paid (a Co-host or a pay link) or the organizer's e-mail differs from the payer's
  const orgMail = typeof organizer.email === "string" ? strictAccountEmail(organizer.email).toLowerCase() : "";
  const teamTo = await teamEmails(env, org, eidForInvoice || meta.eid || null).catch(() => null), invSeen = new Set<string>([p.email.trim().toLowerCase()]), invTo: string[] = []; // the organizer and every Host get the invoice once; the payer already has the receipt
  for (const t0 of [orgMail, teamTo?.organizer ?? "", ...(teamTo?.hosts ?? [])]) { const t = strictAccountEmail(t0).toLowerCase(); if (t && !invSeen.has(t)) { invSeen.add(t); invTo.push(t); } }
  const ownerSet = new Set([orgMail, (teamTo?.organizer ?? "").trim().toLowerCase()]); // the organizer gets the whole invoice; a Host only hears that the game is paid (a Host may be outside the paying company, so no buyer details and no invoice link)
  for (const to of invTo) await sendMail(env, db, to, `${brand.name}: ${ownerSet.has(to) ? `invoice ${number} for your game` : `your game ${eidForInvoice ?? ""} is paid`}`, ownerSet.has(to)
    ? `An invoice for your game${eidForInvoice ? ` ${eidForInvoice}` : ""} was issued by ${brand.name}.

INVOICE
${renderInvoiceText(data)}

View or print it: ${origin}/api/invoice/${token}
Download the PDF: ${origin}/api/invoice/${token}.pdf`
    : `Good news: the game${eidForInvoice ? ` ${eidForInvoice}` : ""} you are a Host of is paid for and ready. The organizer has the invoice. Open your Host link to see the game.`, now);
  await recordCommission(env, p, tax.taxable, now); // refer & earn: a commission row for a referred, PAID purchase only
  const result = { ok: true, orderId: p.id, pack: p.pack, total: p.amount, tax: p.tax, currency: p.currency, invoiceUrl: `/api/invoice/${token}`, invoiceNumber: number, razorpayPaymentId: p.rzp_payment_id ?? null, organizerKey, newOrganizer: !!organizerKey, published: !!published, eid: published, ...(converted ? { converted: true } : {}), restartedAtMs: restart ? (1692803367 + (restart - 1) * 3) * 1000 : null, ...(keptCredit ? { creditKept: true, creditId: keptCredit.id, creditExpiresMs: keptCredit.expires_ms } : {}) };
  await db.prepare("UPDATE payment SET status='paid', paid_ms=?, org=?, result=? WHERE id=?").bind(now, org, JSON.stringify(result), p.id).run();
  if (meta.eid) { try { await keepLegalParty(db, meta.eid, now); } catch { /* the deletion step copies it again */ } } // permanent record of who paid and the organizer's invoice details
  if (keptCredit && closedGame) await mailCreditCreated(env, keptCredit, closedGame, "late", now); // the Organizer and the Hosts are told once; the payer got the receipt above
  if (published) await recordFunnelForOrg({ ...env, DB: db }, org, "published", now); // marketing funnel (visits.ts): counted once, against the visitor's first visit
  await recordFunnelForOrg({ ...env, DB: db }, org, "paid", now);
  // E9: the owner is told of every paid order, once (the claim is inside notifyOwnerOfPaidOrder), whichever path - the webhook or the verify call - got here first
  try { await notifyOwnerOfPaidOrder((subject, text) => sendMail(env, db, ownerAddress(env), subject, text, now, { owner: true }), db, { gameLabel: brand.name, paymentId: p.id, txnId: p.txn_id ?? txnIdOf(p.id), planLabel: closed ? `payment kept as credit (up to ${p.pack} participants)` : `up to ${p.pack} participants${cpnLines ? `, owner set price: list ${rs(cp!.listMinor / 100, p.currency)}, adjustment ${cp!.adjustMinor < 0 ? "minus" : "plus"} ${rs(Math.abs(cp!.adjustMinor) / 100, p.currency)}` : ""}`, amountText: rs(p.amount, p.currency), organizerName: String(organizer.name ?? meta.name ?? ""), organizerEmail: String(organizer.email ?? p.email), eid: eidForInvoice ?? null, test: !!test }, now); } catch { /* a note to the owner never blocks a payment */ }
  return { result };
}

/** Razorpay-first (payfirst.ts): the e-mail and mobile of the payment are the ones the payer gave Razorpay, read back from Razorpay itself once the payment is captured. Only a payment that still holds the placeholder is touched: an address typed by an older caller stays. */
async function adoptRazorpayPayer(env: PayEnv, p: any, meta: any): Promise<{ p: any; meta: any }> {
  if (!isPendingEmail(p.email) || !p.rzp_payment_id) return { p, meta };
  const rz = rzpOf(env); if (!rz) return { p, meta };
  let info: ReturnType<typeof paymentInfo>;
  try { info = paymentInfo(await fetchPayment(rz, p.rzp_payment_id)); } catch { return { p, meta }; } // the invoice mails wait until the next try
  const mail = typeof info.email === "string" ? refusedMail(info.email) : null;
  if (!mail) return { p, meta };
  const contact = info.contact ? String(info.contact).slice(0, 20) : "";
  const m2 = { ...meta, rzpPayer: { email: accountEmail(mail), ...(contact ? { contact } : {}) }, ...(contact && !meta.phone ? { phone: contact } : {}) };
  await env.DB.prepare("UPDATE payment SET email=?, meta=? WHERE id=?").bind(accountEmail(mail), JSON.stringify(m2), p.id).run();
  return { p: { ...p, email: accountEmail(mail) }, meta: m2 };
}
const contactOf = async (db: D1, eid: string | undefined): Promise<any> => { if (!eid) return {}; try { const r = await db.prepare("SELECT v FROM kv WHERE k=?").bind(`contact/${eid}`).first<{ v: string }>(); return r ? JSON.parse(r.v) : {}; } catch { return {}; } };
/** The first half of a Razorpay-first payment, run at capture: the game is paid and the pack is theirs at once (nothing waits for the form); the TAX INVOICE waits for the payer's optional details (issueInvoice) or for `INVOICE_AFTER_MS`. */
async function paidFirst(env: PayEnv, p: any, meta: any, c: { org: string; organizerKey: string | null; published: string | null; restart: number | null; closed: boolean; closedGame: any; converted: boolean; now: number }) {
  const db = env.DB, { org, organizerKey, published, restart, closed, closedGame, converted, now } = c;
  const test = p.is_test ? 1 : 0, rz = rzpOf(env); let pinfo: ReturnType<typeof paymentInfo> | undefined = meta.rzp;
  if (rz && p.rzp_payment_id && !test) { try { pinfo = paymentInfo(await fetchPayment(rz, p.rzp_payment_id)); } catch { /* the method line is simply left out */ } }
  const m2 = { ...meta, ...(pinfo ? { rzp: pinfo } : {}) };
  const keptCredit = closed ? await creditFromPayment(db, { ...p, paid_ms: now }, org, meta.eid, now, "late") : null; // a payment for a cancelled or closed game: credit, never a refund
  await recordCommission(env, p, splitGst(p.amount, p.currency, company(env).stateCode, undefined).taxable, now);
  const result = { ok: true, orderId: p.id, pack: p.pack, total: p.amount, tax: p.tax, currency: p.currency, razorpayPaymentId: p.rzp_payment_id ?? null, country: meta.country ?? "IN",
    payer: { email: isPendingEmail(p.email) ? null : p.email, phone: m2.phone ?? null, method: pinfo?.methodLabel ?? null, methodDetail: pinfo?.detail ?? null },
    invoicePending: true, invoiceDueMs: now + INVOICE_AFTER_MS, invoiceUrl: null as string | null, invoiceNumber: null as string | null,
    organizerKey, newOrganizer: !!organizerKey, published: !!published, eid: published, ...(converted ? { converted: true } : {}), restartedAtMs: restart ? (1692803367 + (restart - 1) * 3) * 1000 : null, ...(keptCredit ? { creditKept: true, creditId: keptCredit.id, creditExpiresMs: keptCredit.expires_ms } : {}) };
  await db.prepare("UPDATE payment SET status='paid', paid_ms=?, org=?, result=?, meta=? WHERE id=?").bind(now, org, JSON.stringify(result), JSON.stringify(m2), p.id).run();
  if (meta.eid) { try { await keepLegalParty(db, meta.eid, now); } catch { /* the deletion step copies it again */ } }
  if (keptCredit && closedGame) await mailCreditCreated(env, keptCredit, closedGame, "late", now);
  if (published) await recordFunnelForOrg({ ...env, DB: db }, org, "published", now);
  await recordFunnelForOrg({ ...env, DB: db }, org, "paid", now);
  const contact = await contactOf(db, meta.eid ?? published ?? undefined);
  const pa = meta.priceAdjust as { listMinor: number; adjustMinor: number; netMinor: number } | undefined, cp = pa && !closed && Math.round(p.amount * 100) === pa.netMinor ? pa : null; // the owner set a price for this game and it was charged as set (no credit mixed in)
  try { await notifyOwnerOfPaidOrder((subject, text) => sendMail(env, db, ownerAddress(env), subject, text, now, { owner: true }), db, { gameLabel: brand.name, paymentId: p.id, txnId: p.txn_id ?? txnIdOf(p.id), planLabel: closed ? `payment kept as credit (up to ${p.pack} participants)` : `up to ${p.pack} participants${cp ? `, owner set price: list ${rs(cp.listMinor / 100, p.currency)}, adjustment ${cp.adjustMinor < 0 ? "minus" : "plus"} ${rs(Math.abs(cp.adjustMinor) / 100, p.currency)}` : ""}`, amountText: rs(p.amount, p.currency), organizerName: String(contact.name ?? meta.name ?? ""), organizerEmail: String(contact.email ?? (isPendingEmail(p.email) ? "" : p.email)), eid: meta.eid ?? published ?? null, test: !!test }, now); } catch { /* a note to the owner never blocks a payment */ }
  return { result };
}
/** The second half of a Razorpay-first payment: the TAX INVOICE and its mails, issued ONCE (the invoice table holds one row per payment, so a repeat only reads it back) with the optional details the payer gave. A tax invoice is never edited after this. Twin of the invoice and mail part of fulfilInner: keep the two in step. */
export async function issueInvoice(env: PayEnv, paymentId: string, now: number, spend?: (n: number) => Promise<boolean>, details?: { name: string; org: string; taxId: string }) {
  const db = env.DB;
  const p = await db.prepare("SELECT * FROM payment WHERE id=?").bind(paymentId).first<any>();
  if (!p) return { error: "Unknown payment.", status: 404 };
  const result0 = JSON.parse(p.result ?? "{}");
  const done = (inv: { token: string; number: string }, fresh: boolean) => ({ result: { ...result0, invoicePending: false, invoiceUrl: `/api/invoice/${inv.token}`, invoiceNumber: inv.number }, fresh });
  const had = await db.prepare("SELECT token, number FROM invoice WHERE payment_id=?").bind(p.id).first<{ token: string; number: string }>();
  if (had) return done(had, false);
  if (p.status !== "paid") return { error: "Your payment is still being confirmed. Please wait a moment and try again.", status: 409 };
  let meta = JSON.parse(p.meta);
  if (!meta.deferInvoice) return { result: result0, fresh: false }; // an older-style payment: its invoice was issued with the payment
  if (spend && !(await spend(4))) return { error: "Busy day. Your invoice will follow shortly.", status: 503 };
  if (details) meta = { ...meta, name: details.name, org: details.org, taxId: details.taxId };
  const test = p.is_test ? 1 : 0, org: string | null = p.org ?? null, published: string | null = result0.published ? (result0.eid ?? null) : null, closed = !!result0.creditKept, organizerKey: string | null = result0.organizerKey ?? null;
  const co = company(env), fy = financialYear(new Date(now)), tax = splitGst(p.amount, p.currency, co.stateCode, meta.taxId || undefined);
  const seq = test
    ? -(((await db.prepare("SELECT COUNT(*) AS c FROM invoice WHERE brand=? AND fy=? AND seq<0").bind(brand.id, fy).first<{ c: number }>())?.c ?? 0) + 1)
    : ((await db.prepare("SELECT COALESCE(MAX(seq),0) AS m FROM invoice WHERE brand=? AND fy=? AND seq>0").bind(brand.id, fy).first<{ m: number }>())?.m ?? 0) + 1;
  const number = test ? `TEST-${fy}-${-seq}` : formatInvoiceNumber(brand, fy, seq);
  const pinfo: ReturnType<typeof paymentInfo> | undefined = meta.rzp;
  const cuses = published ? await creditUsesFor(db, published) : [];
  const creditTotal = Math.round(cuses.reduce((t, u) => t + u.amount, 0) * 100) / 100;
  const eidForInvoice = meta.eid ?? published ?? undefined;
  let gameName: string | undefined, gameStart: number | undefined;
  if (eidForInvoice) { try { const g = await db.prepare("SELECT config, start_round FROM engagement WHERE id=?").bind(eidForInvoice).first<{ config: string | null; start_round: number }>(); if (g) { try { const c = g.config ? JSON.parse(g.config) : {}; if (typeof c.name === "string" && c.name) gameName = c.name.slice(0, 120); } catch { /* the id is the name */ } gameStart = (1692803367 + (g.start_round - 1) * 3) * 1000; } } catch { /* optional */ } }
  const contact = await contactOf(db, eidForInvoice);
  const buyerMail = isPendingEmail(p.email) ? undefined : p.email;
  const organizer = { name: meta.paidBy && meta.paidBy !== "organizer" ? contact.name : meta.name || contact.name, org: meta.org || undefined, email: contact.email ?? buyerMail, phone: contact.phone ? String(contact.phone) : meta.phone };
  const cp = meta.priceAdjust && !closed && creditTotal === 0 ? meta.priceAdjust as { listMinor: number; adjustMinor: number; netMinor: number } : null; // the owner set a price for this game: the invoice shows ONE line with the amount actually charged (twin of fulfilInner)
  const cpnLines = cp && Math.round(p.amount * 100) === cp.netMinor ? [{ description: `${brand.name}: up to ${p.pack} participants (one game), ${PRICE_LINE}`, quantity: 1, amount: tax.taxable }] : null;
  const data: InvoiceData = { number, issuedAt: now, brand, company: co, draft: !!test || companyGaps(co).length > 0, buyer: { name: meta.org || meta.name || buyerMail || meta.phone || "Customer", gstin: meta.taxId || undefined, email: buyerMail, phone: meta.phone || undefined, country: meta.country }, currency: p.currency,
    lines: cpnLines ?? [{ description: closed ? `${brand.name}: payment received after the game closed (kept as credit)` : `${brand.name}: up to ${p.pack} participants (one game)${creditTotal > 0 ? (p.amount > 0 ? ", balance after credit" : ", paid from credit") : ""}`, quantity: 1, amount: tax.taxable }], tax, paymentRef: p.rzp_payment_id ?? undefined, orderRef: p.id, paidAtMs: pinfo?.createdAtMs ?? p.paid_ms ?? now, ...(eidForInvoice ? { game: { id: eidForInvoice, ...(gameName ? { name: gameName } : {}), ...(gameStart ? { startMs: gameStart } : {}) } } : {}), organizer, ...(pinfo ? { pay: pinfo } : {}),
    ...(creditTotal > 0 ? { note: `${cuses.map((u) => `Paid from credit of invoice ${u.invoice ?? u.credit_id}: ${rs(u.amount, p.currency)}`).join("; ")}.` } : {}) };
  const token = "inv_" + randHex(16);
  const ins = await db.prepare("INSERT OR IGNORE INTO invoice(token,payment_id,brand,fy,seq,number,issued_ms,data) VALUES(?,?,?,?,?,?,?,?)").bind(token, p.id, brand.id, fy, seq, number, now, JSON.stringify(data)).run();
  if ((ins.meta?.changes ?? 0) < 1) { const x = await db.prepare("SELECT token, number FROM invoice WHERE payment_id=?").bind(p.id).first<{ token: string; number: string }>(); return x ? done(x, false) : { error: "Your invoice is being finished. Please try again in a moment.", status: 409 }; } // another call issued it first
  const origin = env.PUBLIC_ORIGIN ?? meta.origin ?? "";
  const keptCredit = closed ? { expires_ms: Number(result0.creditExpiresMs) || 0 } : null;
  const lines = [
    closed ? `Thank you. Your payment was received after the game "${meta.eid}" had been cancelled or closed. It stays as credit${keptCredit && keptCredit.expires_ms ? ` until ${new Date(keptCredit.expires_ms - 1).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}` : ""}. ${HELD_CREDIT_LINE}` : `Thank you. Payment received for up to ${p.pack} participants.`,
    closed ? "The organizer has been told." : result0.converted ? `Your demo game is now a real game for up to ${p.pack} people. It carries on exactly as it is: the same link, the same people, the same numbers; more people can join, up to the number you chose. Your console: ${origin}/zc.html?e=${published}` : published ? `Your game is live. Share the link from your console: ${origin}/zc.html?e=${published}` : organizerKey ? `Your organizer key (keep it to yourself, it is shown only once): ${organizerKey}\nOpen ${origin}/zc.html and paste it to begin.` : `Use your existing organizer key at ${origin}/zc.html to create this game.`,
    `\nINVOICE\n${renderInvoiceText(data)}\nView or print it: ${origin}/api/invoice/${token}`,
  ];
  await sendMail(env, db, p.email, `${brand.name}: payment received, invoice ${number}`, lines.join("\n\n"), now);
  const orgMail = typeof organizer.email === "string" ? accountEmail(organizer.email) : "";
  const teamTo = await teamEmails(env, org, eidForInvoice || meta.eid || null).catch(() => null), invSeen = new Set<string>([accountEmail(p.email)]), invTo: string[] = [];
  for (const t0 of [orgMail, teamTo?.organizer ?? "", ...(teamTo?.hosts ?? [])]) { const t = accountEmail((t0 ?? "")); if (t && EMAIL.test(t) && !invSeen.has(t)) { invSeen.add(t); invTo.push(t); } }
  const ownerSet = new Set([orgMail, accountEmail((teamTo?.organizer ?? ""))]);
  for (const to of invTo) await sendMail(env, db, to, `${brand.name}: ${ownerSet.has(to) ? `invoice ${number} for your game` : `your game ${eidForInvoice ?? ""} is paid`}`, ownerSet.has(to)
    ? `An invoice for your game${eidForInvoice ? ` ${eidForInvoice}` : ""} was issued by ${brand.name}.

INVOICE
${renderInvoiceText(data)}

View or print it: ${origin}/api/invoice/${token}
Download the PDF: ${origin}/api/invoice/${token}.pdf`
    : `Good news: the game${eidForInvoice ? ` ${eidForInvoice}` : ""} you are a Host of is paid for and ready. The organizer has the invoice. Open your Host link to see the game.`, now);
  const result = { ...result0, invoicePending: false, invoiceUrl: `/api/invoice/${token}`, invoiceNumber: number };
  await db.prepare("UPDATE payment SET meta=?, result=? WHERE id=?").bind(JSON.stringify(meta), JSON.stringify(result), p.id).run();
  if (meta.eid) { try { await keepLegalParty(db, meta.eid, now); } catch { /* the deletion step copies it again */ } } // the invoice details are now part of the permanent record of who paid
  return { result, fresh: true };
}
/** Issues the invoice of every Razorpay-first payment whose payer closed the page: INVOICE_AFTER_MS after the capture, "as is" (billed to the Razorpay e-mail and mobile, no company, no GST number). Run by the scheduled tick, and by a read of the receipt. */
export async function issueDueInvoices(env: PayEnv, now: number): Promise<number> {
  let n = 0;
  try {
    const rows = ((await env.DB.prepare("SELECT id FROM payment WHERE status='paid' AND paid_ms IS NOT NULL AND paid_ms<=? AND result LIKE '%\"invoicePending\":true%' ORDER BY paid_ms LIMIT 20").bind(now - INVOICE_AFTER_MS).all()) as any).results ?? [];
    for (const r of rows as { id: string }[]) { try { const x: any = await issueInvoice(env, r.id, now); if (x.fresh) n++; } catch { /* the next tick tries again */ } }
  } catch { /* the next tick tries again */ }
  return n;
}

/** Which keys may pay a game of their account, and how the payment is shown. */
export const PAYER: Record<string, string> = { master: "organizer", host: "host", cohost: "co-host" };
/** 1.17.5 (owner rule, 5 Dec 2026: every game only through the console -> Moneypenny -> IT Services by Rajat Agarwal -> Razorpay): with PAY_VIA_CONSOLE=1 every
 *  route of this file that could open an order of this site's own (checkout, the labelled test payment, the public payment test, a pay link and its checkout)
 *  or confirm one (verify) answers 410 here, before any order, consent or payment row is made. The worker shuts the same routes earlier (console-adapter.ts
 *  payViaConsoleBlock); this second lock does not depend on the order of the worker's checks. Razorpay's webhook and the read-only status stay open. */
export const OWN_ORDER_ROUTE = /^\/api\/(checkout|payments\/test)$/;
/** 1.17.6 (audit H175-L1): the same fail-closed rule as placeOrder. Any written PAY_VIA_CONSOLE value other than "0" (a typo such as "true" too) means payments are in the console. Unset = the old own checkout (rollback, by design). */
import { payViaConsoleOn } from "./pay-flag";
import { startFitsSize } from "./modes";
export { payViaConsoleOn };
export function ownOrderRefusal(env: { PAY_VIA_CONSOLE?: string; CONSOLE_ORIGIN?: string }, method: string, path: string): Response | null {
  if (!payViaConsoleOn(env) || method === "OPTIONS" || !OWN_ORDER_ROUTE.test(path)) return null;
  return json({ error: "Payments for this game are made in your console.", console: (env.CONSOLE_ORIGIN || "https://console.corporatetambola.com").replace(/\/$/, "") }, 410);
}
/** Returns a Response for payment routes, or null when the path is not one of ours. */
export async function payRoute(req: Request, env: PayEnv, now: number, spend: (n: number) => Promise<boolean>): Promise<Response | null> {
  const url = new URL(req.url); const p = url.pathname; const db = env.DB;
  const rzp = rzpOf(env); const mode = payMode(env); // rzp: only to check and read what the gateway reports about orders opened earlier
  const busy = () => json({ error: "It is very busy right now. Please try again in a few minutes." }, 503);
  { const own = ownOrderRefusal(env as PayEnv & { CONSOLE_ORIGIN?: string }, req.method, p); if (own) return own; } // PAY_VIA_CONSOLE=1: no order of this site's own, on any path

  if (req.method === "GET" && p === "/api/payments/status") { const co = company(env); return json({ mode: (await getMode(env)) === "TEST" ? "test" : mode, siteMode: await getMode(env), freeLaunch: freeLaunch(env), freeCap: FREE_CAP, brand: brand.name, legalEntity: co.legalName, missingCompanyDetails: companyGaps(co), international: env.RAZORPAY_INTERNATIONAL === "1", viaConsole: payViaConsoleOn(env), paymentsOff: "PAY_VIA_CONSOLE" in env && !payViaConsoleOn(env), consoleOrigin: ((env as { CONSOLE_ORIGIN?: string }).CONSOLE_ORIGIN || "https://console.corporatetambola.com").replace(/\/$/, "") }); }

  if (req.method === "POST" && (p === "/api/checkout" || p === "/api/payments/test")) {
    // WO-24: this site opens no payment order of its own. These two routes only record a labelled TEST payment (nothing is charged), in TEST mode or with env TEST_MODE="1".
    const siteTest = (await testFlag(env)) === 1;
    if (p === "/api/payments/test" && !siteTest) return json({ error: "Test payments are only available while the service is in test mode." }, 403);
    if (!siteTest && env.TEST_MODE !== "1") return json({ error: "Payments for this game are made in your console.", console: ((env as { CONSOLE_ORIGIN?: string }).CONSOLE_ORIGIN || "https://console.corporatetambola.com").replace(/\/$/, "") }, 410);
    const b = await body(req);
    // a signed-in organizer paying to publish their own draft: the pack is the smallest one that fits the draft, and the payment is bound to them and to it
    let boundOrg: string | null = null, boundEid: string | null = null, boundPack: number | null = null, paidBy: string | null = null, convert = false;
    const presented = (req.headers.get("x-organizer") ?? "").trim();
    if (presented && typeof b?.eid === "string") {
      const k = await db.prepare("SELECT org, kind, eid, label FROM organizer_key WHERE hash=? AND revoked=0 AND scope_eid IS NULL AND (expires_ms IS NULL OR expires_ms>?)").bind(await sha("key|" + presented), now).first<{ org: string; kind: string; eid: string | null; label: string | null }>();
      if (!k || !(k.kind in PAYER)) return json({ error: "Please sign in again." }, 403); // the Organizer, a Host or a Co-host of this account may pay; one payment is enough for the game
      paidBy = PAYER[k.kind]!;
      const eg = await db.prepare("SELECT org, cap, pack, cancelled_ms, unplayed_ms, config FROM engagement WHERE id=?").bind(b.eid).first<{ org: string | null; cap: number; pack: number | null; cancelled_ms: number | null; unplayed_ms: number | null; config: string | null }>();
      if (!eg || eg.org !== k.org) return json({ error: "No such game." }, 404);
      if (k.kind === "cohost" && k.eid && k.eid !== b.eid) return json({ error: "Your Co-host link is for a different game." }, 403); // a Co-host belongs to one game
      if (k.label === "console" && k.eid && k.eid !== b.eid) return json({ error: "This sign-in is for one game only. Open the console to pay for your other games." }, 403); // a key made by the master console and tied to one game
      if (eg.cancelled_ms) return json({ error: "This game was cancelled by the organizer. It cannot be paid for." }, 409);
      if (eg.unplayed_ms) return json({ error: "This game did not start and is closed. It cannot be paid for.", code: "did-not-start" }, 409);
      const demo = isDemoCfg(eg.config); // "Make this a real game": a DEMO GAME (free, up to 10 people) is paid for with a pack the payer CHOOSES; the payment clears the demo mark and raises the size (fulfil, meta.convert)
      if (eg.pack !== 0 && !demo) return json({ error: "This game is already published." }, 409);
      if (await db.prepare("SELECT 1 AS x FROM payment WHERE eid=? AND status<>'paid' AND confirming_ms IS NOT NULL AND confirming_ms>?").bind(b.eid, now - 30 * 60_000).first()) return json({ error: "A payment for this game is being confirmed. Please wait a few minutes.", code: "confirming" }, 409); // a second order while one is being confirmed could charge twice (the pay link and the credit path refuse the same way)
      if (await db.prepare("SELECT 1 AS x FROM kv WHERE k=?").bind(`startpending/${b.eid}`).first()) return json({ error: "Pick the date and time of this game first.", code: "start-pending" }, 400);
      boundPack = demo ? (PACKS.find((x) => x[0] === Number(b.pack) && x[0] >= eg.cap)?.[0] ?? null) : (PACKS.find((x) => x[0] >= eg.cap)?.[0] ?? null);
      if (!boundPack) return demo ? json({ error: "Choose a pack." }, 400) : json({ error: "That many participants needs a custom arrangement. Please write to the team." }, 400);
      boundOrg = k.org; boundEid = b.eid; convert = demo;
    }
    const pack = boundPack ?? Number(b?.pack); const cur = orderCurrency(b); const first = isPayFirst(b); // Razorpay-first (payfirst.ts): the country chosen on the page is the currency; no name, e-mail or company is asked before the payment
    if (!b || !PACKS.some((x) => x[0] === pack)) return json({ error: "Choose a pack." }, 400);
    { const cm = consentMissing(b, "K3"); if (cm) return cm; } // K3: "I agree to the Terms and the Refund Policy. I understand there is no refund except as the Terms say; my payment stays as credit": checked here on the server, for the payment page and the pay link alike
    if (!first && (typeof b.email !== "string" || !strictAccountEmail(b.email))) return json({ error: "Enter a valid e-mail address." }, 400);
    // minimum to pay: a name and an e-mail. Organisation, mobile, country and GSTIN are optional (an older caller that sends only `org` still works: it is used as the name).
    const payerName = (typeof b.name === "string" && b.name.trim() ? b.name : typeof b.org === "string" ? b.org : "").trim();
    if (!first && payerName.length < 2) return json({ error: "Enter your name." }, 400);
    const orgName = typeof b.org === "string" ? b.org.trim() : "";
    const dial = typeof b.phoneCode === "string" && /^\d{1,4}$/.test(b.phoneCode) ? b.phoneCode : "91", phoneDigits = typeof b.phone === "string" ? b.phone.replace(/\D/g, "").replace(/^0+/, "") : "";
    const contact = phoneDigits.length >= 6 && phoneDigits.length <= 14 ? `+${dial}${phoneDigits}` : "";
    if ((typeof b.country !== "string" || b.country.slice(0, 2) === "IN") && typeof b.taxId === "string" && b.taxId.trim() && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(b.taxId.trim().toUpperCase())) return json({ error: "That GSTIN does not look right. It has 15 characters, like 27ABCDE1234F1Z5." }, 400);
    if (!(await spend(2))) return busy();
    const list = price(pack, cur);
    const cpn = await adjustFor(db, boundEid, pack, cur); // the owner's price for THIS game id (never for a bare pack, never once paid); the list price itself is untouched
    const full = cpn ? { total: cpn.netMinor / 100, base: cpn.netMinor / 100, tax: 0 } : list;
    // credit already applied to THIS game (by the Organizer, a Host or a Co-host, before this checkout) reduces what is charged; nothing else about credit is ever shown or used here
    const credited = boundEid ? Math.round((await creditAppliedFor(db, boundEid)) * 100) / 100 : 0;
    const cash = Math.round((full.total - credited) * 100) / 100;
    if (boundEid && credited > 0 && cash < 1) return json({ error: `Credit already covers this game. ${HELD_CREDIT_LINE}`, code: "use-credit" }, 409);
    const pr = credited > 0 ? { total: cash, base: cur === "INR" ? Math.round((cash / 1.18) * 100) / 100 : cash, tax: cur === "INR" ? Math.round((cash - cash / 1.18) * 100) / 100 : 0 } : full;
    const id = "pay_" + randHex(8), payEmail = first ? pendingEmail(id) : strictAccountEmail(b.email).toLowerCase();
    await recordConsent(db, { subject: boundOrg ?? id, kind: "K3", ref: id, now });
    const meta = { org: orgName.slice(0, 120), name: payerName.slice(0, 120), ...(first ? { deferInvoice: true } : {}), ...(contact ? { phone: contact } : {}), country: chosenCountry(b) ?? "IN", taxId: typeof b.taxId === "string" ? b.taxId.trim().slice(0, 20) : "", origin: env.PUBLIC_ORIGIN ?? url.origin, ...(boundOrg ? { orgId: boundOrg, eid: boundEid, gameId: boundEid, paidBy, ...(credited > 0 ? { creditInr: credited } : {}), ...(convert ? { convert: true } : {}) } : {}), ...adjustMeta(cpn) };
    const ref = (await helperRefFor(db, boundEid)) ?? refCode(b.ref); // a game a Help Desk helper prepared always pays its helper (helpdesk.ts); otherwise from the buyer's own browser (valid for 30 days after the link was opened); checked against real partners when the payment is fulfilled
    const bph = partnerCode(b.phone); // optional, only used to spot a partner buying through their own link
    const lf = ledgerFields(siteOf(meta.origin), "game_pack", `pack_${pack}`, boundOrg ?? null);
    const vals: any[] = [id, null, payEmail, pack, cur, pr.total, pr.tax, null, "created", now, JSON.stringify(meta), ref, bph ? await phoneHashFor(env, bph) : null, siteTest ? 1 : 0, boundEid, lf.site, lf.product, lf.productType, lf.productRef, lf.payerUser, txnIdOf(id)];
    await db.prepare("INSERT INTO payment(id,org,email,pack,currency,amount,tax,rzp_order_id,status,created_ms,meta,ref,buyer_phone_hash,is_test,eid,site,product,product_type,product_ref,payer_user,txn_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(...vals).run();
    const f = await fulfil(env, id, now, spend);
    return "result" in f ? json({ mode: "test", paymentId: id, result: f.result, ...(siteTest ? { testPayment: true, label: "TEST payment: nothing was charged." } : {}) }) : json({ error: f.error }, f.status);
  }

  if (req.method === "POST" && p === "/api/payments/webhook") {
    const raw = await req.text();
    const eventId = req.headers.get("x-razorpay-event-id");
    const hook = async (res: Response, outcome: string, f: Partial<HookRecord> = {}) => { await logWebhook(db, { now, eventId, signatureOk: true, outcome, status: res.status, ...f }); return res; }; // every webhook call leaves a row in webhook_log
    if (!rzp?.webhookSecret) return json({ error: "Webhook secret is not set." }, 503);
    if (raw.length > 100_000 || !verifyWebhookSignature(rzp.webhookSecret, raw, req.headers.get("x-razorpay-signature") ?? "")) return hook(json({ error: "Bad signature." }, 400), "bad signature", { signatureOk: false });
    let ev: any; try { ev = JSON.parse(raw); } catch { return hook(json({ error: "Bad body." }, 400), "bad body"); }
    const ent = ev?.payload?.payment?.entity, ord = ev?.payload?.order?.entity;
    const orderId = ent?.order_id ?? ord?.id;
    const seen: Partial<HookRecord> = { event: typeof ev?.event === "string" ? ev.event.slice(0, 60) : null, orderId: orderId ?? null, rzpPaymentId: ent?.id ?? null, amountMinor: Number.isFinite(Number(ent?.amount)) ? Number(ent.amount) : null };
    const dedupe = eventId ?? derivedEventKey(ev); // the central service passes the message on without Razorpay's event-id header, so a key made from the message itself stands in for it
    if (dedupe && (await eventSeen(db, dedupe))) return hook(json({ ok: true, duplicate: dedupe }), "duplicate event ignored", seen); // ledger C: Razorpay's event id is processed once
    const evMs = Number(ev?.created_at) > 0 ? Number(ev.created_at) * 1000 : now; // the gateway's own time of the event (capture time is not on the payment itself)
    const answer = async (): Promise<Response> => {
      const rf = ev?.payload?.refund?.entity;
      if (typeof ev?.event === "string" && ev.event.startsWith("refund.") && rf) { // ledger C: a refund is one row of payment_refund, however many times it is reported
        try { await recordRefund(db, ev.event, rf, now); } catch { /* retried by Razorpay's next delivery */ }
        return hook(json({ ok: true, refund: rf.id ?? null }), `refund recorded: ${ev.event}`, seen);
      }
      const attemptStatus = typeof ev?.event === "string" ? attemptStatusOf(ev.event) : null;
      let prow: { id: string } | null = null;
      if (attemptStatus && ent?.id && orderId) { // ledger C: every attempt (authorized, captured, failed) of a payment this website opened is kept, with Razorpay's reason when it failed
        prow = await db.prepare("SELECT id FROM payment WHERE rzp_order_id=?").bind(orderId).first<{ id: string }>();
        if (prow) { try { await recordAttempt(db, ent, attemptStatus, evMs, now, prow.id); } catch { /* the payment itself is handled below */ } }
      }
      if (ev.event === "payment.authorized" && orderId) { // the gateway has the money but has not captured it yet: the buyer sees "Confirming your payment..." and nothing is marked Paid
        await db.prepare("UPDATE payment SET confirming_ms=? WHERE rzp_order_id=? AND status<>'paid'").bind(now, orderId).run();
        const pr = await db.prepare("SELECT id FROM payment WHERE rzp_order_id=?").bind(orderId).first<{ id: string }>();
        /* Nothing here captures it. Say so in the log, so that a person can capture or refund it in Razorpay. */
        if (pr) console.warn(`payment authorized, not captured: ${pr.id} (${ent?.id ?? "no gateway id"}). Check it in Razorpay.`);
        return hook(json({ ok: true, confirming: true }), pr ? "confirming: authorized, not captured; check in Razorpay" : "confirming", { ...seen, paymentId: pr?.id });
      }
      if (ev.event === "payment.failed" && prow) return hook(json({ ok: true, attempt: "failed" }), "attempt recorded: failed (the payment stays unpaid)", { ...seen, paymentId: prow.id }); // a failed try never marks the payment paid; a later paying try still can
      if (!["payment.captured", "order.paid"].includes(ev.event) || !orderId) return hook(json({ ok: true, ignored: ev.event }), "ignored: not a payment event", seen);
      const row = await db.prepare("SELECT * FROM payment WHERE rzp_order_id=?").bind(orderId).first<any>();
      if (!row) return hook(json({ ok: true, ignored: "unknown order" }), "ignored: unknown order", seen);
      if (Number(ent?.amount ?? toMinor(row.amount)) !== toMinor(row.amount)) return hook(json({ ok: true, ignored: "amount mismatch" }), "ignored: amount mismatch", { ...seen, paymentId: row.id }); // never fulfil an order that was paid a different amount
      if (ent?.id) await db.prepare("UPDATE payment SET rzp_payment_id=COALESCE(rzp_payment_id,?) WHERE id=?").bind(ent.id, row.id).run();
      const wasPaid = row.status === "paid";
      const f = await fulfil(env, row.id, now, spend);
      if ("result" in f && ent?.id && (!row.rzp_payment_id || row.rzp_payment_id === ent.id)) await storePaymentDetails(db, row.id, ent, null); // ledger C: fee, tax, method, bank reference and txn_id on the payment
      return "result" in f ? hook(json({ ok: true, fulfilled: row.id }), wasPaid ? "already paid (no change)" : "marked paid by webhook", { ...seen, paymentId: row.id }) : hook(json({ error: f.error }, f.status), `failed: ${f.error}`, { ...seen, paymentId: row.id });
    };
    const res = await answer();
    if (dedupe && res.status < 300) await markEventSeen(db, dedupe, seen.event ?? null, now);
    return res;
  }

  const cm = p.match(/^\/api\/credit-note\/(cn_[0-9a-f]{32})$/); // the GST credit note issued with a refund
  if (req.method === "GET" && cm) {
    const r = await db.prepare("SELECT data FROM credit_note WHERE token=?").bind(cm[1]).first<{ data: string }>();
    return r ? new Response(renderInvoiceHtml(JSON.parse(r.data)), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } }) : json({ error: "Not found" }, 404);
  }
  // The invoice shown on the payment-done screen: the invoice markup alone (drawn inside a shadow root by the page), a real PDF to download, and "e-mail it to me".
  const ix = p.match(/^\/api\/invoice\/(inv_[0-9a-f]{32})(\.fragment|\.pdf|\/email)$/);
  if (ix) {
    const r = await db.prepare("SELECT data, number FROM invoice WHERE token=?").bind(ix[1]).first<{ data: string; number: string }>();
    if (!r) return json({ error: "Not found" }, 404);
    const data: InvoiceData = JSON.parse(r.data);
    const origin = env.PUBLIC_ORIGIN ?? url.origin;
    if (req.method === "GET" && ix[2] === ".fragment") {
      const full = renderInvoiceHtml(data), style = full.match(/<style>[\s\S]*?<\/style>/)?.[0] ?? "";
      const body = full.replace(/^[\s\S]*?<\/head>\s*(<body[^>]*>)?/i, "").replace(/<div class="mark139[^"]*"[^>]*><span>[^<]*<\/span><\/div>/, "").replace(/<\/body>\s*<\/html>\s*$/i, "");
      return new Response(style + body, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
    }
    if (req.method === "GET" && ix[2] === ".pdf") {
      const pdf = new PdfDoc(); pdf.footer = `${data.brand.name} · ${r.number}`;
      pdf.logo(BADGE_PX, pdf.W - pdf.M - 52, pdf.H - 30, 52, 52); /* the Corporate Housie (Tambola) badge, top right */ pdf.para(data.brand.name, { font: "F2", size: 18, color: NAVY }); pdf.gap(8);
      for (const line of renderInvoiceText(data).split("\n").slice(1)) { if (line.trim()) pdf.para(line, { size: 10 }); else pdf.gap(7); }
      return new Response(pdf.build() as unknown as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="invoice-${r.number.replace(/[^A-Za-z0-9._-]/g, "_")}.pdf"`, "cache-control": "no-store", "x-robots-tag": "noindex" } });
    }
    if (req.method === "POST" && ix[2] === "/email") {
      const b = await body(req); const to = b && typeof b.to === "string" ? strictAccountEmail(b.to).toLowerCase() : "";
      if (!to) return json({ error: "Enter a valid e-mail address." }, 400);
      const k = `invmail/${ix[1]}`, used = Number((await db.prepare("SELECT v FROM kv WHERE k=?").bind(k).first<{ v: string }>())?.v ?? 0);
      if (used >= 5) return json({ error: "This invoice has already been e-mailed 5 times." }, 429);
      if (!(await spend(1))) return busy();
      await db.prepare("INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)").bind(k, String(used + 1)).run();
      await sendMail(env, db, to, `${data.brand.name}: invoice ${r.number}`, `Your invoice.\n\nINVOICE\n${renderInvoiceText(data)}\n\nView or print it: ${origin}/api/invoice/${ix[1]}\nDownload the PDF: ${origin}/api/invoice/${ix[1]}.pdf`, now);
      return json({ ok: true });
    }
  }
  const im = p.match(/^\/api\/invoice\/(inv_[0-9a-f]{32})$/);
  if (req.method === "GET" && im) {
    const r = await db.prepare("SELECT data FROM invoice WHERE token=?").bind(im[1]).first<{ data: string }>();
    return r ? new Response(renderInvoiceHtml(JSON.parse(r.data)), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } }) : json({ error: "Not found" }, 404);
  }
  return null;
}
