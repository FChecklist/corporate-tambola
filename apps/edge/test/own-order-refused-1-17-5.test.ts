// 1.17.5 (owner rule, 5 Dec 2026: "any website / any product goes only through console and that goes through moneypenny and that goes through
// it services by rajat agarwal and that goes through razorpay"; games never take money themselves).
// With PAY_VIA_CONSOLE=1 the payment routes of pay.ts refuse by themselves (410, the console address, gentle words), before any order, consent or
// payment row is made and without any call to Razorpay or the central order service; this lock does not depend on the worker's own earlier check.
// The direct Razorpay fallback in placeOrder also fails closed: any written PAY_VIA_CONSOLE value other than "0" opens nothing.
// Each flag-on test failed on f90f104 (payRoute answered 502 "The payment service said: payments go through the console" after writing a consent row,
// and a mistyped switch value opened an order straight with Razorpay) and passes after. The flag-0 test pins the old path.
// FALSIFIED BY: removing the ownOrderRefusal call at the top of payRoute, or restoring `=== "1"` in placeOrder.
import { afterEach, describe, expect, test } from "bun:test";
import { OWN_ORDER_ROUTE, ownOrderRefusal, payRoute, type PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";
import { consentFor } from "./with-terms";

const T = Date.UTC(2026, 11, 5, 10, 0, 0);
const realFetch = globalThis.fetch;
let outbound: string[] = [];
afterEach(() => { globalThis.fetch = realFetch; });

function boot(flag: string | undefined) {
  const d = makeD1();
  const env = { DB: d.db, ORGANIZER_SECRET: "plat", DAILY_WRITE_BUDGET: "10000000", PHONE_SALT: "salt", DATA_KEY: "k", PUBLIC_ORIGIN: "https://housie.test", CONSOLE_ORIGIN: "https://console.test/",
    RAZORPAY_KEY_ID: "rzp_test_dummy", RAZORPAY_KEY_SECRET: "dummy-secret", PAY_SERVICE_KEY: "site-key", PAY_SERVICE_URL: "https://central.test", ...(flag === undefined ? {} : { PAY_VIA_CONSOLE: flag }) } as unknown as PayEnv;
  outbound = [];
  globalThis.fetch = (async (u: any) => { outbound.push(String(u instanceof Request ? u.url : u)); return new Response(JSON.stringify({ error: { description: "no network in this test" } }), { status: 500, headers: { "content-type": "application/json" } }); }) as any;
  return { env, raw: d.raw };
}
const call = (env: PayEnv, method: string, path: string, body?: unknown) =>
  payRoute(new Request("https://housie.test" + path, { method, headers: { "content-type": "application/json", "cf-connecting-ip": "10.9.9.9" }, body: body === undefined ? undefined : JSON.stringify(body) }), env, T, async () => true);
const order = { pack: 100, email: "boss@acme.com", name: "Boss", country: "IN", consent: consentFor("K3") };
const TOKEN = "ab".repeat(24);

describe("PAY_VIA_CONSOLE=1: no order of the site's own, on any pay.ts route", () => {
  const routes: [string, string, unknown][] = [
    ["POST", "/api/checkout", order],
    ["POST", "/api/payments/test", order],
    ["POST", "/api/payments/paytest", order],
    ["POST", `/api/paylink/${TOKEN}/checkout`, order],
    ["GET", `/api/paylink/${TOKEN}`, undefined],
    ["POST", "/api/payments/verify", { paymentId: "pay_0123456789abcdef", razorpay_order_id: "order_x", razorpay_payment_id: "pay_x", razorpay_signature: "x" }],
  ];
  for (const [m, p, b] of routes) test(`${m} ${p.replace(TOKEN, "<token>")} answers 410 with the console address; nothing is written and nothing is called`, async () => {
    const { env, raw } = boot("1");
    const r = await call(env, m, p, b);
    expect(r).not.toBeNull();
    expect(r!.status).toBe(410);
    const j: any = await r!.json();
    expect(j).toEqual({ error: "Payments for this game are made in your console.", console: "https://console.test" });
    expect(j.error).not.toMatch(/\b(we|our|us)\b|Rs\b/i);
    expect(outbound).toEqual([]);
    expect(raw.query("SELECT COUNT(*) AS n FROM payment").get()).toEqual({ n: 0 });
    expect(raw.query("SELECT COUNT(*) AS n FROM consent_log").get()).toEqual({ n: 0 });
  });
  test("read-only status and Razorpay's own notice stay open (status still says viaConsole: true)", async () => {
    const { env } = boot("1");
    const s = await call(env, "GET", "/api/payments/status");
    expect(s!.status).toBe(200); expect(((await s!.json()) as any).viaConsole).toBe(true);
    expect(OWN_ORDER_ROUTE.test("/api/payments/webhook")).toBe(false);
    expect(ownOrderRefusal(env, "POST", "/api/payments/webhook")).toBeNull();
    expect(ownOrderRefusal({ PAY_VIA_CONSOLE: "0" }, "POST", "/api/checkout")).toBeNull();
  });
});

describe("the direct Razorpay fallback fails closed", () => {
  test("a mistyped switch value (not \"0\") opens no order, neither centrally nor straight with Razorpay", async () => {
    const { env, raw } = boot("yes");
    const r = await call(env, "POST", "/api/payments/paytest", order);
    expect(r!.status).toBe(410); // 1.17.6 (H175 A-L1): a mistyped value is now refused by ownOrderRefusal itself, before placeOrder
    expect(outbound).toEqual([]);
    expect(raw.query("SELECT COUNT(*) AS n FROM payment").get()).toEqual({ n: 0 });
  });
  test("PAY_VIA_CONSOLE=0 (the switched-off path) still asks the central service first, then Razorpay, as before", async () => {
    const { env } = boot("0");
    const r = await call(env, "POST", "/api/payments/paytest", order);
    expect(r!.status).toBe(502); // both refused in this test (no network)
    expect(outbound.some((u) => u.startsWith("https://central.test/api/pay/order"))).toBe(true);
    expect(outbound.some((u) => u.includes("razorpay.com"))).toBe(true);
  });
});
