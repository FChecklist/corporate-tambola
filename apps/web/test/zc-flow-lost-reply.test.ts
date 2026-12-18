// Project CORP_TAMBOLA (status needs_confirmation), Housie 1.17.18 (PR 78), change CHG-CORP-20261214-72. Date 18 Dec 2026.
// Three checks on the organizer flow (audit P05-A10):
// F2: a lost answer to "create the game" does not make a second game when Save is pressed again (one game in the database).
// F3: a write that times out is aborted on this device (AbortController), and its message says the game may already be saved.
// F1: a game-info answer with only startMs does not open the dashboard as paid (the server sends paid:true only when it is paid).
import { expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { handle as handleWithTerms } from "../../edge/test/with-terms";
import { handle as realHandle } from "../../edge/src/worker";
import { makeD1 } from "../../edge/test/d1-sqlite";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(60_000);
const PUB = join(import.meta.dir, "../public");
const src = ["consent.js", "zc-flow-game.js", "pack/zc-flow.js"].map((f) => readFileSync(join(PUB, f), "utf8")).join("\n");
const GEN = 1692803367;
const roundAt = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, tries = 150) { for (let i = 0; i < tries && !cond(); i++) await wait(); }

async function world() {
  const d = makeD1();
  const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt", DATA_KEY: "a-test-only-key", STRICT_KEYS: "0" };
  const now = Date.now();
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.9.1" }, body: JSON.stringify({ email: "boss@example.com" }) }), env, now)).json();
  return { env, now, token: st.token as string, d };
}
/** A page of the flow whose requests go to the real Worker, except what `intercept` answers itself. */
function page(w: Awaited<ReturnType<typeof world>>, url: string, intercept: (path: string, method: string, o: any) => Promise<Response> | null) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES }; win.ZC_CALL_MS = 50;
  win.sessionStorage.setItem("ctz-org", w.token);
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
function fillStep1(win: any) {
  const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  set(win, "#zf-date", day); set(win, "#zf-time", "18:00");
  win.document.querySelector('[data-occ="Office online party"]').click();
  return day;
}

test("F2: a lost answer to create, then Save again: one game in the database, and step 2 opens", async () => {
  const w = await world();
  let lost = false;
  const win = page(w, "http://localhost/zc.html?flow=new", async (path, method, o) => {
    if (method === "POST" && path === "/api/z" && !lost) {
      lost = true; // the Worker creates the game, but its answer never reaches the page
      await realHandle(new Request(new URL("http://localhost/api/z"), { ...o, signal: undefined }), w.env, w.now);
      return new Promise<Response>(() => {});
    }
    return null;
  });
  await until(() => !!win.document.querySelector("#zf-date"));
  fillStep1(win);
  win.document.getElementById("zf-save1").click();
  await until(() => /did not answer in time/.test(text(win)));
  expect(text(win)).toMatch(/did not answer in time/);
  win.document.getElementById("zf-save1").click(); // the second Save
  await until(() => /Invite people with just an ID/.test(text(win)));
  const n = await w.env.DB.prepare("SELECT COUNT(*) AS n FROM engagement").first();
  expect(Number((n as any).n)).toBe(1); // fails before the fix: a second game is created
  expect(text(win)).toMatch(/Invite people with just an ID/);
});

test("F3: a write that gets no answer in time is aborted on this device, and the message says it may already be saved", async () => {
  const w = await world();
  let signal: any = null;
  const win = page(w, "http://localhost/zc.html?flow=new", async (path, method, o) => {
    if (method === "POST" && path === "/api/z") { signal = o.signal; return new Promise<Response>(() => {}); }
    return null;
  });
  await until(() => !!win.document.querySelector("#zf-date"));
  fillStep1(win);
  win.document.getElementById("zf-save1").click();
  await until(() => /did not answer in time/.test(text(win)));
  expect(text(win)).toMatch(/cancelled on this device/);
  expect(text(win)).toMatch(/may already have been saved/);
  expect(signal).not.toBe(null);
  expect(signal.aborted).toBe(true); // fails before the fix: the request is never aborted
});

test("F1: a game-info answer with only startMs does not open the dashboard as paid", async () => {
  const w = await world();
  const { env, now } = w;
  const eid = "EINFO0001";
  // a real draft game, then a game-info answer that carries only startMs (the wrong shape)
  await realHandle(new Request("http://localhost/api/z", { method: "POST", headers: { "content-type": "application/json", "x-organizer": w.token }, body: JSON.stringify({ id: eid, name: "x", startRound: roundAt(now + 3 * 86400000), callSeconds: 15, cap: 10, verify: "id" }) }), env, now);
  const win = page(w, `http://localhost/zc.html?flow=new&e=${eid}`, async (path, method) => {
    if (method === "GET" && path === `/api/z/${eid}/info`) return new Response(JSON.stringify({ startMs: now + 3 * 86400000 }), { status: 200, headers: { "content-type": "application/json" } });
    return null;
  });
  await wait(200);
  const st = win.ZFLOW.state;
  expect(!!(st.info && st.info.paid === true)).toBe(false);
  expect(st.view === "dash").toBe(false);
});

// audit P05-A11 F1: a lost create, the organizer changes the start time, and presses Save again. The server must hold the time on the screen.
test("F1: lost create, then the time is changed and Save again: the server holds the time the screen shows", async () => {
  const w = await world();
  let lost = false;
  const win = page(w, "http://localhost/zc.html?flow=new", async (path, method, o) => {
    if (method === "POST" && path === "/api/z" && !lost) {
      lost = true;
      await realHandle(new Request(new URL("http://localhost/api/z"), { ...o, signal: undefined }), w.env, w.now);
      return new Promise<Response>(() => {});
    }
    return null;
  });
  await until(() => !!win.document.querySelector("#zf-date"));
  fillStep1(win); // 18:00
  win.document.getElementById("zf-save1").click();
  await until(() => /did not answer in time/.test(text(win)));
  set(win, "#zf-time", "19:00"); // the organizer changes the time
  win.document.getElementById("zf-save1").click();
  // wait for the save to finish on the page (the Save sends its answers, then the page records them): up to 40 s on a loaded machine
  for (let k = 0; k < 2000 && !(win.ZFLOW.state.when && win.ZFLOW.state.done[1]); k++) await wait(20);
  const row: any = await w.env.DB.prepare("SELECT start_round FROM engagement").first();
  const pageRound = win.ZFLOW.state.when ? roundAt(win.ZFLOW.state.when.ms) : null;
  expect(pageRound).not.toBe(null);
  expect(Number(row.start_round)).toBe(pageRound); // fails before the fix: the server keeps the 18:00 round
});
