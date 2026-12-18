// Project CORP_TAMBOLA (status needs_confirmation), Housie 1.17.18 (PR 78), change CHG-CORP-20261214-72. Date 18 Dec 2026.
// Tests for the audit P05-A12 and P05-B12 Major findings (round 6). Each test is written to fail on the previous head first.
//  M1: a create whose answer is lost in another way (truncated answer, dropped connection) then a changed time and Save: the server holds the screen's time.
//  M1 reload: a lost create, a reload, then Save: no second game.
//  M-2: a step-1 answer that did not arrive says the game may already be saved.
//  M-3: "Let everyone in" tells the truth about who was let in.
//  M-4: a waiting decision the server did not apply is not shown as done.
//  M-5 (zc.js): a write whose reply body stalls is cancelled after the time limit.
import { expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { handle as handleWithTerms } from "../../edge/test/with-terms";
import { handle as realHandle } from "../../edge/src/worker";
import { makeD1 } from "../../edge/test/d1-sqlite";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";
import { newWorld, openPage, type Page } from "./harness";

setDefaultTimeout(60_000);
const PUB = join(import.meta.dir, "../public");
const src = ["consent.js", "zc-flow-game.js", "pack/zc-flow.js"].map((f) => readFileSync(join(PUB, f), "utf8")).join("\n");
const GEN = 1692803367;
const roundAt = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const J = { "content-type": "application/json" };

async function world() {
  const d = makeD1();
  const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt", DATA_KEY: "a-test-only-key", STRICT_KEYS: "0" };
  const now = Date.now();
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.10.1" }, body: JSON.stringify({ email: "boss@example.com" }) }), env, now)).json();
  return { env, now, token: st.token as string };
}
/** A page of the flow. `intercept` answers a request itself (or returns null to let the real Worker answer). */
function page(w: Awaited<ReturnType<typeof world>>, url: string, intercept: (path: string, method: string, o: any) => Promise<Response> | null, storage?: any) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES }; win.ZC_CALL_MS = 50;
  win.sessionStorage.setItem("ctz-org", w.token);
  if (storage) for (const [k, v] of Object.entries(storage)) win.sessionStorage.setItem(k, v as string);
  const fetchFn = async (u: string, o: any = {}) => {
    const path = new URL(String(u), "http://localhost").pathname, method = String(o.method || "GET").toUpperCase();
    const mine = await intercept(path, method, o);
    if (mine) return mine;
    return realHandle(new Request(new URL(String(u), "http://localhost"), { ...o, signal: undefined }), w.env, w.now);
  };
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchFn, win.sessionStorage, (globalThis as any).crypto);
  return win;
}
const text = (win: any) => String(win.document.getElementById("app")?.textContent ?? "").replace(/\s+/g, " ");
const set = (win: any, sel: string, v: string) => { const el = win.document.querySelector(sel); el.value = v; el.dispatchEvent(new win.Event("change", { bubbles: true })); };
const day = () => new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
function fillStep1(win: any, time: string) {
  set(win, "#zf-date", day()); set(win, "#zf-time", time);
  win.document.querySelector('[data-occ="Office online party"]').click();
}
async function waitSaved(win: any) { for (let k = 0; k < 2000 && !(win.ZFLOW.state.when && win.ZFLOW.state.done[1] && !win.ZFLOW.state.pendingLost === false ? true : win.ZFLOW.state.done[1] && win.ZFLOW.state.eid); k++) await wait(20); }
const serverRound = async (w: any) => Number(((await w.env.DB.prepare("SELECT start_round FROM engagement").first()) as any).start_round);
const games = async (w: any) => Number(((await w.env.DB.prepare("SELECT COUNT(*) AS n FROM engagement").first()) as any).n);

// M1a: the create's answer is cut off (a 200 that is not complete JSON); the game WAS created. Then the time changes and Save again.
test("M1a: a truncated create answer, then the time changed and Save: the server holds the time the screen shows", async () => {
  const w = await world();
  let first = true;
  const win = page(w, "http://localhost/zc.html?flow=new", async (path, method, o) => {
    if (method === "POST" && path === "/api/z" && first) {
      first = false;
      await realHandle(new Request("http://localhost/api/z", { ...o, signal: undefined }), w.env, w.now);
      return new Response('{"ok":tr', { status: 200, headers: J });
    }
    return null;
  });
  await wait(100);
  fillStep1(win, "18:00"); win.document.getElementById("zf-save1").click();
  await wait(300);
  set(win, "#zf-time", "19:00"); win.document.getElementById("zf-save1").click();
  await wait(600);
  for (let k = 0; k < 2000 && !win.ZFLOW.state.done[1]; k++) await wait(20);
  expect(win.ZFLOW.state.when).toBeTruthy();
  expect(await serverRound(w)).toBe(roundAt(win.ZFLOW.state.when.ms)); // fails on the previous head: the server keeps 18:00
});

// M1b: the connection drops after the Worker created the game; then the time changes and Save again.
test("M1b: a dropped connection after the create, then the time changed and Save: the server holds the time the screen shows", async () => {
  const w = await world();
  let first = true;
  const win = page(w, "http://localhost/zc.html?flow=new", async (path, method, o) => {
    if (method === "POST" && path === "/api/z" && first) {
      first = false;
      await realHandle(new Request("http://localhost/api/z", { ...o, signal: undefined }), w.env, w.now);
      throw new TypeError("Failed to fetch");
    }
    return null;
  });
  await wait(100);
  fillStep1(win, "18:00"); win.document.getElementById("zf-save1").click();
  await wait(300);
  set(win, "#zf-time", "19:00"); win.document.getElementById("zf-save1").click();
  for (let k = 0; k < 2000 && !win.ZFLOW.state.done[1]; k++) await wait(20);
  expect(win.ZFLOW.state.when).toBeTruthy();
  expect(await serverRound(w)).toBe(roundAt(win.ZFLOW.state.when.ms));
});

// M1 reload: the create's answer is lost, the page is reloaded, Save is pressed: still one game.
test("M1 reload: a lost create, a reload, then Save: still one game in the database", async () => {
  const w = await world();
  let first = true;
  const win1 = page(w, "http://localhost/zc.html?flow=new", async (path, method, o) => {
    if (method === "POST" && path === "/api/z" && first) {
      first = false;
      await realHandle(new Request("http://localhost/api/z", { ...o, signal: undefined }), w.env, w.now);
      throw new TypeError("Failed to fetch");
    }
    return null;
  });
  await wait(100);
  fillStep1(win1, "18:00"); win1.document.getElementById("zf-save1").click();
  await wait(300);
  const stored = win1.sessionStorage.getItem("ctz-pending-create"); // written by the fixed page; null on the previous head
  const win2 = page(w, "http://localhost/zc.html?flow=new", async () => null, stored ? { "ctz-pending-create": stored } : undefined);
  await wait(100);
  fillStep1(win2, "18:00"); win2.document.getElementById("zf-save1").click();
  for (let k = 0; k < 1000 && !win2.ZFLOW.state.eid; k++) await wait(20);
  expect(await games(w)).toBe(1); // fails on the previous head: the reloaded page creates a second game
});

// M-2: the answer to a create did not arrive (network error): the message says the game may already be saved.
test("M-2: a create whose answer did not arrive says the game may already be saved", async () => {
  const w = await world();
  const win = page(w, "http://localhost/zc.html?flow=new", async (path, method) => {
    if (method === "POST" && path === "/api/z") throw new TypeError("Failed to fetch");
    return null;
  });
  await wait(100);
  fillStep1(win, "18:00"); win.document.getElementById("zf-save1").click();
  await wait(300);
  expect(text(win)).toMatch(/may already be saved/); // fails on the previous head: "Could not reach the server"
  expect(text(win)).not.toMatch(/Invite people with just an ID/);
});

// M-3: "Let everyone in" when the server let nobody in: the page must not say everybody was let in.
test("M-3: Let everyone in when nobody could be let in says so, and does not say everybody was let in", async () => {
  const w = await world();
  const eid = "EWAIT0001";
  await realHandle(new Request("http://localhost/api/z", { method: "POST", headers: { "content-type": "application/json", "x-organizer": w.token }, body: JSON.stringify({ id: eid, name: "x", startRound: roundAt(w.now + 3 * 86400000), callSeconds: 15, cap: 10, verify: "id" }) }), w.env, w.now);
  const win = page(w, `http://localhost/zc.html?flow=new&e=${eid}`, async (path, method) => {
    if (method === "GET" && path === `/api/z/${eid}/info`) return new Response(JSON.stringify({ startMs: w.now + 3 * 86400000, startRound: roundAt(w.now + 3 * 86400000), callSeconds: 15, cap: 10, waitingFor: null, trackClaims: true, paid: true, draft: undefined }), { status: 200, headers: J });
    if (method === "GET" && path === `/api/z/${eid}/waiting`) return new Response(JSON.stringify({ waiting: [{ id: "w1", ticket: 12 }] }), { status: 200, headers: J });
    if (method === "POST" && path === `/api/z/${eid}/waiting/all`) return new Response(JSON.stringify({ admitted: 0, declined: 0, stillWaiting: 1 }), { status: 200, headers: J });
    return null;
  });
  for (let k = 0; k < 100 && !win.document.getElementById("zf-letall"); k++) await wait(20);
  win.document.getElementById("zf-letall").click();
  await wait(300);
  expect(text(win)).not.toMatch(/Everybody was let in/); // fails on the previous head
  expect(text(win)).toMatch(/Nobody was let in/);
});

// M-4: a waiting decision the server did not apply (already decided) is not shown as "Let in.".
test("M-4: a decision the server did not apply is not shown as Let in", async () => {
  const w = await world();
  const eid = "EWAIT0002";
  await realHandle(new Request("http://localhost/api/z", { method: "POST", headers: { "content-type": "application/json", "x-organizer": w.token }, body: JSON.stringify({ id: eid, name: "x", startRound: roundAt(w.now + 3 * 86400000), callSeconds: 15, cap: 10, verify: "id" }) }), w.env, w.now);
  const win = page(w, `http://localhost/zc.html?flow=new&e=${eid}`, async (path, method) => {
    if (method === "GET" && path === `/api/z/${eid}/info`) return new Response(JSON.stringify({ startMs: w.now + 3 * 86400000, startRound: roundAt(w.now + 3 * 86400000), callSeconds: 15, cap: 10, waitingFor: null, trackClaims: true, paid: true }), { status: 200, headers: J });
    if (method === "GET" && path === `/api/z/${eid}/waiting`) return new Response(JSON.stringify({ waiting: [{ id: "w1", ticket: 12 }] }), { status: 200, headers: J });
    if (method === "POST" && path === `/api/z/${eid}/waiting/w1`) return new Response(JSON.stringify({ ok: true, already: "declined" }), { status: 200, headers: J });
    return null;
  });
  for (let k = 0; k < 100 && !win.document.querySelector('[data-decide="admit"]'); k++) await wait(20);
  (win.document.querySelector('[data-decide="admit"]') as any).click();
  await wait(300);
  expect(text(win)).not.toMatch(/Let in\./); // fails on the previous head: the note says Let in.
  expect(text(win)).toMatch(/already/);
});
