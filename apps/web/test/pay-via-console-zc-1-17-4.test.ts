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

// fix round 3 (audit housie-1174-C, C2): a free game for up to 10 people, step 8 "Need more than 10 people?". With the flag on there is no
// "Choose N people and pay" to the pay page for anyone: the Organizer gets the console button, a Host the sentence only. The credit sentence is kept
// exactly as it was (the credit and refund words wait for the owner: one switch, CONSOLE_CREDIT_WORDS in zc.js). Flag 0: the old block.
const makeFree = async (o: O, id: string) => { expect((await o.api("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 10, demo: true }, o.aiKey)).status).toBe(200); await publish(o, id); };
const CREDIT = "If you cancel a paid game before it starts, your payment stays as credit for your next game, valid for 365 days.";
const MP_CREDIT = "If you cancel a paid game before it starts, your payment comes back as Moneypenny games credit, valid for 365 days. Unused credit ends at the end of the 365th day."; // decided 5 Dec 2026, flag on only
describe("C2: free game, more than 10 people", () => {
  test("flag on, Organizer: the console button, no pay page", async () => {
    const o = await organizer("1"); await makeFree(o, "VC-FREE");
    const p = await zc(o, "VC-FREE", o.token); await p.waitFor((x) => /Hello|Your game/i.test(x)); openStep(p, 8);
    await p.waitFor(() => !!p.$("#makereal"));
    expect(!!p.$("#makerealgo")).toBe(false); expect(payButtons(p)).toBe(0); expect(!!p.$("[data-realpack]")).toBe(false);
    expect(txt(p, "#makereal")).toMatch(/Choose a bigger size and pay in the console\./);
    expect(String((p.$("#makereal #payconsole") as any)?.href || "")).toBe("https://console.corporatetambola.com/");
    expect(txt(p, "#makereal")).toContain(MP_CREDIT); expect(txt(p, "#makereal")).not.toContain(CREDIT);
    expect(p.errors).toEqual([]);
  });
  test("flag on, Host: the sentence only, no button", async () => {
    const o = await organizer("1"); await makeFree(o, "VC-FREEH");
    const p = await zc(o, "VC-FREEH", await hostKey(o)); await p.waitFor((x) => /Last step|Your game|Hello/i.test(x)); openStep(p, 8);
    await p.waitFor(() => !!p.$("#makereal"));
    expect(!!p.$("#makerealgo")).toBe(false); expect(payButtons(p)).toBe(0); expect(!!p.$("#payconsole")).toBe(false);
    expect(txt(p, "#makereal")).toMatch(/The Organizer chooses a bigger size and pays for this game in the console\./);
    expect(p.errors).toEqual([]);
  });
  test("flag off: Choose N people and pay, as before", async () => {
    const o = await organizer("0"); await makeFree(o, "VC-FREE0");
    const p = await zc(o, "VC-FREE0", o.token); await p.waitFor((x) => /Hello|Your game/i.test(x)); openStep(p, 8);
    await p.waitFor(() => !!p.$("#makerealgo"));
    expect(String((p.$("#makerealgo") as any).getAttribute("href"))).toMatch(/^\/pay\.html\?e=VC-FREE0&pack=\d+$/);
    expect(!!p.$("#payconsole")).toBe(false); expect(txt(p, "#makereal")).toContain(CREDIT);
  });
});

// The credit and refund words with the flag on (audit C3/C7, decided 5 Dec 2026): one switch, set to the Moneypenny games credit sentence.
test("credit words: one switch in zc.js, set to the decided words", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(import.meta.dir, "../public/zc.js"), "utf8") as string;
  expect((src.match(/const CONSOLE_CREDIT_WORDS = "([a-z-]+)";/) || [])[1]).toBe("decided");
  expect(src).toContain(`const CON_CREDIT = "${MP_CREDIT}";`);
  expect((src.match(/const CONSOLE_CREDIT_WORDS =/g) || []).length).toBe(1);
});

describe("refund words with the flag on (decided 5 Dec 2026): Moneypenny games credit; flag off: the old words", () => {
  const HELP_OLD = "If you cancel a paid game before it starts, your payment stays as credit for your next game, valid for 365 days. Unused credit lapses at the end of day 365.";
  for (const flag of ["1", "0"]) test("help 'Can I get a refund?' and About step 7, flag " + flag, async () => {
    const o = await organizer(flag); await make(o, "VC-RF" + flag); await publish(o, "VC-RF" + flag);
    const p = await zc(o, "VC-RF" + flag, o.token); await p.waitFor((x) => /Last step|Your game|Hello/i.test(x)); openStep(p, 7);
    await p.waitFor(() => !!p.$("#about7"));
    const q = (Array.from(p.win.document.querySelectorAll(".zc-qh")) as any[]).find((b) => /Can I get a refund\?/.test(b.textContent)); q.click();
    await p.waitFor(() => !!p.$(".zc-qa")); const html = txt(p, ".zc-qa");
    if (flag === "1") {
      expect(html).toBe(MP_CREDIT);
      expect(txt(p, "#about7")).toContain("You can cancel before the start time, or change the date instead. " + MP_CREDIT);
      expect(/stays as credit/.test(txt(p, "#about7"))).toBe(false);
    } else {
      expect(html).toBe(HELP_OLD); expect(p.text()).not.toContain("Moneypenny");
      expect(txt(p, "#about7")).toContain("a paid game stays as credit for your next game, valid for 365 days");
    }
  });
});