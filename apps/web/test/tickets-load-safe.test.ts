// 1.15.0 (audit fix of 1.14.0): when the saved ticket count cannot be read (the read fails or is late), the default setup screens must NOT send tickets:1 and reset a 3-ticket game.
// The count is sent only when it was loaded, the Host chose it, or the game was made on this page. The real screen code runs in a DOM against the real Worker.
// FALSIFIED BY (each reverted): the old line `tickets: S.tickets` always sent (prizes.js), the old `tickets: prizes.tix` always sent (pack step 3), buildBrandPatch tickets always sent (pack step 4).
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
const read = (f: string) => readFileSync(join(PUB, f), "utf8");
const TAMBOLA = ["consent.js", "zc-flow-game.js", "pack/zc-flow.js", "zc-flow-roles.js", "zc-flow-tambola.js", "prize-planner.js", "zc-flow-prizes.js"].map(read).join("\n");
const PACK_ONLY = (tickets: string) => ["consent.js", "pack/zc-flow.js"].map(read).join("\n").replace("(function", `window.ZFLOW_GAME = { brand: "Other Game", tickets: ${tickets}, bumper: true, boardMax: 75, boardCols: 15, boardTitle: "BINGO" };\n(function`);
const GEN = 1692803367;
const roundAt = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const wait = (ms = 40) => new Promise((r) => setTimeout(r, ms));

async function newWorld() {
  const d = makeD1();
  const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" };
  const now = Date.now();
  const st: any = await (await handleWithTerms(new Request("http://localhost/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.7.1" }, body: JSON.stringify({ email: "boss@acme.com" }) }), env, now)).json();
  const api = (method: string, path: string, body?: unknown, key?: string) => handleWithTerms(new Request("http://localhost" + path, { method, headers: { "content-type": "application/json", ...(key ? { "x-organizer": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
  return { env, now, token: st.token as string, api };
}
type World = Awaited<ReturnType<typeof newWorld>>;
/** The screens, opened on a game (eid) or on no game; every call they make is recorded and goes to the real Worker. */
function open(w: World, src: string, eid = "", gate?: (method: string, path: string) => Promise<Response | null>) {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new" + (eid ? "&e=" + eid : "") });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES, ticketsFor: (_e: string, _p: string, n: number) => Array.from({ length: n }, () => [[1, null, 21], [null, 33, 45], [5, null, 61]]) };
  win.sessionStorage.setItem("ctz-org", w.token);
  const calls: { method: string; path: string; body?: string }[] = [];
  const fetchReal = async (u: string, o: any = {}) => { calls.push({ method: o.method || "GET", path: String(u), body: o.body } as any); const g = gate ? await gate(o.method || "GET", String(u)) : null; if (g) return g; return realHandle(new Request(new URL(String(u), "http://localhost"), o), w.env, w.now); };
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", "MutationObserver", src)(win, win.document, win.location, fetchReal, win.sessionStorage, (globalThis as any).crypto, win.MutationObserver);
  return { win, calls };
}
const setVal = (win: any, sel: string, v: string, ev = "change") => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.value = v; el.dispatchEvent(new win.Event(ev, { bubbles: true })); };
const click = (win: any, sel: string) => { const el = win.document.querySelector(sel); if (!el) throw new Error("no element " + sel); el.click(); };
const text = (win: any) => String(win.document.getElementById("app")?.textContent ?? "").replace(/\s+/g, " ");
const chips = (win: any) => [...win.document.querySelectorAll("[data-tix]")].map((b: any) => b.getAttribute("data-tix"));
const chosen = (win: any) => [...win.document.querySelectorAll("[data-tix]")].filter((b: any) => b.getAttribute("aria-checked") === "true").map((b: any) => b.getAttribute("data-tix"));
const row = async (w: World, eid: string) => { const r: any = await w.env.DB.prepare("SELECT tickets, config FROM engagement WHERE id=?").bind(eid).first(); return { tickets: Number(r.tickets), cfg: JSON.parse(r.config) }; };
const goStep3 = async (win: any) => { const s = win.ZFLOW.state; s.done[1] = true; s.done[2] = true; s.open = 3; s.view = "steps"; win.ZFLOW.draw(); await wait(60); };

/** A real new game made by the screen's own step 1. */
async function made(w: World) {
  const { win } = open(w, TAMBOLA);
  await wait();
  setVal(win, "#zf-date", new Date(w.now + 3 * 86400000).toISOString().slice(0, 10)); await wait();
  setVal(win, "#zf-time", "18:00"); await wait();
  click(win, '[data-occ="Office online party"]'); await wait(); // since 1.17.4 nothing is picked by default
  click(win, "#zf-save1");
  for (let i = 0; i < 80 && !(win.ZFLOW.state.eid && win.ZFLOW.state.done[1]); i++) await wait();
  expect(win.ZFLOW.state.eid.length).toBeGreaterThan(3);
  return win.ZFLOW.state.eid as string;
}
/** Pick a ticket count on the Prizes step, a budget, and Save. Returns the message line. */
async function pickAndSave(win: any, n: number | null) {
  await goStep3(win);
  if (n !== null) { click(win, `[data-tix="${n}"]`); await wait(30); }
  setVal(win, "#zp-budget", "100000", "input"); setVal(win, "#zp-budget", "100000", "change"); await wait(30);
  click(win, "#zp-save");
  for (let i = 0; i < 60 && !win.ZFLOW.state.done[3] && !/could not|cannot be changed|Please|Saving/i.test(win.document.getElementById("zp-msg")?.textContent ?? "x"); i++) await wait();
  await wait(80);
  return String(win.document.getElementById("zp-msg")?.textContent ?? "");
}

/** A 3-ticket game made through the screen, then the window opened on it with the saved-count read made to fail or to be slow. */
const threeTicketGame = async (w: World) => { const eid = await made(w); const a = open(w, TAMBOLA, eid); await wait(100); await goStep3(a.win); await pickAndSave(a.win, 3); expect((await row(w, eid)).tickets).toBe(3); return eid; };
const infoPath = (p: string) => /\/api\/z\/[^/]+\/info/.test(p);
const settingsBodies = (calls: any[]) => calls.filter((c) => c.method === "PATCH" && /\/settings/.test(c.path)).map((c) => JSON.parse(c.body));

test("the saved count cannot be read: the Prizes step saves nothing, so the 3-ticket game keeps its tickets and prizes", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  const before = await row(w, eid);
  const down = async (m: string, p: string) => (m === "GET" && infoPath(p) ? new Response(JSON.stringify({ error: "down" }), { status: 503 }) : null);
  const b = open(w, TAMBOLA, eid, down); await wait(150);
  const msg = await pickAndSave(b.win, null); // the Host never touched the ticket choice
  expect(msg).toContain("nothing was saved");
  expect(settingsBodies(b.calls)).toEqual([]);
  expect(b.win.ZFLOW.state.done[3]).toBeFalsy();
  expect(await row(w, eid)).toEqual(before);
});

test("the saved count cannot be read: saving the Brand step does not send tickets either", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  const down = async (m: string, p: string) => (m === "GET" && infoPath(p) ? new Response("{}", { status: 503 }) : null);
  const b = open(w, TAMBOLA, eid, down); await wait(150);
  const s = b.win.ZFLOW.state; s.done[1] = true; s.done[2] = true; s.done[3] = true; s.open = 4; s.view = "steps"; b.win.ZFLOW.draw(); await wait(60);
  const save = b.win.document.querySelector("#zf-save4"); if (!save) throw new Error("no step 4 save button");
  save.click(); for (let i = 0; i < 60 && !b.win.ZFLOW.state.done[4]; i++) await wait();
  const sent = settingsBodies(b.calls);
  expect(sent.length).toBeGreaterThan(0);
  for (const x of sent) expect("tickets" in x).toBe(false);
  expect((await row(w, eid)).tickets).toBe(3);
});

test("the saved count arrives late (after the first read failed): the save reads it again and keeps 3", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  let n = 0; // the first read of the count fails (late/never), later reads work
  const flaky = async (m: string, p: string) => (m === "GET" && infoPath(p) && n++ === 0 ? new Response("{}", { status: 503 }) : null);
  const b = open(w, TAMBOLA, eid, flaky); await wait(150);
  await pickAndSave(b.win, null); // first press may only refresh the list for the loaded count
  if (!b.win.ZFLOW.state.done[3]) await pickAndSave(b.win, null);
  for (const s of settingsBodies(b.calls)) if ("tickets" in s) expect(s.tickets).toBe(3);
  expect((await row(w, eid)).tickets).toBe(3);
});

test("when the Host chooses the tickets, the choice is sent even if the saved count cannot be read", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  const down = async (m: string, p: string) => (m === "GET" && infoPath(p) ? new Response("{}", { status: 503 }) : null);
  const b = open(w, TAMBOLA, eid, down); await wait(150);
  await pickAndSave(b.win, 2);
  expect((await row(w, eid)).tickets).toBe(2);
});

test("a game made on this page (count 1 is true) and a normal read both still send the count as before", async () => {
  const w = await newWorld(); const eid = await made(w);
  const b = open(w, TAMBOLA, eid); await wait(150); await pickAndSave(b.win, null);
  expect(settingsBodies(b.calls).some((s) => s.tickets === 1)).toBe(true);
  expect((await row(w, eid)).tickets).toBe(1);
});

/* Second audit: the count a step was DRAWN with must never be what is sent. */
const downOnce = () => { let n = 0; return async (m: string, p: string) => (m === "GET" && infoPath(p) && n++ === 0 ? new Response("{}", { status: 503 }) : null); };
const goStep4 = async (win: any) => { const s = win.ZFLOW.state; s.done[1] = true; s.done[2] = true; s.done[3] = true; s.open = 4; s.view = "steps"; win.ZFLOW.draw(); await wait(60); };
const saveStep4 = async (win: any) => { click(win, "#zf-save4"); for (let i = 0; i < 60 && !win.ZFLOW.state.done[4]; i++) await wait(); expect(win.ZFLOW.state.done[4]).toBe(true); };
const keeps3 = async (w: World, eid: string, calls: any[]) => { const sent = settingsBodies(calls); expect(sent.length).toBeGreaterThan(0); for (const s of sent) if ("tickets" in s) expect(s.tickets).toBe(3); expect((await row(w, eid)).tickets).toBe(3); };

test("Brand step: the first read fails, the read at Save works: the 1 the step was drawn with is not sent", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  const b = open(w, TAMBOLA, eid, downOnce()); await wait(150); await goStep4(b.win);
  await saveStep4(b.win);
  await keeps3(w, eid, b.calls);
});

test("Brand step: a slow read that arrives after the step is drawn: Save does not send the drawn 1", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  let release = () => {}; const held = new Promise<void>((r) => { release = r; }); let n = 0;
  const slow = async (m: string, p: string) => { if (m === "GET" && infoPath(p) && n++ === 0) await held; return null; };
  const b = open(w, TAMBOLA, eid, slow); await wait(100); await goStep4(b.win);
  release(); await wait(150);
  await saveStep4(b.win);
  await keeps3(w, eid, b.calls);
});

test("Make a copy after a failed first read: saving the default Prizes step keeps the copy at 3", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  const b = open(w, TAMBOLA, eid, downOnce()); await wait(150);
  const s = b.win.ZFLOW.state; // a cancelled game's dashboard offers Make a copy
  s.raw = await (await w.api("GET", `/api/z/${eid}/info`, undefined, w.token)).json(); s.raw.cancelled = true; s.info = { published: true, paid: true, startMs: w.now + 86400000 }; s.view = "dash"; b.win.ZFLOW.draw(); await wait(60);
  click(b.win, "#zf-copygame");
  for (let i = 0; i < 80 && s.eid === eid; i++) await wait();
  const copy = s.eid as string; expect(copy).not.toBe(eid); expect((await row(w, copy)).tickets).toBe(3);
  await pickAndSave(b.win, null);
  if (!s.done[3]) await pickAndSave(b.win, null);
  expect(s.done[3]).toBe(true);
  await keeps3(w, copy, b.calls.filter((c: any) => c.path.includes(copy)));
});

test("Brand step: a count changed elsewhere after this page read it is not put back", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  const b = open(w, TAMBOLA, eid); await wait(150); await goStep4(b.win);
  expect((await w.api("PATCH", `/api/z/${eid}/settings`, { tickets: 2 }, w.token)).status).toBe(200);
  await saveStep4(b.win);
  expect((await row(w, eid)).tickets).toBe(2);
});

test("Brand step: a ticket chip pressed but not saved on the Prizes step does not change the game", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  const down = async (m: string, p: string) => (m === "GET" && infoPath(p) ? new Response("{}", { status: 503 }) : null);
  const b = open(w, TAMBOLA, eid, down); await wait(150); await goStep3(b.win); click(b.win, '[data-tix="2"]'); await wait(30); await goStep4(b.win);
  await saveStep4(b.win);
  expect((await row(w, eid)).tickets).toBe(3);
});

test("a game on the older prize screen: the ticket number chosen on the new screen is the one the older screen saves", async () => {
  const w = await newWorld(); const eid = await threeTicketGame(w);
  let first = true; // the first save is answered the way a game made before the prize planner is answered
  const old = async (m: string, p: string) => (m === "PATCH" && /\/settings/.test(p) && first ? ((first = false), new Response(JSON.stringify({ error: "This game was made before the new prize planner.", code: "prizes-old-game" }), { status: 409 })) : null);
  const b = open(w, TAMBOLA, eid, old); await wait(150);
  await pickAndSave(b.win, 2);
  const chip = b.win.document.querySelector('[data-tix="2"]');
  expect(chip?.getAttribute("aria-checked")).toBe("true");
  expect(b.win.ZFLOW.prizes.tix).toBe(2);
});

// REG-S0960 / REG-S0963: a game made before the prize planner falls back to the older prize screen. That screen must open at the chosen number of tickets and save it.
test("older game: the fallback prize screen keeps the chosen number of tickets", async () => {
  const w = await newWorld(); const eid = await made(w);
  await w.env.DB.prepare("UPDATE engagement SET created_ms=1 WHERE id=?").bind(eid).run();
  const b = open(w, TAMBOLA, eid); await wait(150);
  await pickAndSave(b.win, 2);
  expect(b.win.ZFLOW.prizes.tix).toBe(2);
  expect(b.win.ZFLOW.prizes.touched).toBe(true);
});
