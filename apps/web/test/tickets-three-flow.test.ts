// 1.14.0 (audit fix): the DEFAULT organizer setup screens (pack/zc-flow.js + zc-flow-game.js + zc-flow-prizes.js + prize-planner.js) offer 1, 2 or 3 tickets.
// The real screen code runs in a DOM; its fetch goes to the real Worker code (in-memory D1). Nothing is patched by hand except where a test says so.
// FALSIFIED BY (each reverted): zc-flow-game.js tickets [1, 2] (3 not offered), prizes.js chip list [1, 2] , the saved-value load in the pack removed (a 3-ticket game saved as 1), planner treating 3 as 1 tickets key, the lock message not shown.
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
function open(w: World, src: string, eid = "") {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new" + (eid ? "&e=" + eid : "") });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES, ticketsFor: (_e: string, _p: string, n: number) => Array.from({ length: n }, () => [[1, null, 21], [null, 33, 45], [5, null, 61]]) };
  win.sessionStorage.setItem("ctz-org", w.token);
  const calls: { method: string; path: string }[] = [];
  const fetchReal = async (u: string, o: any = {}) => { calls.push({ method: o.method || "GET", path: String(u) }); return realHandle(new Request(new URL(String(u), "http://localhost"), { ...o, signal: undefined }), w.env, w.now); };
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
  click(win, '[data-occ="Office online party"]'); await wait(); // since 1.17.4 nothing is picked by default, so step 1 needs an occasion (audit E4)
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

test("the default setup offers 1, 2 and 3 tickets; picking 3 saves tickets 3 with valid prizes (no Super Bumper, no one-ticket prizes)", async () => {
  const w = await newWorld(); const eid = await made(w);
  const { win } = open(w, TAMBOLA, eid); await wait(100); await goStep3(win);
  expect(chips(win)).toEqual(["1", "2", "3"]);
  await pickAndSave(win, 3);
  expect(win.ZFLOW.state.done[3]).toBe(true);
  const r = await row(w, eid);
  expect(r.tickets).toBe(3);
  expect(r.cfg.rewards.length).toBeGreaterThan(3);
  for (const l of r.cfg.rewards) { expect(l.scope).toBe("ticket"); expect(l.pattern).not.toBe("full2"); }
  expect(r.cfg.prizePlan.prizes.every((p: any) => /^0:/.test(p.id) && !/full2/.test(p.id))).toBe(true);
  expect(win.ZFLOW.prizes.tix).toBe(3);
});

test("the Prizes step of 3 tickets shows no Super Bumper and no per-ticket rows; the preview shows Ticket A, B and C; the read-back says 3 tickets", async () => {
  const w = await newWorld(); const eid = await made(w);
  const { win } = open(w, TAMBOLA, eid); await wait(100); await goStep3(win);
  click(win, '[data-tix="3"]'); await wait(40);
  const t = text(win);
  expect(t).not.toContain("Super Bumper"); expect(t).not.toMatch(/Ticket 1:|Ticket 2:/);
  await pickAndSave(win, null);
  const s = win.ZFLOW.state; s.done[4] = true; s.open = 5; win.ZFLOW.draw(); await wait(60);
  const t5 = text(win);
  for (const l of ["Ticket A", "Ticket B", "Ticket C"]) expect(t5).toContain(l);
  expect(t5).not.toContain("Super Bumper");
  expect(t5).toContain("3 tickets for each participant"); // the read-back
});

test("opening a saved 3-ticket game and saving the Prizes step keeps 3 (and the same for 2 and 1)", async () => {
  for (const n of [3, 2, 1]) {
    const w = await newWorld(); const eid = await made(w);
    const first = open(w, TAMBOLA, eid); await wait(100); await goStep3(first.win);
    await pickAndSave(first.win, n);
    expect((await row(w, eid)).tickets).toBe(n);
    // a fresh screen on the saved game: it loads the saved value and shows it chosen
    const again = open(w, TAMBOLA, eid); await wait(150); await goStep3(again.win);
    expect(chosen(again.win)).toEqual([String(n)]);
    expect(again.win.ZFLOW.prizes.tix).toBe(n);
    await pickAndSave(again.win, null); // save WITHOUT touching the ticket choice
    const r = await row(w, eid);
    expect(r.tickets).toBe(n);
    if (n === 2) expect(r.cfg.rewards.some((l: any) => l.scope === "two_ticket")).toBe(true); // 2 tickets: unchanged, keeps its Super Bumper and per-ticket prizes
    else expect(r.cfg.rewards.every((l: any) => l.scope === "ticket")).toBe(true);
  }
});

test("a game whose screen loads late does not override a choice the person already made", async () => {
  const w = await newWorld(); const eid = await made(w);
  const a = open(w, TAMBOLA, eid); await wait(100); await goStep3(a.win); await pickAndSave(a.win, 3);
  const b = open(w, TAMBOLA, eid); // no wait: the person taps 1 before the saved value arrives
  b.win.ZFLOW.state.done[1] = true; b.win.ZFLOW.state.done[2] = true; b.win.ZFLOW.state.open = 3; b.win.ZFLOW.draw();
  click(b.win, '[data-tix="1"]'); await wait(200);
  expect(chosen(b.win)).toEqual(["1"]);
});

test("1 and 2 tickets are saved as before: 1 gives plain prizes, 2 gives per-ticket prizes and the Super Bumper", async () => {
  const w = await newWorld(); const eid = await made(w);
  const { win } = open(w, TAMBOLA, eid); await wait(100); await goStep3(win);
  await pickAndSave(win, 2);
  let r = await row(w, eid);
  expect(r.tickets).toBe(2);
  expect(new Set(r.cfg.rewards.map((l: any) => l.scope))).toEqual(new Set(["ticket_1", "ticket_2", "two_ticket"]));
  await pickAndSave(win, 1);
  r = await row(w, eid);
  expect(r.tickets).toBe(1);
  expect(r.cfg.rewards.every((l: any) => l.scope === "ticket")).toBe(true);
  expect(r.cfg.rewards.length).toBe(r.cfg.prizePlan.prizes.length);
});

test("people have joined: changing to or from 3 is refused and the organizer sees the server's words", async () => {
  const w = await newWorld(); const eid = await made(w);
  const { win } = open(w, TAMBOLA, eid); await wait(100); await goStep3(win);
  await pickAndSave(win, 3);
  await w.env.DB.prepare("INSERT INTO participant(eid,pid,phone_hash,name,joined_ms) VALUES(?,?,?,?,?)").bind(eid, "p1", "h1", "P1", w.now).run(); // somebody has joined
  const msg = await pickAndSave(win, 1);
  expect(msg).toContain("cannot be changed to or from 3");
  expect(msg).toContain("Make a new game for 3 tickets");
  expect((await row(w, eid)).tickets).toBe(3);
  // saving without touching the choice (3) is still fine
  const again = open(w, TAMBOLA, eid); await wait(150); await goStep3(again.win);
  expect(chosen(again.win)).toEqual(["3"]);
  await pickAndSave(again.win, null);
  expect((await row(w, eid)).tickets).toBe(3);
});

test("the planner: 3 tickets plan the one-ticket prizes under ticket 0, with no Super Bumper; 1 and 2 are exactly as before", () => {
  const win: any = new Window(); new Function("window", read("prize-planner.js"))(win);
  const P = win.ZPRIZE;
  for (const c of [4, 6, 8, 10]) {
    const three = P.plan(3, c, 100000), one = P.plan(1, c, 100000);
    expect(three.tickets).toBe(3);
    expect(three.prizes.map((p: any) => [p.id, p.amount])).toEqual(one.prizes.map((p: any) => [p.id, p.amount]));
    expect(three.prizes.some((p: any) => /full2/.test(p.id))).toBe(false);
    expect(three.total).toBe(100000);
  }
  expect(P.COUNTS[3]).toEqual([4, 6, 8, 10]); expect(P.DEFAULT_COUNT[3]).toBe(6);
  expect(P.plan(2, 14, 100000).prizes.some((p: any) => p.id.startsWith("0:full2:"))).toBe(true);
  expect(P.plan(2, 14, 100000).tickets).toBe(2); expect(P.plan(1, 6, 100000).prizes.length).toBe(P.split(1, 6).length);
  expect(P.plan(7, 6, 1000).tickets).toBe(1); // anything else is still read as 1
});

test("another game on the shared pack: offering 1 and 2 shows no 3, makes no extra call, keeps Super Bumper for 2 only; offering 3 shows it with no Super Bumper", async () => {
  const w = await newWorld(); const eid = await made(w);
  const other = open(w, PACK_ONLY("[1, 2]"), eid); await wait(150);
  const s = other.win.ZFLOW.state; s.done[1] = true; s.done[2] = true; s.open = 3; other.win.ZFLOW.draw(); await wait(40);
  expect(chips(other.win)).toEqual(["1", "2"]);
  expect(other.calls.filter((c) => c.method === "GET" && /\/info$/.test(c.path)).length).toBe(1); // only the pack's own dashboard check (it was there before this change); no load of a saved ticket count
  click(other.win, '[data-tix="2"]'); await wait(30);
  expect(other.win.document.getElementById("zf-tick-bumper")).not.toBeNull();
  // the same pack on a game that offers 3 (the saved 3 is shown, no Super Bumper)
  const w2 = await newWorld(); const eid2 = await made(w2);
  const t = open(w2, TAMBOLA, eid2); await wait(100); await goStep3(t.win); await pickAndSave(t.win, 3);
  const three = open(w2, PACK_ONLY("[1, 2, 3]"), eid2); await wait(150);
  const s3 = three.win.ZFLOW.state; s3.done[1] = true; s3.done[2] = true; s3.open = 3; three.win.ZFLOW.draw(); await wait(40);
  expect(chips(three.win)).toEqual(["1", "2", "3"]); expect(chosen(three.win)).toEqual(["3"]);
  expect(three.win.document.getElementById("zf-tick-bumper")).toBeNull();
  expect(three.win.ZFLOW.breakMax(3, false)).toBe(7);
  expect(three.win.ZFLOW.breakMax(2, false)).toBe(5); expect(three.win.ZFLOW.breakMax(1, true)).toBe(2); // as before
});

test("the AI and console texts say 1, 2 or 3 where they describe what the API accepts", () => {
  const edge = (f: string) => readFileSync(join(import.meta.dir, "../../edge/src", f), "utf8");
  expect(edge("worker.ts")).toContain("tickets: [1, 2, 3]");
  expect(edge("worker.ts")).toContain("tickets per participant (1, 2 or 3;");
  expect(edge("ai-link.ts")).toContain("1, 2 or 3 tickets per person");
  expect(read("ai-prompt.html")).toContain("1, 2 or 3 tickets, the speed");
  for (const t of [edge("worker.ts"), edge("ai-link.ts"), edge("ai-functions.ts"), read("ai-prompt.html")]) expect(t).not.toMatch(/\b1 or 2 tickets\b|tickets per participant \(1 or 2\)|tickets: \[1, 2\]/);
});

// 1.17.10 (owner order 6 Dec 2026): ONLY the "3 tickets for each participant" pill is hidden (not removed) on the Prizes step of the new flow.
// FALSIFIED BY (revert, then restore): removing the hidden/display:none on the n === 3 pill in zc-flow-prizes.js (the first test fails); deleting the 3 pill from the page (the second test fails: a saved 3 would no longer be read back).
test("1.17.10: the 3-ticket pill is hidden, the 1 and 2 pills and the Auto / Manual cards stay", async () => {
  const w = await newWorld(); const eid = await made(w);
  const { win } = open(w, TAMBOLA, eid); await wait(100); await goStep3(win);
  const pill = (n: number) => win.document.querySelector(`[data-tix="${n}"]`);
  expect(pill(3)).not.toBeNull(); // hidden, not removed
  expect(pill(3).hasAttribute("hidden")).toBe(true);
  expect(pill(3).getAttribute("style")).toContain("display:none");
  for (const n of [1, 2]) { expect(pill(n).hasAttribute("hidden")).toBe(false); expect(pill(n).getAttribute("style") ?? "").not.toContain("display:none"); }
  expect([...win.document.querySelectorAll("[data-pmode]")].map((b: any) => b.getAttribute("data-pmode")).sort()).toEqual(["auto", "manual"]);
  expect(text(win)).toContain("Prizes for your team");
});

test("1.17.10: a game already saved with 3 tickets still loads as 3 and keeps 3 when saved again", async () => {
  const w = await newWorld(); const eid = await made(w);
  const first = open(w, TAMBOLA, eid); await wait(100); await goStep3(first.win);
  await pickAndSave(first.win, 3);
  expect((await row(w, eid)).tickets).toBe(3);
  const again = open(w, TAMBOLA, eid); await wait(150); await goStep3(again.win);
  expect(chosen(again.win)).toEqual(["3"]); // the value is loaded even though its pill is hidden
  expect(again.win.document.querySelector('[data-tix="3"]').hasAttribute("hidden")).toBe(true);
  await pickAndSave(again.win, null);
  expect((await row(w, eid)).tickets).toBe(3);
});
