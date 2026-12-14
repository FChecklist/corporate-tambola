// Project CORP_TAMBOLA (status needs_confirmation), Housie organizer console, step 1 reload test.
// Version 1.17.16 (the next patch after live 1.17.15, if this ships alone). Change CHG-CORP-20261214-71 (PR 71). Date 14 Dec 2026.
// Purpose: after a reload, the step-1 answers of a saved draft (occasion, day, time) come back (BUG-HOUSIE-01).
// The real pack code runs in a DOM against the real Worker code (in-memory D1). A second Window with the same database and token is the reload.
// Tests: reload-step1-restores-occasion-and-day-time, reload-step1-restores-a-minute-off-the-grid, failed-save-shows-server-message.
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
/** waits until a condition holds (at most about 3 seconds), instead of a fixed sleep */
async function until(cond: () => boolean, tries = 150) { for (let i = 0; i < tries && !cond(); i++) await wait(); }

async function world() {
  const d = makeD1();
  const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" };
  const now = Date.now();
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.7.1" }, body: JSON.stringify({ email: "boss@acme.com" }) }), env, now)).json();
  const api = (method: string, path: string, body?: unknown, key?: string) => handleWithTerms(new Request("http://localhost" + path, { method, headers: { "content-type": "application/json", ...(key ? { "x-organizer": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
  const w: any = { env, now, token: st.token as string, api, win: null };
  w.win = await open(w, "http://localhost/zc.html?flow=new");
  return w as { env: any; now: number; token: string; api: typeof api; win: any };
}

/** One page load of the console on `url`, with the real Worker answering its calls. `refuse` (optional) returns a message to refuse a call with a 409. */
async function open(w: { env: any; now: number; token: string }, url: string, refuse?: (method: string, path: string) => string | null) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.sessionStorage.setItem("ctz-org", w.token);
  const fetchReal = async (u: string, o: any = {}) => {
    const method = String(o.method || "GET").toUpperCase(), path = new URL(String(u), "http://localhost").pathname;
    const msg = refuse ? refuse(method, path) : null;
    if (msg) return new Response(JSON.stringify({ error: msg }), { status: 409, headers: { "content-type": "application/json" } });
    return realHandle(new Request(new URL(String(u), "http://localhost"), o), w.env, w.now);
  };
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchReal, win.sessionStorage, (globalThis as any).crypto);
  return win;
}

const setVal = (win: any, sel: string, v: string, ev = "change") => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.value = v; el.dispatchEvent(new win.Event(ev, { bubbles: true })); };
const click = (win: any, sel: string) => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.click(); };
const text = (win: any) => String(win.document.getElementById("app")?.textContent ?? "").replace(/\s+/g, " ");

/** The person's own clicks on a new game: a day three days ahead and 18:00, saved. Returns the game id and the day picked. */
async function step1(w: Awaited<ReturnType<typeof world>>) {
  const { win } = w;
  await until(() => !!win.document.querySelector("#zf-date"));
  const day = new Date(w.now + 3 * 86400000).toISOString().slice(0, 10);
  setVal(win, "#zf-date", day);
  setVal(win, "#zf-time", "18:00");
  click(win, '[data-occ="Office online party"]');
  click(win, "#zf-save1");
  await until(() => /Invite people with just an ID/.test(text(win)));
  const eid = String(((await w.env.DB.prepare("SELECT id FROM engagement ORDER BY rowid DESC LIMIT 1").first()) as any)?.id || "");
  return { eid, day };
}

test("reload-step1-restores-occasion-and-day-time: after a reload the saved draft's step 1 shows the occasion, the day and the time", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  expect(eid.length).toBeGreaterThan(3);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  const chip = win.document.querySelector('[data-occ="Office online party"]');
  expect(chip && chip.classList.contains("on")).toBe(true);
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-time").value).toBe("18:00");
});

test("reload-step1-restores-a-minute-off-the-grid: a start at 18:05 (not a 15-minute slot) is shown in the time box after a reload", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  // the organizer's start moved to 18:05 Kolkata (12:35 UTC) on the same day
  const [y, mo, d] = day.split("-").map(Number);
  await w.api("PATCH", "/api/z/" + eid + "/settings", { startRound: roundAt(Date.UTC(y, mo - 1, d, 12, 35)) }, w.token);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => win.document.querySelector("#zf-time") && win.document.querySelector("#zf-time").value !== "");
  expect(win.document.querySelector("#zf-time").value).toBe("18:05");
});

test("failed-save-shows-server-message: a refused save of step 1 shows the server's message, does not move on, and leaves step 1 editable", async () => {
  const w = await world();
  const win = await open(w, "http://localhost/zc.html?flow=new", (method, path) => (method === "POST" && path === "/api/z" ? "The game has already started, so it can no longer be changed." : null));
  const day = new Date(w.now + 3 * 86400000).toISOString().slice(0, 10);
  await until(() => !!win.document.querySelector("#zf-date"));
  setVal(win, "#zf-date", day);
  setVal(win, "#zf-time", "18:00");
  click(win, '[data-occ="Office online party"]');
  click(win, "#zf-save1");
  await until(() => /already started/.test(text(win)));
  // the server's own words are shown next to step 1
  expect(text(win)).toMatch(/already started/);
  // the page does NOT move on to step 2 and does not say the step is done
  expect(text(win)).not.toMatch(/Invite people with just an ID/);
  expect(text(win)).not.toMatch(/Saved/);
  // step 1 stays editable: the Save button is enabled and the day is still the one the person chose
  const save = win.document.querySelector("#zf-save1");
  expect(save && save.disabled).toBe(false);
  expect(win.document.querySelector("#zf-date").value).toBe(day);
});
