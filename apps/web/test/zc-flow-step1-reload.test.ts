// Project CORP_TAMBOLA (status needs_confirmation), Housie organizer console, step 1 reload test.
// Version 1.17.16 (the next patch after live 1.17.15, if this ships alone). Change CHG-CORP-20261214-71 (PR 71). Date 14 Dec 2026.
// Purpose: after a reload, the step-1 answers of a saved draft (occasion, day, time) come back (BUG-HOUSIE-01).
// Test fixtures are test-only: the organizer address is boss@example.com and the keys below are fixed test values, never used outside tests.
// The real pack code runs in a DOM against the real Worker code (in-memory D1). A second Window with the same database and token is the reload.
// The zone of a restored start is always Asia/Kolkata (the zone that was picked is not stored).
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
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.7.1" }, body: JSON.stringify({ email: "boss@example.com" }) }), env, now)).json();
  const api = (method: string, path: string, body?: unknown, key?: string) => handleWithTerms(new Request("http://localhost" + path, { method, headers: { "content-type": "application/json", ...(key ? { "x-organizer": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
  return { env, now, token: st.token as string, api };
}
type W = Awaited<ReturnType<typeof world>>;

/** One page load of the console on `url`, with the real Worker answering its calls.
 *  `patchInfo` (optional) changes the answer of the game's info call, to test a corrupt or out-of-range value the Worker itself would not send. */
async function open(w: W, url: string, patchInfo?: (info: any) => any | Promise<any>) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.sessionStorage.setItem("ctz-org", w.token);
  const fetchReal = async (u: string, o: any = {}) => {
    const path = new URL(String(u), "http://localhost").pathname;
    const res = await realHandle(new Request(new URL(String(u), "http://localhost"), o), w.env, w.now);
    if (patchInfo && /\/info$/.test(path) && res.ok) return new Response(JSON.stringify(await patchInfo(await res.json())), { status: 200, headers: { "content-type": "application/json" } });
    return res;
  };
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchReal, win.sessionStorage, (globalThis as any).crypto);
  return win;
}

const setVal = (win: any, sel: string, v: string, ev = "change") => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.value = v; el.dispatchEvent(new win.Event(ev, { bubbles: true })); };
const click = (win: any, sel: string) => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.click(); };

/** The person's own clicks on a new game: a day three days ahead and 18:00, saved. Returns the game id and the day picked. */
async function step1(w: W) {
  const win = await open(w, "http://localhost/zc.html?flow=new");
  await until(() => !!win.document.querySelector("#zf-date"));
  const day = new Date(w.now + 3 * 86400000).toISOString().slice(0, 10);
  setVal(win, "#zf-date", day);
  setVal(win, "#zf-time", "18:00");
  click(win, '[data-occ="Office online party"]');
  click(win, "#zf-save1");
  await until(() => /Invite people with just an ID/.test(String(win.document.getElementById("app")?.textContent ?? "")));
  const eid = String(((await w.env.DB.prepare("SELECT id FROM engagement ORDER BY rowid DESC LIMIT 1").first()) as any)?.id || "");
  return { eid, day };
}
/** the step-1 mark that shows "Completed" for an answer the draft holds */
const completed = (win: any, id: string) => !!win.document.querySelector(`[data-qm="${id}"].zc-qm-ok`);

test("reload-step1-restores-occasion-and-day-time: after a reload the saved draft's step 1 shows the occasion, the day and the time, and step 1 is marked saved", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  expect(eid.length).toBeGreaterThan(3);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  const chip = win.document.querySelector('[data-occ="Office online party"]');
  expect(chip && chip.classList.contains("on")).toBe(true);
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-time").value).toBe("18:00");
  // the restore sets the saved mark (state.done[1] and form.saved): step 1 shows Completed, so steps 2 to 5 are not locked
  await until(() => completed(win, "occ") && completed(win, "when"));
  expect(completed(win, "occ")).toBe(true);
  expect(completed(win, "when")).toBe(true);
});

test("reload-step1-restores-a-minute-off-the-grid: a start at 18:05 (not a 15-minute slot) is shown in the time box after a reload", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  const [y, mo, d] = day.split("-").map(Number);
  await w.api("PATCH", "/api/z/" + eid + "/settings", { startRound: roundAt(Date.UTC(y, mo - 1, d, 12, 35)) }, w.token); // 18:05 Kolkata
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win.document.querySelector("#zf-time") && win.document.querySelector("#zf-time").value !== "");
  expect(win.document.querySelector("#zf-time").value).toBe("18:05");
});

// Corrupt or out-of-range answers: nothing is restored, the form and the marks stay as a first visit, and the page does not break.
for (const [label, v] of [["a string", "18:00"], ["NaN", NaN], ["negative", -5], ["zero", 0], ["missing", undefined]] as const) {
  test(`corrupt-startMs-${label.replace(/\s+/g, "-")}: a bad start is not restored; the form stays empty and step 1 is not marked saved`, async () => {
    const w = await world();
    const { eid } = await step1(w);
    const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => { const x = { ...info }; if (v === undefined) delete x.startMs; else x.startMs = v; return x; });
    await wait(300);
    expect(win.document.querySelector("#zf-date").value).toBe("");
    expect(completed(win, "when")).toBe(false);
  });
}

test("out-of-range-startMs: a start far in the past or more than two years ahead is not restored", async () => {
  const w = await world();
  const { eid } = await step1(w);
  for (const v of [Date.now() - 3 * 86400000, Date.now() + 3 * 365 * 86400000]) {
    const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, startMs: v }));
    await wait(300);
    expect(win.document.querySelector("#zf-date").value).toBe("");
    expect(completed(win, "when")).toBe(false);
  }
});

test("name-clipped-to-40: a restored name longer than 40 characters is clipped to 40", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const long = "Q".repeat(60);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: long }));
  await until(() => !!win.document.querySelector("#zf-oname"));
  expect(win.document.querySelector("#zf-oname").value).toBe("Q".repeat(40));
});

test("restored-values-are-text: a name with markup stays text and creates no element", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const evil = '<img src=x onerror="window.__pwned=1">';
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: evil }));
  await until(() => !!win.document.querySelector("#zf-oname"));
  expect(win.document.querySelector("#zf-oname").value).toBe(evil);
  expect(win.document.querySelector("#app img")).toBeNull();
  expect(win.__pwned).toBeUndefined();
});

test("a-typed-answer-is-not-overwritten: if the person already answered step 1 before the saved answer came, the restore leaves their answer", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  // the saved answer is held back for 300 ms, so the person's own answer is typed before it arrives
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, async (info) => { await wait(300); return info; });
  await until(() => !!win.document.querySelector("#zf-date"));
  setVal(win, "#zf-date", "2030-01-02"); // typed before the answer came
  await wait(600);
  expect(win.document.querySelector("#zf-date").value).toBe("2030-01-02");
  expect(day.length).toBe(10);
});

test("step-2-opens-after-reload: after a reload step 2 is not locked and opens when pressed", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => completed(win, "when"));
  const pill = win.document.querySelector('[data-step="2"]');
  expect(pill).not.toBeNull();
  expect(pill.disabled).toBe(false);
  pill.click();
  await until(() => !!win.document.querySelector("#zf-sec2.open"));
  expect(!!win.document.querySelector("#zf-sec2.open")).toBe(true);
});

test("no-name-restores-the-time-only: a draft without a name restores the day and time, leaves the name empty, and does not mark step 1 saved", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => { const x = { ...info }; delete x.name; return x; });
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-time").value).toBe("18:00");
  expect(completed(win, "when")).toBe(false);
  expect(win.document.querySelector('[data-occ="Office online party"]').classList.contains("on")).toBe(false);
});

test("emoji-at-the-cut: a name whose 40th character is an emoji is clipped by characters, never splitting the pair", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const name = "😀".repeat(45);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name }));
  await until(() => !!win.document.querySelector("#zf-oname"));
  const v = win.document.querySelector("#zf-oname").value as string;
  expect(Array.from(v).length).toBe(40);
  expect(v).toBe("😀".repeat(40));
});
