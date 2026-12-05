// 1.17.4 fix round 1 (audit housie-1174-A, 5 Dec 2026, AUDIT: FAIL on 6118309): one probe per finding. Each test here failed on 6118309 and passes after the fix.
// Owner rule (5 Dec 2026): a wrong or incomplete entry never saves silently and never shows a false "Completed"; the cross sits on THAT question, says what to fix,
// clears as soon as that answer changes (typing too), and the keyboard is put on the wrong control.
// FALSIFIED BY: an error with no question (F1, F2, F2b); a cross on the wrong question (F2, F4); a cross that stays after the answer changed (F2, F3, F6);
// a cross from another game (F5); focus lost after a failed Save (F7); duplicate ids (F8); "Others" with no name saved silently, or a game named "Other" losing its name (F9).
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(30_000);
const START = roundAt(T) + 1200; // one hour after T (3.30 pm India time on 1 Oct 2026)
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function organizer() {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  return { ...w, token: s.token as string, aiKey: s.aiKey as string, aiMessage: s.aiMessage as string };
}
type O = Awaited<ReturnType<typeof organizer>>;
const make = (o: O, id: string, over: Record<string, unknown> = {}) => o.api("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100, ...over }, o.aiKey);
const summary = async (o: O, id: string) => o.json(await o.api("GET", `/api/z/${id}/summary`, undefined, o.aiKey));
/** a page; `refuse` may answer a settings Save itself (status, error) instead of the server */
async function consolePage(o: O, eid: string, refuse?: () => { status: number; error: string } | null) {
  const p = await openPage(o.world, {
    url: "http://localhost/zc?e=" + eid, html: "zc.html", scripts: ["zgame.js", "control.js", "zc.js"],
    session: { "ctz-org": o.token, "ctz-aimsg": o.aiMessage, "ctz-email": "boss@acme.com" },
    afterLoad: (win: any, f: string) => {
      if (f === "zgame.js" && win.ZG && !win.ZG.PRIZE_HOUSES) win.ZG.PRIZE_HOUSES = PRIZE_HOUSES;
      if (f === "control.js" && refuse) { const real = win.fetch; win.fetch = async (input: any, init?: any) => { const u = new URL(String(input), "http://localhost"); const r = u.pathname.endsWith("/settings") && String(init?.method || "GET").toUpperCase() === "PATCH" ? refuse() : null; return r ? { ok: false, status: r.status, json: async () => ({ error: r.error }) } : real(input, init); }; }
    },
  });
  open.push(p); return p;
}
const ck = (path: string, v: string) => `[data-ck="${path}"][data-v="${v}"]`;
const openStep = (p: Page, n: number) => p.click(`.zc-dot[data-open="${n}"]`);
const setField = (p: Page, sel: string, v: string) => { const el = p.$(sel) as any; el.value = v; el.dispatchEvent(new p.win.Event("input", { bubbles: true })); };
const idle = async (p: Page) => { await new Promise((r) => setTimeout(r, 20)); await p.waitFor(() => !(p.win as any).__zc.saving); await new Promise((r) => setTimeout(r, 20)); };
const bad = (p: Page, k: string) => p.$(`.zc-qm-bad[data-qm="${k}"]`);
const anyBad = (p: Page) => p.$(".zc-qm-bad");
const focusId = (p: Page) => String((p.win.document.activeElement as any)?.id || "");
const focused = (p: Page) => p.win.document.activeElement as any;
const hiddenUp = (x: any) => !!(x && x.closest && x.closest("[hidden]"));
const ids = (p: Page) => (Array.from(p.win.document.querySelectorAll("[id]")) as any[]).map((e) => e.id);
const dateIn = (p: Page, days: number) => new Date((p.win as any).Date.now() + 5.5 * 3600000 + days * 86400000).toISOString().slice(0, 10);
async function fresh(id: string, over: Record<string, unknown> = {}) { const o = await organizer(); await make(o, id, over); const p = await consolePage(o, id); await p.waitFor((x) => /Hello/.test(x)); return { o, p }; }

describe("F1: every step 1-4 check marks its own question", () => {
  test("an empty typed date marks the day (focus in the date box); an empty typed time marks the time", async () => {
    const { p } = await fresh("R1-DAY");
    p.click(ck("occ", "Office online party")); p.click(ck("day", "other")); setField(p, "#f-dayo", "");
    p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "day"))).toBe(true); expect(p.$("#qbad-day")!.textContent).toMatch(/pick the day/i); expect(p.text()).toMatch(/1 to recheck/);
    expect(focusId(p)).toBe("f-dayo");
    p.click(ck("day", "2026-10-02")); p.click(ck("time", "other")); setField(p, "#f-timeo", "");
    expect(!!(bad(p, "day"))).toBe(false);
    p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "time"))).toBe(true); expect(p.$("#qbad-time")!.textContent).toMatch(/pick the time/i); expect(focusId(p)).toBe("f-timeo");
  });
  test("both missing (the state of 'Create a new game like this one') marks both: 2 to recheck", async () => {
    const { p } = await fresh("R1-BOTH");
    p.click(ck("occ", "Office online party")); p.click(ck("day", "other")); setField(p, "#f-dayo", ""); p.click(ck("time", "other")); setField(p, "#f-timeo", "");
    p.click('[data-save="1"]'); await idle(p);
    expect(p.text()).toContain("Pick the day and the time."); // the toast keeps the old words
    expect(!!(bad(p, "day"))).toBe(true); expect(!!(bad(p, "time"))).toBe(true); expect(p.text()).toMatch(/2 to recheck/);
  });
  test("step 4: an http link, a one-letter message and seconds out of range each mark that moment and focus its box", async () => {
    const { p } = await fresh("R1-MOM"); openStep(p, 4);
    p.click(ck("midN", "1")); p.click(ck("mid.0.k", "yt")); setField(p, "#f-mid-0-v", "http://www.youtube.com/watch?v=dQw4w9WgXcQ"); setField(p, "#f-mid-0-t", "Watch");
    p.click('[data-save="4"]'); await idle(p);
    expect(!!(bad(p, "mid.0"))).toBe(true); expect(p.$("#qbad-mid-0")!.textContent).toMatch(/https:\/\//); expect(focusId(p)).toBe("f-mid-0-v"); expect(p.text()).toMatch(/1 to recheck/);
    setField(p, "#f-mid-0-v", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"); expect(!!(bad(p, "mid.0"))).toBe(false); // typing the right link clears it at once
    setField(p, "#f-mid-0-t", "A"); p.click('[data-save="4"]'); await idle(p);
    expect(!!(bad(p, "mid.0"))).toBe(true); expect(p.$("#qbad-mid-0")!.textContent).toMatch(/at least 2 letters/); expect(focusId(p)).toBe("f-mid-0-t");
    setField(p, "#f-mid-0-t", "Watch"); setField(p, "#f-mid-0-s", "5"); p.click('[data-save="4"]'); await idle(p);
    expect(p.$("#qbad-mid-0")!.textContent).toMatch(/15 to 600 seconds/); expect(focusId(p)).toBe("f-mid-0-s");
  });
  test("step 4: openings over 120 seconds mark 'Before the game starts'; too many things during the game mark 'During the game'", async () => {
    const { p } = await fresh("R1-CNT", { tickets: 2 }); openStep(p, 4);
    p.click(ck("opN", "2")); setField(p, "#f-op-0-t", "Hello all"); setField(p, "#f-op-0-s", "90"); setField(p, "#f-op-1-t", "Welcome"); setField(p, "#f-op-1-s", "90");
    p.click('[data-save="4"]'); await idle(p);
    expect(!!(bad(p, "opN"))).toBe(true); expect(p.$("#qbad-opN")!.textContent).toMatch(/120 seconds/);
    setField(p, "#f-op-1-s", "30"); expect(!!(bad(p, "opN"))).toBe(false); // shortening a moment clears it
    const q = await fresh("R1-CNT2"); openStep(q.p, 4);
    q.p.click(ck("midN", "3")); setField(q.p, "#f-mid-0-t", "First"); setField(q.p, "#f-mid-1-t", "Second"); q.p.click("[data-luckyadd]"); setField(q.p, "#f-mid-2-t", "Third");
    q.p.click('[data-save="4"]'); await idle(q.p);
    expect(!!(bad(q.p, "midN"))).toBe(true); expect(q.p.$("#qbad-midN")!.textContent).toMatch(/You have 4/);
    q.p.click("[data-luckydel]"); expect(!!(bad(q.p, "midN"))).toBe(false);
  });
  test("a 400 refusal about an answer marks its question; a 500 stays a message only", async () => {
    const o = await organizer(); await make(o, "R1-SRV"); let mode = { status: 400, error: "Pick a start time in the future." };
    const p = await consolePage(o, "R1-SRV", () => mode); await p.waitFor((x) => /Hello/.test(x));
    p.click(ck("occ", "Office online party")); p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "time"))).toBe(true); expect(p.$("#qbad-time")!.textContent).toBe("Pick a start time in the future.");
    mode = { status: 500, error: "Something went wrong. Please try again in a minute." }; p.click(ck("time", "20:00")); p.click('[data-save="1"]'); await idle(p);
    expect(p.text()).toContain("Something went wrong"); expect(!!(anyBad(p))).toBe(false); expect(!!(p.$(".zc-qm-ok"))).toBe(false); // no false Completed either
  });
});

describe("F2 / F2b: the prizes and the paid size are marked where the person can see them", () => {
  test("no prize ticked marks 'Tick the prizes'; ticking one clears it; never on 'How many winners?'", async () => {
    const { p } = await fresh("R1-HS"); openStep(p, 3);
    const ticked = () => (Array.from(p.win.document.querySelectorAll("[data-hc]")) as any[]).filter((b) => b.checked);
    for (let i = 0; i < 12 && ticked().length; i++) { const b = ticked()[0]; b.checked = false; b.dispatchEvent(new p.win.Event("change", { bubbles: true })); }
    p.click('[data-save="3"]'); await idle(p);
    const m = bad(p, "hs"); expect(!!(m)).toBe(true); expect(!!(m.closest(".zc-lblrow").querySelector("#gl-hs"))).toBe(true); expect(p.$("#qbad-hs")!.textContent).toBe("Tick at least one prize.");
    expect(String(focused(p)?.dataset?.hc || "")).not.toBe(""); // the keyboard is on the first prize box
    const one = p.$("[data-hc]") as any; one.checked = true; one.dispatchEvent(new p.win.Event("change", { bubbles: true }));
    expect(!!(anyBad(p))).toBe(false); expect(p.text()).not.toMatch(/Tick at least one prize\./); expect(p.text()).not.toMatch(/to recheck/);
    for (let i = 0; i < 12 && ticked().length; i++) { const b = ticked()[0]; b.checked = false; b.dispatchEvent(new p.win.Event("change", { bubbles: true })); }
    p.click('[data-save="3"]'); await idle(p); expect(!!(bad(p, "hs"))).toBe(true);
    p.click(ck("bundle", "Classic")); expect(!!(anyBad(p))).toBe(false); // a bundle ticks prizes: the cross goes
  });
  test("a size above the paid pack marks 'How many people at most?' (visible) and focuses a visible control", async () => {
    const o = await organizer(); await make(o, "R1-PAID"); await o.api("POST", "/api/z/R1-PAID/publish", { email: "boss@acme.com", phone: "98765 43210" }, o.token);
    o.world.raw.prepare(`UPDATE engagement SET pack=100 WHERE id='R1-PAID'`).run();
    const p = await consolePage(o, "R1-PAID"); await p.waitFor((x) => x.includes("Your game at a glance")); openStep(p, 2);
    p.click(ck("cap", "500")); p.click('[data-save="2"]'); await idle(p);
    const m = bad(p, "cap"); expect(!!(m)).toBe(true); expect(hiddenUp(m)).toBe(false); expect(hiddenUp(p.$("#qbad-cap"))).toBe(false);
    expect(!!(m.closest(".zc-lblrow").querySelector("#gl-cap"))).toBe(true);
    const f = focused(p); expect(f && f !== p.win.document.body).toBe(true); expect(hiddenUp(f)).toBe(false); expect(f.dataset.ck).toBe("cap");
    p.click(ck("cap", "100")); expect(!!(anyBad(p))).toBe(false);
  });
});

describe("F3 / F4 / F6: dates and typed boxes", () => {
  test("a date too far marks the day; tapping the chosen 'Pick another date' again keeps it; typing a near date clears it at once", async () => {
    const { p } = await fresh("R1-FAR");
    p.click(ck("occ", "Office online party")); p.click(ck("day", "other")); setField(p, "#f-dayo", dateIn(p, 45)); p.click(ck("time", "20:00"));
    p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "day"))).toBe(true); expect(p.$("#qbad-day")!.textContent).toMatch(/30 days/); expect(focusId(p)).toBe("f-dayo");
    p.click(ck("day", "other")); expect(!!(bad(p, "day"))).toBe(true); // nothing changed
    (p.$("#f-dayo") as any).focus(); setField(p, "#f-dayo", dateIn(p, 3));
    expect(!!(bad(p, "day"))).toBe(false); expect(!!(p.$("#qbad-day"))).toBe(false); expect(p.text()).not.toMatch(/to recheck/); expect(focusId(p)).toBe("f-dayo");
  });
  test("a passed time today marks the time; typing a later own time clears it at once", async () => {
    const { p } = await fresh("R1-TIME");
    p.click(ck("occ", "Office online party")); p.click(ck("time", "other")); setField(p, "#f-timeo", "10:00");
    p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "time"))).toBe(true); expect(!!(bad(p, "day"))).toBe(false); expect(focusId(p)).toBe("f-timeo");
    setField(p, "#f-timeo", "20:00"); expect(!!(bad(p, "time"))).toBe(false); expect(!!(p.$("#qbad-time"))).toBe(false);
  });
  test("F4: a past DATE marks the day question, not the time", async () => {
    const { p } = await fresh("R1-PAST");
    p.click(ck("occ", "Office online party")); p.click(ck("day", "other")); setField(p, "#f-dayo", "2020-01-01"); p.click(ck("time", "other")); setField(p, "#f-timeo", "10:00");
    p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "day"))).toBe(true); expect(!!(bad(p, "time"))).toBe(false); expect(focusId(p)).toBe("f-dayo");
    expect(p.text()).toContain("Please choose a start time in the future"); // the toast is unchanged
  });
  test("F6: typing a right own number clears the cross at once and keeps the keyboard in the box", async () => {
    const { p } = await fresh("R1-CAP"); openStep(p, 2);
    p.click('[data-bool="capOther"]'); setField(p, "#f-cap", "0"); p.click('[data-save="2"]'); await idle(p);
    expect(!!(bad(p, "cap"))).toBe(true); expect(focusId(p)).toBe("f-cap");
    setField(p, "#f-cap", "180");
    expect(!!(anyBad(p))).toBe(false); expect(p.text()).not.toMatch(/to recheck/); expect(focusId(p)).toBe("f-cap"); expect((p.$("#f-cap") as any).value).toBe("180");
  });
});

describe("F5 / F7 / F8 / F9", () => {
  test("F7: after a failed Save the keyboard is on the occasion chips", async () => {
    const { p } = await fresh("R1-FOC");
    p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "occ"))).toBe(true); expect(focused(p)?.dataset?.ck).toBe("occ");
  });
  test("F5: a cross on game A does not follow the person into game B", async () => {
    const o = await organizer(); await make(o, "R1-GA"); await make(o, "R1-GB", { name: "Office online party" });
    const p = await consolePage(o, "R1-GA"); await p.waitFor((x) => /Hello/.test(x));
    p.click('[data-save="1"]'); await idle(p); expect(!!(bad(p, "occ"))).toBe(true);
    p.click("#back"); await p.waitFor(() => !!p.$('[data-open-game="R1-GB"]')); p.click('[data-open-game="R1-GB"]'); await p.waitFor(() => !!p.$("#sec1") && (p.win as any).__zc.fFor === "R1-GB");
    openStep(p, 1);
    expect(!!(anyBad(p))).toBe(false); expect(p.text()).not.toMatch(/to recheck/);
  });
  test("F8: each line under a question has its own id, once", async () => {
    const { p } = await fresh("R1-IDS", { tickets: 2 }); openStep(p, 4);
    p.click(ck("opN", "2")); setField(p, "#f-op-0-t", "A"); setField(p, "#f-op-1-t", "Hello");
    p.click('[data-save="4"]'); await idle(p);
    expect(p.win.document.querySelectorAll("#qbad-op-0").length).toBe(1);
    expect(p.win.document.querySelectorAll('.zc-qm-bad[data-qm="op.0"]').length).toBe(1);
    const all = ids(p); expect(all.length).toBe(new Set(all).size);
  });
  test("F9: 'Others' with no name is marked on the name (never saved silently); a game named exactly 'Other' keeps its name", async () => {
    const { o, p } = await fresh("R1-OTH");
    p.click(ck("occ", "Other")); p.click(ck("time", "20:00")); p.click('[data-save="1"]'); await idle(p);
    expect(!!(bad(p, "oname"))).toBe(true); expect(p.$("#qbad-oname")!.textContent).toBe("Please type a name for your game."); expect(focusId(p)).toBe("f-oname");
    expect(p.text()).not.toMatch(/Saved\./);
    setField(p, "#f-oname", "Diwali quiz"); expect(!!(bad(p, "oname"))).toBe(false);
    p.click('[data-save="1"]'); await idle(p); expect((await summary(o, "R1-OTH")).name).toBe("Diwali quiz");
    const q = await fresh("R1-OTHER", { name: "Other" });
    expect((q.p.$("#f-oname") as any).value).toBe("Other");
    q.p.click(ck("time", "20:00")); q.p.click('[data-save="1"]'); await idle(q.p);
    expect((await summary(q.o, "R1-OTHER")).name).toBe("Other");
  });
});

// fix round 3 (audit housie-1174-C, C5): the day chips and "Pick the date" are one question, so a saved own date shows ONE Completed, on the question.
describe("C5: one Completed per question", () => {
  test("a saved date from Pick another date shows Completed once on the day question (it failed on 00ba211: twice)", async () => {
    const { p } = await fresh("R3-ONEOK");
    p.click(ck("occ", "Office online party")); p.click(ck("day", "other")); setField(p, "#f-dayo", dateIn(p, 20)); // past the day chips, so "Pick the date" stays open p.click(ck("time", "20:00"));
    p.click('[data-save="1"]'); await idle(p);
    expect(!!(anyBad(p))).toBe(false);
    openStep(p, 1); await idle(p);
    expect(!!p.$("#f-dayo")).toBe(true);
    expect(p.win.document.querySelectorAll('.zc-qm-ok[data-qm="day"]').length).toBe(1);
    expect(p.win.document.querySelectorAll('.zc-qm-ok[data-qm="time"]').length).toBe(1);
    expect(p.win.document.querySelectorAll('.zc-qm-ok[data-qm="occ"]').length).toBe(1);
  });
});