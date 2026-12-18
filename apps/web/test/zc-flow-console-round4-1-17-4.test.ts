// 1.17.4 round 4 (owner ruling 5 Dec 2026; audit housie-1174-D, item 3 and D6) on the new organizer dashboard (pack/zc-flow.js):
//  - item 3: with payments through the console, the cancelled banner gives the owner's Moneypenny Credits sentence; with the flag off it stays as before.
//  - D6: if /api/payments/status cannot be read, the dashboard fails closed: no Pay now, no Copy payment link, no console button, and a "please try again" line.
// FALSIFIED BY: the old cancelled words with the flag on, or the new ones with the flag off; a Pay now / Copy payment link shown when the status could not be read.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

/** The fields the real game-info answer carries for the organizer (worker.ts, the info handler). Paid is the server's paid:true, which it sends when the game is not unpaid. */
const fullInfo = (i: any) => ({ startRound: 35000000, callSeconds: 15, cap: 10, waitingFor: null, trackClaims: true, ...i });

const src = ["zc-flow-game.js", "pack/zc-flow.js"].map((f) => readFileSync(join(import.meta.dir, "../public", f), "utf8")).join("\n");
const START = Date.UTC(2099, 10, 1, 12, 30);
const SENTENCE = "If you cancel a paid game before it starts, your payment comes back as Moneypenny Credits, valid for 365 days. Unused credits end at the end of the 365th day.";
const TRY = "The system is still checking how this game is paid. Please try again in a moment.";
let info: any = { unpaid: true, startMs: START };
/** what /api/payments/status does: an answer, "fail" (the network throws) or "500" (a server error page) */
let payStatus: any = null;
function page() {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=EABCDEF" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt: (ms: number) => Math.floor(ms / 3000) };
  win.sessionStorage.setItem("ctz-org", "ctk_" + "0".repeat(48));
  win.ZC_STATUS_MS = 700; // the 8-second time limit, made short for the test
  const fakeFetch = async (url: string) => {
    if (url.endsWith("/api/payments/status")) {
      if (payStatus === "fail") throw new TypeError("Failed to fetch");
      if (payStatus === "hang") return new Promise(() => {}); // never answers
      if (payStatus === "slow") { await new Promise((r) => setTimeout(r, 400)); return { ok: true, json: async () => ({ viaConsole: true, consoleOrigin: "https://console.test" }) }; }
      if (payStatus === "500") return { ok: false, status: 500, json: async () => { throw new SyntaxError("not JSON"); } };
    }
    const j = url.endsWith("/api/payments/status") ? (payStatus || { ok: true }) : url.endsWith("/api/whoami") ? { kind: "organizer" } : url.endsWith("/info") ? fullInfo(info) : url.endsWith("/waiting") ? { waiting: [] } : url.endsWith("/claims") ? { claims: [] } : { ok: true };
    return { ok: true, json: async () => j };
  };
  new Function("window", "document", "location", "fetch", "sessionStorage", src)(win, win.document, win.location, fakeFetch, win.sessionStorage);
  return win;
}
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const banner = (d: any) => String(d.getElementById("zf-banner")?.textContent || "");

test("item 3, flag on: a cancelled game's banner gives the Moneypenny Credits sentence", async () => {
  info = { cancelled: true, unpaid: false, startMs: START }; payStatus = { viaConsole: true, consoleOrigin: "https://console.test" };
  try {
    const d = page().document; await wait();
    expect(banner(d)).toBe("This game was cancelled. " + SENTENCE + " You can make a copy of it any time.");
    expect(banner(d).includes("Nothing is charged")).toBe(false);
  } finally { payStatus = null; }
});
test("item 3, flag off: the cancelled banner is as before", async () => {
  info = { cancelled: true, unpaid: false, startMs: START }; payStatus = { viaConsole: false };
  try {
    const d = page().document; await wait();
    expect(banner(d)).toBe("This game was cancelled. Nothing is charged. You can make a copy of it any time.");
  } finally { payStatus = null; }
});
for (const how of ["fail", "500"]) {
  test(`D6: /api/payments/status ${how === "fail" ? "cannot be reached" : "answers 500"}: no pay buttons, a please-try-again line`, async () => {
    info = { unpaid: true, startMs: START }; payStatus = how;
    try {
      const d = page().document; await wait();
      expect(!!d.getElementById("zf-paynow")).toBe(false); expect(!!d.getElementById("zf-copypay")).toBe(false); expect(!!d.getElementById("zf-payprint")).toBe(false);
      expect(!!d.getElementById("zf-payconsole-go")).toBe(false);
      expect(!!d.querySelector('a[href*="pay.html"]')).toBe(false);
      expect(String(d.getElementById("zf-payconsole")?.textContent || "")).toBe(TRY);
    } finally { payStatus = null; }
  });
}
// 18 Dec 2026 (PR 78): a status answer without the console switch is a wrong shape. The page no longer guesses "not through the console":
// it fails closed, the same as a status call that cannot be reached.
test("D6, a status answer without the switch is a wrong shape: no pay buttons, the please-try-again line (the page does not guess)", async () => {
  info = { unpaid: true, startMs: START }; payStatus = { ok: true };
  try {
    const d = page().document; await wait();
    expect(!!d.getElementById("zf-paynow")).toBe(false); expect(!!d.getElementById("zf-copypay")).toBe(false);
    expect(!!d.getElementById("zf-payprint")).toBe(false); expect(!!d.getElementById("zf-payconsole-go")).toBe(false);
    expect(d.body.textContent).toContain(TRY);
  } finally { payStatus = null; }
});

// audit E2: the dashboard must never draw Pay now, Copy payment link or the "share the link, 7 days" print before the status has answered
const anyPay = (d: any) => !!d.getElementById("zf-paynow") || !!d.getElementById("zf-copypay") || !!d.getElementById("zf-payprint") || !!d.querySelector('a[href*="pay.html"]');
test("E2: a slow status (0.4 s, flag on): no pay button at any moment; then the console line", async () => {
  info = { unpaid: true, startMs: START }; payStatus = "slow";
  try {
    const d = page().document; const seen: boolean[] = [anyPay(d)];
    for (const ms of [20, 60, 150, 300]) { await wait(ms === 20 ? 20 : ms - 20); seen.push(anyPay(d)); }
    await wait(400); seen.push(anyPay(d));
    expect(seen.every((x) => x === false)).toBe(true);
    expect(String(d.getElementById("zf-payconsole")?.textContent || "").startsWith("The Organizer pays in the console.")).toBe(true); expect(!!d.getElementById("zf-payconsole-go")).toBe(true);
  } finally { payStatus = null; }
});
test("E2: a status call that never answers: no pay button at any moment, and after the time limit the please-try-again line", async () => {
  info = { unpaid: true, startMs: START }; payStatus = "hang";
  try {
    const d = page().document; const seen: boolean[] = [anyPay(d)];
    for (let i = 0; i < 10; i++) { await wait(100); seen.push(anyPay(d)); }
    expect(seen.every((x) => x === false)).toBe(true);
    expect(String(d.getElementById("zf-payconsole")?.textContent || "")).toBe(TRY);
  } finally { payStatus = null; }
});