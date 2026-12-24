// TEST FIXTURE (WO-24). The site opens no payment order any more, but the games, invoices, credit and commission of orders opened BEFORE WO-24 must keep working.
// This stands in for the removed POST /api/checkout (it writes the payment row such an order left behind) and, in place of the removed POST /api/payments/verify,
// delivers the gateway's signed "payment.captured" notice to the REAL webhook, which is what still records money for an old order.
// Every other request goes to the real worker unchanged. It checks nothing: tests of the removed checkout's own rules were deleted with it.
import { createHash, createHmac, randomBytes } from "node:crypto";
import * as worker from "../src/worker";
import { PACKS, price } from "../../../packages/shared/src/pricing";
import { ledgerFields, siteOf } from "../src/ledger";
import { txnIdOf } from "../src/ledgerc";

const hex = (s: string) => createHash("sha256").update(s).digest("hex");
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const WHO: Record<string, string> = { master: "organizer", host: "host", cohost: "co-host" };

async function oldOrder(req: Request, env: any, now: number): Promise<Response> {
  const b: any = await req.clone().json(), db = env.DB;
  const key = req.headers.get("x-organizer") ?? "";
  const k = key && b.eid ? await db.prepare("SELECT org, kind FROM organizer_key WHERE hash=?").bind(hex("key|" + key)).first() : null;
  const g = k ? await db.prepare("SELECT cap FROM engagement WHERE id=?").bind(b.eid).first() : null;
  const pack = g ? PACKS.find((x) => x[0] >= (g as any).cap)![0] : Number(b.pack);
  const cur = b.currency === "USD" ? "USD" : "INR", pr = price(pack, cur);
  const id = "pay_" + randomBytes(8).toString("hex"), orderId = "order_old_" + randomBytes(6).toString("hex");
  const meta = { org: b.org ?? "", name: b.name ?? b.org ?? "", country: b.country || "IN", taxId: b.taxId ?? "", origin: env.PUBLIC_ORIGIN ?? new URL(req.url).origin, ...(k ? { orgId: (k as any).org, eid: b.eid, gameId: b.eid, paidBy: WHO[(k as any).kind] } : {}) };
  const lf = ledgerFields(siteOf(meta.origin), "game_pack", `pack_${pack}`, (k as any)?.org ?? null);
  await db.prepare("INSERT INTO payment(id,org,email,pack,currency,amount,tax,rzp_order_id,status,created_ms,meta,is_test,eid,site,product,product_type,product_ref,payer_user,txn_id) VALUES(?,?,?,?,?,?,?,?,'created',?,?,0,?,?,?,?,?,?,?)")
    .bind(id, null, String(b.email ?? "").toLowerCase(), pack, cur, pr.total, pr.tax, orderId, now, JSON.stringify(meta), k ? b.eid : null, lf.site, lf.product, lf.productType, lf.productRef, lf.payerUser, txnIdOf(id)).run();
  return json({ mode: "razorpay", paymentId: id, razorpay: { orderId, amount: Math.round(pr.total * 100), currency: cur } });
}

export const handle: typeof worker.handle = async (req, env, now, waitUntil) => {
  const path = new URL(req.url).pathname;
  if (req.method === "POST" && path === "/api/checkout" && (env as any).RAZORPAY_KEY_ID && (env as any).TEST_MODE !== "1" && (env as any).PAY_VIA_CONSOLE === undefined) return oldOrder(req, env, now as number);
  if (req.method === "POST" && path === "/api/payments/verify" && (env as any).PAY_VIA_CONSOLE === undefined) {
    const b: any = await req.clone().json();
    const row: any = await (env as any).DB.prepare("SELECT amount, currency, rzp_order_id FROM payment WHERE id=?").bind(b.paymentId).first();
    const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: b.razorpay_payment_id, order_id: row?.rzp_order_id, amount: Math.round((row?.amount ?? 0) * 100), currency: row?.currency } } } });
    const res = await worker.handle(new Request("http://x/api/payments/webhook", { method: "POST", headers: { "x-razorpay-signature": createHmac("sha256", (env as any).RAZORPAY_WEBHOOK_SECRET).update(raw).digest("hex") }, body: raw }), env, now);
    if (res.status !== 200) return res;
    const done: any = await (env as any).DB.prepare("SELECT result FROM payment WHERE id=?").bind(b.paymentId).first();
    return json(JSON.parse(done?.result ?? "{}"));
  }
  return worker.handle(req, env, now, waitUntil);
};
