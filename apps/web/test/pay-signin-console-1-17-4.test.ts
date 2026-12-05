// 1.17.4 round 4, audit D5: the pay page's "Please sign in first" card used to tell a finance person to "Ask the organizer for the payment link" even with
// payments through the console (PAY_VIA_CONSOLE=1), where that link answers 410. With the flag on it now says the Organizer pays in the console; with the flag off
// it keeps the old payment-link line. Until the server has answered, neither line is shown.
// FALSIFIED BY: the payment-link line with the flag on; the console line with the flag off.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";

setDefaultTimeout(60_000);
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function signedOut(flag: string) {
  const w = newWorld({ PAY_VIA_CONSOLE: flag });
  const p = await openPage(w.world, { url: "http://localhost/pay?e=SIGN-1", html: "pay.html", scripts: ["common.js", "payfields.js", "paykit.js", "pay.js"], session: {} });
  open.push(p);
  await p.waitFor((x) => /Please sign in first/.test(x) && /finance team/.test(x));
  return p;
}
const has = (p: Page, sel: string) => !!p.$(sel);

describe("D5: the sign-in card on the pay page", () => {
  test("flag on: the Organizer pays in the console; no payment-link line", async () => {
    const p = await signedOut("1");
    const t = p.text().replace(/\s+/g, " ");
    expect(t.includes("The Organizer pays for this game in the console, so there is no payment link to pass on.")).toBe(true);
    expect(t.includes("Ask the organizer for the payment link")).toBe(false);
    expect(has(p, "#signconsole")).toBe(true); expect(has(p, "#signlink")).toBe(false);
  });
  test("flag off: the old line, ask the organizer for the payment link (no sign-in)", async () => {
    const p = await signedOut("0");
    const t = p.text().replace(/\s+/g, " ");
    expect(t.includes("Ask the organizer for the payment link. It needs no sign-in.")).toBe(true);
    expect(t.includes("pays for this game in the console")).toBe(false);
    expect(has(p, "#signlink")).toBe(true); expect(has(p, "#signconsole")).toBe(false);
  });
});

// audit E6: pay.js reads the switch safely: a non-OK answer (or one without viaConsole true/false) is unknown, and the page fails closed
const status503 = (win: any, f: string) => {
  if (f !== "common.js") return;
  const real = win.fetch;
  win.fetch = async (u: any, init?: any) => (new URL(String(u), "http://localhost").pathname === "/api/payments/status" ? new Response(JSON.stringify({ error: "busy" }), { status: 503, headers: { "content-type": "application/json" } }) : real(u, init));
};
describe("E6: a 503 JSON status answer", () => {
  test("signed out: neither the payment-link line nor the console line", async () => {
    const w = newWorld({ PAY_VIA_CONSOLE: "1" });
    const p = await openPage(w.world, { url: "http://localhost/pay?e=SIGN-2", html: "pay.html", scripts: ["common.js", "payfields.js", "paykit.js", "pay.js"], session: {}, afterLoad: status503 });
    open.push(p);
    await p.waitFor((x) => /Please sign in first/.test(x)); await new Promise((r) => setTimeout(r, 200));
    expect(has(p, "#signlink")).toBe(false); expect(has(p, "#signconsole")).toBe(false);
    expect(p.text().includes("Ask the organizer for the payment link")).toBe(false);
  });
  test("signed in: no pay screen, the please-try-again card", async () => {
    const w = newWorld({ PAY_VIA_CONSOLE: "1" });
    const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
    expect((await w.api("POST", "/api/z", { id: "SIGN-3", startRound: roundAt(T) + 1200, callSeconds: 9, cap: 100 }, s.aiKey)).status).toBe(200);
    const p = await openPage(w.world, { url: "http://localhost/pay?e=SIGN-3", html: "pay.html", scripts: ["common.js", "payfields.js", "paykit.js", "pay.js"], session: { "ctz-org": s.token, "ctz-email": "boss@acme.com", "ctz-phone": "98765 43210" }, afterLoad: status503 });
    open.push(p);
    await p.waitFor((x) => /The system is still checking how this game is paid/.test(x));
    expect(has(p, "#paycheck")).toBe(true); expect(has(p, "#viaconsole")).toBe(false);
    expect(/Pay now|Razorpay|Pay ₹/.test(p.text())).toBe(false);
  });
});