// P05 Housie 1.17.x fix, 13 Dec 2026 (owner walk BUG-HOUSIE-01): after a reload the step-1 answers (occasion, day, time) of a saved draft must come back.
// The real pack code runs in a DOM against the real Worker code (in-memory D1). A second Window with the same database and token is the reload.
// FALSIFIED BY: reload-step1-restores-occasion, reload-step1-restores-day-time.
import { expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { handle as handleWithTerms } from "../../edge/test/with-terms"; // ONLY for the sign-in, publish and join that this test does not drive through the pack
import { handle as realHandle } from "../../edge/src/worker"; // the pack's own calls: no helper adds the consent, so a missing K6 tick shows (audit 1 of 7bad139, HIGH 1)
import { makeD1 } from "../../edge/test/d1-sqlite";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(60_000);
const PUB = join(import.meta.dir, "../public");
const src = ["consent.js", "zc-flow-game.js", "pack/zc-flow.js"].map((f) => readFileSync(join(PUB, f), "utf8")).join("\n");
const GEN = 1692803367;
const roundAt = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const wait = (ms = 40) => new Promise((r) => setTimeout(r, ms));

async function world() {
  const d = makeD1();
  const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" };
  const now = Date.now();
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.7.1" }, body: JSON.stringify({ email: "boss@acme.com" }) }), env, now)).json();
  const api = (method: string, path: string, body?: unknown, key?: string) => handleWithTerms(new Request("http://localhost" + path, { method, headers: { "content-type": "application/json", ...(key ? { "x-organizer": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.sessionStorage.setItem("ctz-org", st.token);
  const fetchReal = async (u: string, o: any = {}) => realHandle(new Request(new URL(String(u), "http://localhost"), o), env, now); // the pack's own calls, straight to the real Worker
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchReal, win.sessionStorage, (globalThis as any).crypto);
  return { win, api, env, now, token: st.token as string };
}
const setVal = (win: any, sel: string, v: string, ev = "change") => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.value = v; el.dispatchEvent(new win.Event(ev, { bubbles: true })); };
const click = (win: any, sel: string) => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.click(); };
const text = (win: any) => String(win.document.getElementById("app")?.textContent ?? "").replace(/\s+/g, " ");

/** A second page load of the same draft (a reload): a new Window on the same database and token, opened on the game's own address. */
async function reopen(w: Awaited<ReturnType<typeof world>>, eid: string) {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=" + eid });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.sessionStorage.setItem("ctz-org", w.token);
  const fetchReal = async (u: string, o: any = {}) => realHandle(new Request(new URL(String(u), "http://localhost"), o), w.env, w.now);
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchReal, win.sessionStorage, (globalThis as any).crypto);
  return win;
}

/** The person's own clicks: pick a day three days ahead and 18:00, Save step 1. Returns the game id and the day picked. */
async function step1(w: Awaited<ReturnType<typeof world>>) {
  const { win } = w;
  await wait();
  const day = new Date(w.now + 3 * 86400000).toISOString().slice(0, 10);
  setVal(win, "#zf-date", day); await wait();
  setVal(win, "#zf-time", "18:00"); await wait();
  click(win, '[data-occ="Office online party"]'); await wait();
  click(win, "#zf-save1");
  for (let i = 0; i < 60 && !/Invite people with just an ID/.test(text(win)); i++) await wait();
  const eid = String(((await w.env.DB.prepare("SELECT id FROM engagement ORDER BY rowid DESC LIMIT 1").first()) as any)?.id || "");
  return { eid, day };
}

test("reload-step1-restores-occasion-and-day-time: after a reload the saved draft's step 1 shows the occasion, the day and the time", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  expect(eid.length).toBeGreaterThan(3);
  const win = await reopen(w, eid);
  for (let i = 0; i < 60 && !win.document.querySelector("#zf-date"); i++) await wait();
  for (let i = 0; i < 20; i++) await wait();
  // the occasion chip the person ticked must come back ticked
  const chip = win.document.querySelector('[data-occ="Office online party"]');
  expect(chip && chip.classList.contains("on")).toBe(true);
  // the day and the time must come back in the form
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-time").value).toBe("18:00");
});
