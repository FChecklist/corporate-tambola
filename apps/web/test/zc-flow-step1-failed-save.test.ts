// Project CORP_TAMBOLA (status needs_confirmation), Housie organizer console, step 1 failed-save test.
// Introduced in 1.17.17 (PR 74, step 1); part of the 1.17.18 release (PR 78). Date 18 Dec 2026.
// Guard note: these tests pin the save-failure behaviour. The reload-after-refused-save test in zc-flow-step1-reload.test.ts is the one that fails on master (it needs the restore).
// Purpose: a refused save of step 1 shows the server's message, does not move on, and leaves step 1 editable (not a reload test).
// Test fixtures are test-only: the organizer address is boss@example.com.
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

test("failed-save-shows-server-message: a refused save of step 1 shows the server's message, does not move on, and leaves step 1 editable", async () => {
  const d = makeD1();
  const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" };
  const now = Date.now();
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.7.2" }, body: JSON.stringify({ email: "boss@example.com" }) }), env, now)).json();
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.sessionStorage.setItem("ctz-org", st.token);
  const fetchRefusing = async (u: string, o: any = {}) => {
    const method = String(o.method || "GET").toUpperCase(), path = new URL(String(u), "http://localhost").pathname;
    if (method === "POST" && path === "/api/z") return new Response(JSON.stringify({ error: "The game has already started, so it can no longer be changed." }), { status: 409, headers: { "content-type": "application/json" } });
    return realHandle(new Request(new URL(String(u), "http://localhost"), o), env, now);
  };
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchRefusing, win.sessionStorage, (globalThis as any).crypto);
  const text = () => String(win.document.getElementById("app")?.textContent ?? "").replace(/\s+/g, " ");
  await until(() => !!win.document.querySelector("#zf-date"));
  const day = new Date(now + 3 * 86400000).toISOString().slice(0, 10);
  const set = (sel: string, v: string) => { const el = win.document.querySelector(sel); el.value = v; el.dispatchEvent(new win.Event("change", { bubbles: true })); };
  set("#zf-date", day); set("#zf-time", "18:00");
  win.document.querySelector('[data-occ="Office online party"]').click();
  win.document.querySelector("#zf-save1").click();
  await until(() => /already started/.test(text()));
  expect(text()).toMatch(/already started/);
  expect(text()).not.toMatch(/Invite people with just an ID/);
  expect(text()).not.toMatch(/Saved/);
  const save = win.document.querySelector("#zf-save1");
  expect(save && save.disabled).toBe(false);
  expect(win.document.querySelector("#zf-date").value).toBe(day);
});

/**
 * Opens the step-1 page with a real organizer session, and answers only the "create game" call with `refuse`.
 * Everything else goes to the real Worker. Returns the page text, the save button and the typed day,
 * so each test can check that the person was told, did not move on, and kept their answers.
 */
async function saveWithBrokenCall(refuse?: () => Promise<Response>, clicks = 1) {
  const d = makeD1();
  const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" };
  const now = Date.now();
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.7.3" }, body: JSON.stringify({ email: "boss@example.com" }) }), env, now)).json();
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.sessionStorage.setItem("ctz-org", st.token);
  const fetchBroken = async (u: string, o: any = {}) => {
    const method = String(o.method || "GET").toUpperCase(), path = new URL(String(u), "http://localhost").pathname;
    if (method === "POST" && path === "/api/z" && refuse) return refuse();
    return realHandle(new Request(new URL(String(u), "http://localhost"), o), env, now);
  };
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchBroken, win.sessionStorage, (globalThis as any).crypto);
  const text = () => String(win.document.getElementById("app")?.textContent ?? "").replace(/\s+/g, " ");
  await until(() => !!win.document.querySelector("#zf-date"));
  const day = new Date(now + 3 * 86400000).toISOString().slice(0, 10);
  const set = (sel: string, v: string) => { const el = win.document.querySelector(sel); el.value = v; el.dispatchEvent(new win.Event("change", { bubbles: true })); };
  set("#zf-date", day); set("#zf-time", "18:00");
  win.document.querySelector('[data-occ="Office online party"]').click();
  // the person presses Save; `clicks` > 1 is a double press before the answer comes back
  for (let i = 0; i < clicks; i++) win.document.querySelector("#zf-save1")?.click();
  // wait until the save has either shown a message or given up (refused case), or moved on (success case)
  if (refuse) await until(() => /Could not|Please try again/i.test(text()));
  else await until(() => /Invite people with just an ID/.test(text()));
  return { text, win, day, env };
}

test("double-save-one-game: pressing Save twice on a new game makes one game, not two", async () => {
  const { win, env } = await saveWithBrokenCall(undefined, 2);
  await wait(200);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM engagement").first();
  expect(Number((n as any).n)).toBe(1);
  // the page moved on once, and the save button is not offered again on the step it left
  expect(win.document.querySelector("#zf-save1")).toBeNull();
});

test("failed-save-network-down: when the save never reaches the server, the person is told, is not moved on, and keeps the answers", async () => {
  const { text, win, day } = await saveWithBrokenCall(async () => { throw new TypeError("Failed to fetch"); });
  // told: the page shows the error text (not silent)
  // a plain sentence, never the browser's own error text
  expect(text()).toMatch(/may already be saved/); // an answer that did not arrive says the game may already be saved (audit P05-B12 M-2)
  expect(text()).not.toMatch(/Failed to fetch/);
  // no false success: no "Saved" mark and no move to step 2
  expect(text()).not.toMatch(/Invite people with just an ID/);
  expect(text()).not.toMatch(/Saved/);
  // nothing discarded: the typed day is still there and step 1 can be saved again
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-save1").disabled).toBe(false);
});

test("failed-save-unreadable-reply: a server error with no readable body shows the default message, is not a success, and keeps the answers", async () => {
  const { text, win, day } = await saveWithBrokenCall(async () => new Response("<html>gateway down</html>", { status: 502, headers: { "content-type": "text/html" } }));
  expect(text()).toMatch(/Could not do that\. Please try again\./);
  expect(text()).not.toMatch(/Invite people with just an ID/);
  expect(text()).not.toMatch(/Saved/);
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-save1").disabled).toBe(false);
});
