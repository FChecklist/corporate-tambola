// Project CORP_TAMBOLA (status needs_confirmation), Housie organizer console, step 1 reload test.
// Version 1.17.17: a bug fix (PATCH) on 1.17.16. Change CHG-CORP-20261214-71 (PR 71, rebased as PR 74). Date 18 Dec 2026.
// Purpose: after a reload, the step-1 answers of a saved draft (occasion, day, time) come back (BUG-HOUSIE-01).
// Test fixtures are test-only: the organizer address is boss@example.com and the keys below are fixed test values, never used outside tests.
// The real pack code runs in a DOM against the real Worker code (in-memory D1). A second Window with the same database and token is the reload.
// The zone of a restored start is always Asia/Kolkata (the zone that was picked is not stored); the page says so in a note (zf-zone-note).
// Seconds: a start is shown to the minute. Whole-minute starts (the only kind the time picker makes) are exact; a start with seconds is shown truncated (left as is, 14 Dec 2026).
// Guard checks (18 Dec 2026, auditor P05-A5, by removing one guard at a time on the branch code): M1 partly-typed guard: 1 test fails; M2 zone-touched guard: 3 fail; M3 30-day upper bound: 2 fail; M4 restore call removed: 18 fail.
// Guards NOT yet checked this way: the no-name guard, the infoFailed note, the 40-unit name clip, the other per-field dirty guards. Those stay an open item.
// Negative tests (refused answers) assert that the info answer WAS served, so they cannot pass vacuously.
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
const DAY = 86400000;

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
 *  `patchInfo` changes the answer of the game's info call (a corrupt or out-of-range value the Worker would not send), and counts it in `seen`.
 *  `failInfo` makes the info call fail with 500. */
async function open(w: W, url: string, patchInfo?: (info: any) => any | Promise<any>, failInfo = false, refuse?: (path: string, method: string) => Response | null) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.sessionStorage.setItem("ctz-org", w.token);
  const fetchReal = async (u: string, o: any = {}) => {
    const path = new URL(String(u), "http://localhost").pathname;
    const refused = refuse ? refuse(path, String(o.method || "GET").toUpperCase()) : null;
    if (refused) return refused;
    if (/\/info$/.test(path)) win.__infoCalls = (win.__infoCalls || 0) + 1;
    if (failInfo && /\/info$/.test(path)) return new Response("{}", { status: 500, headers: { "content-type": "application/json" } });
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
/** what step 1 shows: the occasion chips that are on, the boxes, and the marks */
function snap(win: any) {
  const q = (s: string) => win.document.querySelector(s);
  return {
    chips: [...win.document.querySelectorAll("[data-occ]")].filter((c: any) => c.classList.contains("on")).map((c: any) => c.dataset.occ),
    date: q("#zf-date") ? q("#zf-date").value : null, time: q("#zf-time") ? q("#zf-time").value : null,
    zone: q("#zf-zone") ? q("#zf-zone").value : null, oname: q("#zf-oname") ? q("#zf-oname").value : null, zone2: q("#zf-zone2") ? q("#zf-zone2").value : null,
    completedOcc: completed(win, "occ"), completedWhen: completed(win, "when"),
  };
}
/** a page on a saved draft whose saved answer is held back 300 ms (so the person can type first) */
let served = 0; // counts the saved answers the page has been given (a late answer is served once per page load)
const delayed = (w: W, eid: string) => open(w, "http://localhost/zc.html?flow=new&e=" + eid, async (info) => { await wait(300); served++; return info; });

test("reload-step1-restores-occasion-day-time-and-zone-note: after a reload the saved draft's step 1 shows the occasion, the day and the time, the zone box shows Asia/Kolkata with the note, and step 1 is marked saved", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  expect(eid.length).toBeGreaterThan(3);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  expect(snap(win).chips).toEqual(["Office online party"]);
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-time").value).toBe("18:00");
  // the zone box shows the zone this page uses, and the note says the zone the person picked is not saved
  await until(() => !!win.document.querySelector("#zf-zone-note"));
  expect(win.document.querySelector("#zf-zone").value).toBe("Asia/Kolkata");
  expect(win.document.querySelector("#zf-zone-note").textContent).toMatch(/India time; the zone you picked is not saved/);
  await until(() => completed(win, "occ") && completed(win, "when"));
  expect(completed(win, "occ")).toBe(true);
  expect(completed(win, "when")).toBe(true);
});

test("zone-note-clears-when-the-zone-is-changed: changing the zone removes the note", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win.document.querySelector("#zf-zone-note"));
  expect(win.document.querySelector("#zf-zone-note")).not.toBeNull(); // the note is shown first (the precondition)
  setVal(win, "#zf-zone", "America/New_York");
  await until(() => !win.document.querySelector("#zf-zone-note"));
  expect(win.document.querySelector("#zf-zone-note")).toBeNull();
});

test("reload-step1-restores-a-minute-off-the-grid: a start at 18:05 is shown in the time box after a reload (no rounding; the start is whole-minute on the grid)", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  const [y, mo, d] = day.split("-").map(Number);
  await w.api("PATCH", "/api/z/" + eid + "/settings", { startRound: roundAt(Date.UTC(y, mo - 1, d, 12, 35)) }, w.token); // 18:05 Kolkata
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win.document.querySelector("#zf-time") && win.document.querySelector("#zf-time").value !== "");
  expect(win.document.querySelector("#zf-time").value).toBe("18:05");
  expect(Array.from(win.document.querySelectorAll("#zf-time option")).some((o: any) => o.value === "18:05")).toBe(true);
});

// Refused answers: the page must look exactly like a first visit, and the answer must really have been served.
for (const [label, v] of [["a string", "18:00"], ["NaN", NaN], ["negative", -5], ["zero", 0], ["missing", undefined]] as const) {
  test(`corrupt-startMs-${label.replace(/\s+/g, "-")}: a bad start is refused, the whole form is as on a first visit, and the answer was served`, async () => {
    const w = await world();
    const { eid } = await step1(w);
    const control = await open(w, "http://localhost/zc.html?flow=new");
    await until(() => !!control.document.querySelector("#zf-date"));
    await wait(200);
    const expected = snap(control);
    let seen = 0;
    const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => { seen++; const x = { ...info }; if (v === undefined) delete x.startMs; else x.startMs = v; return x; });
    await until(() => seen > 0);
    await wait(200);
    expect(seen).toBeGreaterThan(0); // the info call was served (it may be called more than once)
    expect(snap(win)).toEqual(expected);
  });
}

// Range: a start must be later than now and at most 30 days ahead (the rule the save uses). Edges to the minute.
const RANGE: [string, number, boolean][] = [
  ["one-hour-ago", -3600_000, false],
  ["just-under-now", -60_000, false],
  ["just-over-now", 60_000, true],
  ["just-under-30-days-ahead", 30 * DAY - 60_000, true],
  ["just-over-30-days-ahead", 30 * DAY + 60_000, false],
];
for (const [label, offset, restores] of RANGE) {
  test(`range-${label}: a start ${restores ? "is" : "is not"} restored, and the answer was served`, async () => {
    const w = await world();
    const { eid } = await step1(w);
    const startMs = Date.now() + offset;
    let seen = 0;
    const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => { seen++; return { ...info, startMs }; });
    await until(() => seen > 0);
    await wait(200);
    expect(seen).toBeGreaterThan(0); // the info call was served (it may be called more than once)
    if (restores) await until(() => win.document.querySelector("#zf-date").value !== "");
    if (restores) expect(win.document.querySelector("#zf-date").value).not.toBe("");
    else expect(win.document.querySelector("#zf-date").value).toBe("");
    expect(completed(win, "when")).toBe(restores);
  });
}

test("info-call-fails: when the info call fails the page still works, shows no restored answer, and marks nothing as saved", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, undefined, true);
  await until(() => !!win.document.querySelector("#zf-info-note"));
  expect(win.__infoCalls).toBeGreaterThan(0); // the info call really was made and really failed
  expect(win.document.querySelector("#zf-info-note").textContent).toMatch(/could not be loaded/); // the note as written in the pack (14 Dec 2026: the banned-wording rule rewrote it)
  expect(win.document.querySelector("#zf-date")).not.toBeNull(); // the page still works: step 1 is there
  expect(win.document.querySelector("#zf-date").value).toBe("");
  expect(completed(win, "when")).toBe(false);
});

test("name-clipped-to-40-units: a restored name longer than 40 characters is clipped to 40 UTF-16 units", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: "Q".repeat(60) }));
  await until(() => !!win.document.querySelector("#zf-oname"));
  expect(win.document.querySelector("#zf-oname").value).toBe("Q".repeat(40));
});

test("emoji-at-the-cut: 40 UTF-16 units of emoji are kept whole and no pair is split", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: "a" + "😀".repeat(45) }));
  await until(() => !!win.document.querySelector("#zf-oname"));
  const v = win.document.querySelector("#zf-oname").value as string;
  expect(v.length).toBe(39); // an odd UTF-16 boundary: "a" then 20 emoji (41 units); the clip keeps 39 units and never splits a pair
  expect(v).toBe("a" + "😀".repeat(19));
});

test("trimmed-occasion-name: a saved occasion with spaces around it is matched after trimming", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: "  Vendor online meet  " }));
  await until(() => snap(win).chips.length > 0);
  expect(snap(win).chips).toEqual(["Vendor online meet"]);
});

test("other-name-Other: a saved name that is exactly 'Other' shows the Other chip with 'Other' in the name box (not empty)", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: "Other" }));
  await until(() => !!win.document.querySelector("#zf-oname"));
  expect(snap(win).chips).toEqual(["Other"]);
  expect(win.document.querySelector("#zf-oname").value).toBe("Other");
});

test("restored-values-are-text: a name with markup stays text and creates no element", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const evil = '<img src=x onerror="window.__pwned=1">';
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: evil }));
  await until(() => !!win.document.querySelector("#zf-oname"));
  expect(win.document.querySelector("#zf-oname").value).toBe(evil);
  expect(win.document.querySelector("#app img")).toBeNull();
  expect((win as any).__pwned).toBeUndefined();
});

test("non-text-name-is-no-name: a name that is not text is treated as no name; only the time is restored", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: 12345 }));
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(snap(win).chips).toEqual([]);
  expect(completed(win, "when")).toBe(false);
});

test("whitespace-name-is-no-name: a name of spaces only is treated as no name", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, name: "   " }));
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(snap(win).chips).toEqual([]);
  expect(completed(win, "occ")).toBe(false);
});

test("no-name-keeps-step-2-locked: a draft without a name restores the time, is not marked saved, and step 2 stays locked", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => { const x = { ...info }; delete x.name; return x; });
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  expect(win.document.querySelector("#zf-date").value).toBe(day);
  expect(win.document.querySelector("#zf-time").value).toBe("18:00");
  expect(completed(win, "when")).toBe(false);
  expect(snap(win).chips).toEqual([]);
  expect(win.document.querySelector('[data-step="2"]').disabled).toBe(true);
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

test("edit-after-restore-clears-completed: changing the day after a reload removes the Completed mark for it", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => completed(win, "when"));
  expect(completed(win, "when")).toBe(true); // the precondition: the Completed mark is there before the edit
  setVal(win, "#zf-date", "2030-01-02");
  await until(() => !completed(win, "when"));
  expect(completed(win, "when")).toBe(false);
});

// A late restore must not overwrite what the person typed, at each place they can type or choose.
test("dirty-chip: a chosen occasion is kept when the saved answer arrives late", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-date"));
  click(win, '[data-occ="Vendor online meet"]');
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(snap(win).chips).toEqual(["Vendor online meet"]);
});
test("dirty-name: a typed occasion name is kept when the saved answer arrives late", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-date"));
  click(win, '[data-occ="Other"]');
  await until(() => !!win.document.querySelector("#zf-oname"));
  setVal(win, "#zf-oname", "My own name", "input");
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(win.document.querySelector("#zf-oname").value).toBe("My own name");
});
test("dirty-zone: a chosen time zone is kept when the saved answer arrives late", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-zone"));
  setVal(win, "#zf-zone", "America/New_York");
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(win.document.querySelector("#zf-zone").value).toBe("America/New_York");
});
test("dirty-time: a chosen time is kept when the saved answer arrives late", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-date"));
  setVal(win, "#zf-date", "2030-01-02");
  setVal(win, "#zf-time", "09:30");
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(win.document.querySelector("#zf-time").value).toBe("09:30");
});
test("dirty-other-zone: a typed other time zone is kept when the saved answer arrives late", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-zone"));
  setVal(win, "#zf-zone", "other");
  await until(() => !!win.document.querySelector("#zf-zone2"));
  setVal(win, "#zf-zone2", "Asia/Tokyo");
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(win.document.querySelector("#zf-zone2").value).toBe("Asia/Tokyo");
});
test("dirty-date: a typed day is kept when the saved answer arrives late", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-date"));
  setVal(win, "#zf-date", "2030-01-02");
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(win.document.querySelector("#zf-date").value).toBe("2030-01-02");
});
test("dirty-one-field-does-not-cancel-the-rest: a typed day keeps the typed day, and the occasion still comes back", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-date"));
  setVal(win, "#zf-date", "2030-01-02");
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(win.document.querySelector("#zf-date").value).toBe("2030-01-02");
  expect(snap(win).chips).toEqual(["Office online party"]);
  expect(completed(win, "when")).toBe(false); // partly typed: not marked saved until the person saves
});

test("zone-touched-before-answer-skips-restore: a zone chosen before the saved answer arrives keeps the zone, marks nothing Completed, and restores nothing", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const before = served;
  const win = await delayed(w, eid);
  await until(() => !!win.document.querySelector("#zf-zone"));
  setVal(win, "#zf-zone", "America/New_York");
  await until(() => served > before); // the late answer was served (the restore runs right after it)
  expect(win.document.querySelector("#zf-zone").value).toBe("America/New_York");
  expect(completed(win, "when")).toBe(false);
  expect(win.document.querySelector("#zf-date").value).toBe("");
});

test("far-start-shows-note: a start more than 30 days ahead restores no date and the page says so", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, startMs: Date.now() + 31 * DAY }));
  await until(() => !!win.document.querySelector("#zf-far-note"));
  expect(win.document.querySelector("#zf-far-note").textContent).toMatch(/more than 30 days ahead/);
  expect(win.document.querySelector("#zf-date").value).toBe("");
});

// Round trip (persistence): change step 1, save it again, hard reload the page, and compare what comes back with what was saved.
// The "hard reload" is a brand-new page (new Window) on the same database and organizer session.
test("round-trip-change-save-reload: a changed step 1, saved again, comes back identical after a hard reload", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win1 = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win1.document.querySelector("#zf-date") && win1.document.querySelector("#zf-date").value !== "");
  // change the day and the time, then save again
  const day2 = new Date(w.now + 5 * DAY).toISOString().slice(0, 10);
  setVal(win1, "#zf-date", day2);
  setVal(win1, "#zf-time", "19:30");
  click(win1, "#zf-save1");
  // wait until the server holds the new start (the save is done), not a fixed sleep
  const want = roundAt(Date.parse(day2 + "T19:30:00+05:30"));
  for (let i = 0; i < 150; i++) {
    const row: any = await w.env.DB.prepare("SELECT start_round FROM engagement WHERE id=?").bind(eid).first();
    if (row && Number(row.start_round) === want) break;
    await wait();
  }
  const saved = await w.env.DB.prepare("SELECT start_round FROM engagement WHERE id=?").bind(eid).first();
  expect(Number((saved as any).start_round)).toBe(want);
  // hard reload: a new page with nothing kept from the first one
  const win2 = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win2.document.querySelector("#zf-date") && win2.document.querySelector("#zf-date").value !== "");
  await until(() => completed(win2, "when"));
  const back = snap(win2);
  expect(back.chips).toEqual(["Office online party"]);
  expect(back.date).toBe(day2);
  expect(back.time).toBe("19:30");
  expect(back.completedOcc).toBe(true);
  expect(back.completedWhen).toBe(true);
});

// Guard for BUG-HOUSIE-01 that fails on master: a save the server refuses must not be what comes back after a reload.
// The saved answers (the first save) come back; the refused answers (the second save) do not. Master has no restore, so it fails here.
test("refused-save-then-reload: after a refused save, a reload shows the saved answers, not the refused ones", async () => {
  const w = await world();
  const { eid, day } = await step1(w);
  const refusePatch = (path: string, method: string) => (method === "PATCH" && /\/settings$/.test(path))
    ? new Response(JSON.stringify({ error: "The game has already started, so it can no longer be changed." }), { status: 409, headers: { "content-type": "application/json" } })
    : null;
  const win1 = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, undefined, false, refusePatch);
  await until(() => !!win1.document.querySelector("#zf-date") && win1.document.querySelector("#zf-date").value !== "");
  const other = new Date(w.now + 9 * DAY).toISOString().slice(0, 10);
  setVal(win1, "#zf-date", other);
  setVal(win1, "#zf-time", "21:15");
  click(win1, "#zf-save1");
  await until(() => /already started/.test(String(win1.document.getElementById("app")?.textContent ?? "")));
  expect(String(win1.document.getElementById("app")?.textContent ?? "")).toMatch(/already started/);
  // hard reload, normal server: the saved day and time come back, the refused ones do not
  const win2 = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win2.document.querySelector("#zf-date") && win2.document.querySelector("#zf-date").value !== "");
  await until(() => completed(win2, "when"));
  expect(win2.document.querySelector("#zf-date").value).toBe(day);
  expect(win2.document.querySelector("#zf-time").value).toBe("18:00");
  expect(win2.document.querySelector("#zf-date").value).not.toBe(other);
  expect(completed(win2, "when")).toBe(true);
});

// Step 5 after a reload: the review keeps the Game line (name and start) that step 1 restored (the state the review reads).
test("review-after-reload-keeps-game-line: after a reload, step 5 shows the Game line with the occasion and the start", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid);
  await until(() => !!win.document.querySelector("#zf-date") && win.document.querySelector("#zf-date").value !== "");
  await until(() => completed(win, "when"));
  const F = win.ZFLOW;
  // open step 5 directly with steps 2 to 4 marked done, as the review needs (the other steps are not part of this test)
  F.state.done[2] = F.state.done[3] = F.state.done[4] = true; F.state.open = 5; F.draw();
  const read = String(win.document.getElementById("zf-read")?.textContent ?? "");
  expect(read).toContain("Office online party");
  expect(read).toMatch(/India time/);
  expect(read).toMatch(/18:00/);
});

// m-1 (audit P05-A6): a start in the past is not restored, and the page says why (the wording in releases.json and CHANGELOG 1.17.17).
test("past-start-shows-note: a start in the past restores no date, keeps the occasion name, and the page says so", async () => {
  const w = await world();
  const { eid } = await step1(w);
  const win = await open(w, "http://localhost/zc.html?flow=new&e=" + eid, (info) => ({ ...info, startMs: Date.now() - DAY }));
  await until(() => !!win.document.querySelector("#zf-past-note"));
  expect(win.document.querySelector("#zf-past-note").textContent).toMatch(/already passed/);
  expect(win.document.querySelector("#zf-date").value).toBe("");
  expect(snap(win).chips).toEqual(["Office online party"]);
});
