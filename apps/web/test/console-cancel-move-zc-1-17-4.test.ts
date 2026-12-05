// 1.17.4 round 4 (owner ruling 5 Dec 2026; audit housie-1174-D, D1 and D6) on the organizer console (zc.js), with the real server behind it:
//  - D1: a game paid through the console (PAY_VIA_CONSOLE=1) and then cancelled before its start gets its money back as Moneypenny games credit, so the cancelled block
//    offers no "move this game to a new date / your payment then stays with this game": no date box, no Move button, and the Moneypenny line instead.
//    With the flag off, the same cancelled paid game still offers the move (the old screen).
//  - D6: if /api/payments/status cannot be read, the console fails closed: no Pay button, no Copy payment link, no console button, and a "please try again" line.
// FALSIFIED BY: #moveblock / #movedt / #movego for a console-paid cancelled game with the flag on; no #moveblock with the flag off; a pay.html link or Copy payment link when the status failed.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { createHash } from "node:crypto";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { makeKeyPair, signAssertion, type Payload } from "../../edge/src/console-bridge/assertion";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(120_000);
const EMAIL = "boss@acme.com";
const NO_MOVE = "This game's payment came back as Moneypenny games credit. Please create a new game and use the credit.";
const TRY = "We could not check how this game is paid. Please try again in a moment.";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function setup(flag: string) {
  const kp = await makeKeyPair();
  const w = newWorld({ CONSOLE_PUBKEYS: "k1:" + kp.publicB64u, PAY_VIA_CONSOLE: flag });
  let n = 0;
  const assertion = async (act: string, eid?: string) => {
    const iat = Math.floor(w.world.now / 1000);
    return signAssertion({ v: 1, kid: "k1", aud: "http://localhost", sub: sha("email|" + EMAIL), act, ...(eid ? { eid } : {}), jti: "r4-" + String(++n).padStart(16, "0"), iat, exp: iat + 60, ...(act === "session" ? { em: EMAIL } : {}) } as Payload, kp.privateKey);
  };
  const key = (await w.json(await w.api("POST", "/api/console/session", { assertion: await assertion("session"), create: true }))).organizer.key as string;
  return { ...w, assertion, key };
}
type W = Awaited<ReturnType<typeof setup>>;
const START = roundAt(T) + 1200;
async function publishedGame(w: W, id: string) {
  expect((await w.api("POST", "/api/z", { id, startRound: START, callSeconds: 12, cap: 50 }, w.key)).status).toBe(200);
  expect((await w.api("POST", `/api/z/${id}/publish`, { email: EMAIL, phone: "98765 43210" }, w.key)).status).toBe(200);
}
/** the organizer console page; `afterLoad` may make /api/payments/status fail */
async function zc(w: W, eid: string, statusFails = false) {
  const p = await openPage(w.world, {
    url: `http://localhost/zc?e=${eid}`, html: "zc.html", scripts: ["zgame.js", "control.js", "zc.js"], session: { "ctz-org": w.key, "ctz-email": EMAIL },
    afterLoad: (win: any, f: string) => {
      if (f === "zgame.js" && win.ZG && !win.ZG.PRIZE_HOUSES) win.ZG.PRIZE_HOUSES = PRIZE_HOUSES;
      if (f !== "control.js" || !statusFails) return;
      const real = win.fetch;
      win.fetch = async (u: any, init?: any) => (new URL(String(u), "http://localhost").pathname === "/api/payments/status" ? Promise.reject(new TypeError("Failed to fetch")) : real(u, init));
    },
  });
  open.push(p); return p;
}
const openStep = (p: Page, n: number) => p.click(`.zc-dot[data-open="${n}"]`);

describe("D1: a cancelled game paid through the console cannot be moved", () => {
  test("flag on: the cancelled block has the Moneypenny line, no date box and no Move button", async () => {
    const w = await setup("1"); await publishedGame(w, "R4-MOVE1");
    expect((await w.api("POST", "/api/console/paid", { assertion: await w.assertion("paid", "R4-MOVE1"), eid: "R4-MOVE1", item: "100", orderRef: "GAME-tambola-R4MOVE1" })).status).toBe(200);
    expect((await w.api("POST", "/api/z/R4-MOVE1/cancel", { confirmations: 3 }, w.key)).status).toBe(200);
    const p = await zc(w, "R4-MOVE1"); await p.waitFor((x) => /This game was cancelled/.test(x)); openStep(p, 7);
    await p.waitFor(() => !!p.$("#movecant"));
    expect(String(p.$("#movecant")!.textContent).trim()).toBe(NO_MOVE);
    expect(!!p.$("#moveblock")).toBe(false); expect(!!p.$("#movedt")).toBe(false); expect(!!p.$("#movego")).toBe(false);
    expect(/You can move this game to a new date|Your payment then stays with this game/.test(p.text())).toBe(false);
  });
  test("flag off: the same cancelled paid game still offers the move (old screen)", async () => {
    const w = await setup("0"); await publishedGame(w, "R4-MOVE2");
    w.world.raw.prepare("UPDATE engagement SET pack=100 WHERE id='R4-MOVE2'").run(); // paid (the console cannot pay with the flag off)
    expect((await w.api("POST", "/api/z/R4-MOVE2/cancel", { confirmations: 3 }, w.key)).status).toBe(200);
    const p = await zc(w, "R4-MOVE2"); await p.waitFor((x) => /This game was cancelled/.test(x)); openStep(p, 7);
    await p.waitFor(() => !!p.$("#moveblock"));
    expect(!!p.$("#movego")).toBe(true); expect(!!p.$("#movecant")).toBe(false);
  });
});

describe("D6: the payment switch could not be read", () => {
  test("flag on, status fails: no Pay button, no Copy payment link, no console button; the please-try-again line", async () => {
    const w = await setup("1"); await publishedGame(w, "R4-FAIL1");
    const p = await zc(w, "R4-FAIL1", true); await p.waitFor((x) => /We could not check how this game is paid/.test(x));
    expect(p.text().includes(TRY)).toBe(true);
    expect(Array.from(p.win.document.querySelectorAll('a[href*="pay.html"]')).length).toBe(0);
    for (const n of [7, 8]) { openStep(p, n); expect(!!p.$("#copypaylink")).toBe(false); expect(!!p.$("#usecredit")).toBe(false); } // the buttons (the help text may still describe the usual way)
    expect(!!p.$("#payconsole")).toBe(false);
  });
  test("flag off, status answers: the Pay button is there as before (no please-try-again line)", async () => {
    const w = await setup("0"); await publishedGame(w, "R4-FAIL2");
    const p = await zc(w, "R4-FAIL2"); await p.waitFor((x) => /pay before the start/i.test(x));
    expect(Array.from(p.win.document.querySelectorAll('a[href*="pay.html"]')).length > 0).toBe(true);
    expect(p.text().includes(TRY)).toBe(false);
  });
});
