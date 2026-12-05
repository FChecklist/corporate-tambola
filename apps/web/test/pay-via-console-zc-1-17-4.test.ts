// 1.17.4 fix round 2 (audit housie-1174-B, B2): with payments through the console (PAY_VIA_CONSOLE=1), only the Organizer pays, in the console.
// The organizer screens (zc.js) must then offer no "Copy payment link", no "Use my credit" and no Pay button for a Host or Co-host;
// the Organizer is told "The Organizer pays in the console." with the console button; a Host or Co-host is told "The Organizer pays for this game in the console.".
// With PAY_VIA_CONSOLE=0 every screen is as before. Each flag-1 test failed on b6a1db1 and passes after; the flag-0 tests pin the old screens.
// FALSIFIED BY: zc.js not reading /api/payments/status; a copy-link, credit or Pay button shown with the flag on; the old "any one of you can pay" words with the flag on;
// any of those missing with the flag off.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(60_000);
const START = roundAt(T) + 1200; // one hour after T
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function organizer(flag: string) {
  const w = newWorld({ PAY_VIA_CONSOLE: flag });
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  return { ...w, token: s.token as string, aiKey: s.aiKey as string, aiMessage: s.aiMessage as string };
}
type O = Awaited<ReturnType<typeof organizer>>;
const make = async (o: O, id: string) => { expect((await o.api("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100 }, o.aiKey)).status).toBe(200); };
const publish = async (o: O, id: string) => { expect((await o.api("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, o.token)).status).toBe(200); };
const hostKey = async (o: O) => { const k = (await o.json(await o.api("POST", "/api/org/host", { label: "Anita", mobile: "9822200011", email: "host@acme.com" }, o.token))).hostKey as string; o.world.raw.prepare("UPDATE host_state SET verified_ms=?, mobile_ok=1").run(Date.now()); return k; };
const cohostKey = async (o: O, eid: string) => { const k = (await o.json(await o.api("POST", "/api/org/cohost", { label: "Ravi", phone: "9811100099", eid }, o.token))).cohostKey as string; await o.api("POST", "/api/org/role/accept", {}, k); return k; };
/** the account has Rs 500 of credit (the summary says so), so "Use my credit" would be offered on the old screen */
const withCredit = (eid: string) => (win: any, f: string) => {
  if (f === "zgame.js" && win.ZG && !win.ZG.PRIZE_HOUSES) win.ZG.PRIZE_HOUSES = PRIZE_HOUSES;
  if (f !== "control.js") return;
  const real = win.fetch;
  win.fetch = async (u: any, init?: any) => {
    const r = await real(u, init);
    if (new URL(String(u), "http://localhost").pathname !== `/api/z/${eid}/summary` || !r.ok) return r;
    const j = await r.json(); return new Response(JSON.stringify({ ...j, credit: 500 }), { status: 200, headers: { "content-type": "application/json" } });
  };
};
async function zc(o: O, eid: string, key: string) {
  const p = await openPage(o.world, { url: `http://localhost/zc?e=${eid}`, html: "zc.html", scripts: ["zgame.js", "control.js", "zc.js"], session: { "ctz-org": key, "ctz-aimsg": o.aiMessage, "ctz-email": "boss@acme.com" }, afterLoad: withCredit(eid) });
  open.push(p); return p;
}
const openStep = (p: Page, n: number) => p.click(`.zc-dot[data-open="${n}"]`);
const txt = (p: Page, sel: string) => String((p.$(sel) as any)?.textContent || "").replace(/\s+/g, " ");
const payButtons = (p: Page) => Array.from(p.win.document.querySelectorAll('a[href*="pay.html"]')).length;

describe("PAY_VIA_CONSOLE=1: only the Organizer pays, in the console", () => {
  test("the Organizer: no Copy payment link, no Use my credit, no Pay button; the plain line and the console button", async () => {
    const o = await organizer("1"); await make(o, "VC-ORG"); await publish(o, "VC-ORG");
    const p = await zc(o, "VC-ORG", o.token); await p.waitFor((x) => /Last step|Your game|Hello/i.test(x)); openStep(p, 8);
    await p.waitFor((x) => /The Organizer pays in the console\./.test(x));
    expect(!!p.$("#copypaylink")).toBe(false);
    expect(!!p.$("#usecredit")).toBe(false); expect(!!p.$("#creditoffer")).toBe(false);
    expect(payButtons(p)).toBe(0);
    expect(String((p.$("#sec8 #payconsole") as any)?.href || "")).toBe("https://console.corporatetambola.com/");
    expect(p.text()).not.toMatch(/Copy payment link|Use my credit|Any one of the Organizer, a Host or a Co-host|One payment is enough, from the Organizer, a Host or a Co-host/);
    expect(txt(p, "#about8")).toMatch(/The Organizer pays in the console/);
    expect(p.errors).toEqual([]);
  });

  test("a Host: the sentence and no Pay button, no console button, no payment link", async () => {
    const o = await organizer("1"); await make(o, "VC-HOST"); await publish(o, "VC-HOST");
    const p = await zc(o, "VC-HOST", await hostKey(o)); await p.waitFor((x) => /Last step|Your game/i.test(x)); openStep(p, 8);
    await p.waitFor((x) => /The Organizer pays for this game in the console\./.test(x));
    expect(payButtons(p)).toBe(0);
    expect(!!p.$("#payconsole")).toBe(false); expect(!!p.$("#copypaylink")).toBe(false); expect(!!p.$("#usecredit")).toBe(false);
    expect(p.errors).toEqual([]);
  });

  test("a Co-host: the Payment step says who pays, with no Pay button and no payment link", async () => {
    const o = await organizer("1"); await make(o, "VC-COH"); await publish(o, "VC-COH");
    const p = await zc(o, "VC-COH", await cohostKey(o, "VC-COH")); await p.waitFor((x) => /Hi\. Here is the game/.test(x)); openStep(p, 3);
    await p.waitFor((x) => /The Organizer pays for this game in the console\./.test(x));
    expect(payButtons(p)).toBe(0); expect(!!p.$("#copypaylink")).toBe(false); expect(!!p.$("#payconsole")).toBe(false);
    expect(p.text()).not.toMatch(/Pay once, from any one of you|Anyone can pay|Copy payment link/);
    expect(p.errors).toEqual([]);
  });
});

describe("PAY_VIA_CONSOLE=0: the old screens are unchanged", () => {
  test("the Organizer still has Copy payment link, Use my credit and the Pay button", async () => {
    const o = await organizer("0"); await make(o, "VC-ORG0"); await publish(o, "VC-ORG0");
    const p = await zc(o, "VC-ORG0", o.token); await p.waitFor((x) => /Last step|Your game|Hello/i.test(x)); openStep(p, 8);
    await p.waitFor(() => !!p.$("#copypaylink") && !!p.$("#usecredit"));
    expect(payButtons(p) > 0).toBe(true);
    expect(!!p.$("#payconsole")).toBe(false); expect(p.text()).not.toMatch(/pays in the console|pays for this game in the console/);
    expect(txt(p, "#about8")).toMatch(/The Organizer, a Host or a Co-host can pay/);
  });

  test("a Host and a Co-host still see a Pay button", async () => {
    const o = await organizer("0"); await make(o, "VC-T0"); await publish(o, "VC-T0");
    const h = await zc(o, "VC-T0", await hostKey(o)); await h.waitFor((x) => /Last step|Your game/i.test(x)); openStep(h, 8);
    await h.waitFor(() => payButtons(h) > 0); expect(h.text()).not.toMatch(/pays for this game in the console/);
    const c = await zc(o, "VC-T0", await cohostKey(o, "VC-T0")); await c.waitFor((x) => /Hi\. Here is the game/.test(x)); openStep(c, 3);
    await c.waitFor((x) => /Pay once, from any one of you/.test(x)); expect(payButtons(c) > 0).toBe(true);
  });
});
