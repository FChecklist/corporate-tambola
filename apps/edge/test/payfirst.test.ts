// Boss order 2 Nov 2026, "Razorpay first": the payer chooses ONLY the country before paying; Razorpay asks for (and checks) the mobile and the e-mail; the page may add a name, a company and a
// GST / Tax ID to the invoice AFTER paying, or skip; the game is paid at the capture and the tax invoice follows (when the payer sends or skips, or by itself 15 minutes after the capture).
// The public Rs 1 / US$ 1 test needs no key any more and is limited per visitor. Everything runs through the real Worker with a real SQLite D1; the gateway is a small stand-in (param-harness).
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { HOUR, MIN, T, W, call, capture, create, hmac, j, mails, one, organizer, q, reset, restore, uid, verify, checkout } from "./param-harness";
import { COMPANY_MSG, GSTIN_MSG, INVOICE_AFTER_MS, PAYTEST_PER_DAY, PAYTEST_PER_HOUR, PAY_RULES, isPendingEmail } from "../src/payfirst";
import { issueDueInvoices } from "../src/payments";
import { runTick, type Env } from "../src/worker";

beforeEach(() => reset({ RAZORPAY_INTERNATIONAL: "1" })); afterEach(restore);

/** what Razorpay itself knows about the payer once the payment is captured */
const RZ = { email: "payer.real@razorpay-given.in", contact: "+919876543210", method: "upi", vpa: "ab@okhdfc" };
const GST = "27ABCDE1234F1Z5";

/** a signed-in organizer with an unpaid game */
async function draft() { const o = await organizer(); const id = uid("PF"); expect((await create(o.key, id, { cap: 100 })).status).toBe(200); return { o, id }; }
/** the payer's first step: the game and the country, nothing else (no e-mail, no name, no company, no GST number) */
async function order(g: { o: { h: Record<string, string> }; id: string }, country: string | undefined, headers: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
  const r = await call("POST", "/api/checkout", { eid: g.id, ...(country ? { country } : {}), ...extra }, { ...g.o.h, ...headers });
  return { status: r.status, body: await j(r) };
}
/** Razorpay reports the payment as captured, with what the payer gave it */
const pay = async (c: any, id = "pay_rz1", over: Record<string, unknown> = {}, now = T) => { capture(c, id, { currency: c.razorpay.currency, ...RZ, ...over }); const r = await verify(c, id, {}, now); return { status: r.status, body: await j(r) }; };
const receipt = async (id: string, now = T) => { const r = await call("GET", `/api/payments/${id}/receipt`, undefined, {}, now); return { status: r.status, body: await j(r) }; };
const invoiceCall = async (id: string, body: unknown, now = T) => { const r = await call("POST", `/api/payments/${id}/invoice`, body, {}, now); return { status: r.status, body: await j(r) }; };
const count = (sql: string, ...a: any[]) => one(sql, ...a).c as number;
const invoiceData = (paymentId: string) => JSON.parse(one("SELECT data FROM invoice WHERE payment_id=?", paymentId).data);
const mailTo = (to: string) => mails(to).filter((m) => /invoice|payment received/i.test(m.subject));

describe("where is the payer: only the starting point", () => {
  const where = async (cc?: string) => { const r = await call("GET", "/api/payments/where", undefined, cc === undefined ? {} : { "cf-ipcountry": cc }); expect(r.status).toBe(200); return j(r); };
});

describe("the order asks for the country and nothing else", () => {
  test("an older caller that still sends its name and e-mail is served exactly as before: the invoice comes with the payment", async () => {
    const g = await draft();
    const c = await checkout(g.o.key, { eid: g.id, email: "old@acme.com", name: "Old Caller" });
    expect(c.status).toBe(200); capture(c.body, "pay_old"); const v = await j(await verify(c.body, "pay_old"));
    expect(v.invoiceUrl).toMatch(/^\/api\/invoice\//); expect(v.invoicePending).toBeUndefined();
    expect(count("SELECT COUNT(*) c FROM invoice")).toBe(1);
  });
});

describe("paid first, the invoice after", () => {
});

describe("the public Rs 1 / US$ 1 test", () => {
  const start = (ip = "7.7.7.7", now = T, extra: Record<string, unknown> = {}) => call("POST", "/api/payments/paytest", { country: "IN", ...extra }, { "cf-connecting-ip": ip }, now);
  test("the old owner-key addresses are gone: they are plain 404s for everybody", async () => {
    for (const [m, p] of [["GET", "/api/payments/paytest/key"], ["GET", "/api/payments/paytest/game/GAME-ONE"]] as const) expect([p, (await call(m, p, undefined, { "x-organizer": "plat" })).status]).toEqual([p, 404]);
  });
});

describe("the rules live in one place", () => {
});
