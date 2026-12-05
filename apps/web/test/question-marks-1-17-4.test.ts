// 1.17.4 (owner, 5 Dec 2026): every organizer question shows a dark blue "Completed" once saved, or a maroon "Please recheck"
// with one line saying what to fix after a Save found it wrong. No cross before the person tried; a cross clears when the answer changes.
// FALSIFIED BY: no mark after a wrong Save; a cross shown before Save; a cross that stays after the answer changes; no Completed after a good Save.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(30_000);
const START = roundAt(T) + 1200;
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function organizer() {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  return { ...w, token: s.token as string, aiKey: s.aiKey as string, aiMessage: s.aiMessage as string };
}
type O = Awaited<ReturnType<typeof organizer>>;
const make = (o: O, id: string, over: Record<string, unknown> = {}) => o.api("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100, ...over }, o.aiKey);
const withHouses = (win: any, f: string) => { if (f === "zgame.js" && win.ZG && !win.ZG.PRIZE_HOUSES) win.ZG.PRIZE_HOUSES = PRIZE_HOUSES; };
async function consolePage(o: O, eid: string) {
  const p = await openPage(o.world, { url: "http://localhost/zc?e=" + eid, html: "zc.html", scripts: ["zgame.js", "control.js", "zc.js"], session: { "ctz-org": o.token, "ctz-aimsg": o.aiMessage, "ctz-email": "boss@acme.com" }, afterLoad: withHouses });
  open.push(p); return p;
}
const setField = (p: Page, sel: string, v: string) => { const el = p.$(sel) as any; el.value = v; el.dispatchEvent(new p.win.Event("input", { bubbles: true })); };
const until = async (pred: () => boolean, ms = 6000) => { const t0 = Date.now(); while (!pred()) { if (Date.now() - t0 > ms) throw new Error("timed out"); await new Promise((r) => setTimeout(r, 30)); } };
const bad = (p: Page, k: string) => p.$(`.zc-qm-bad[data-qm="${k}"]`);
const ok = (p: Page, k: string) => p.$(`.zc-qm-ok[data-qm="${k}"]`);

describe("1.17.4 question marks on the organizer page", () => {
  test("step 1: no mark before Save; a missed occasion gets Please recheck with its line and the heading count; choosing clears it; a good Save shows Completed", async () => {
    const o = await organizer(); await make(o, "QM-ONE");
    const p = await consolePage(o, "QM-ONE"); await p.waitFor((x) => /Hello/.test(x));
    expect(p.$(".zc-qm-bad")).toBeNull(); expect(p.$(".zc-qm-ok")).toBeNull(); // nothing is marked before the person tries
    expect(p.$('[data-ck="occ"].on')).toBeNull(); // nothing is picked for a new game
    p.click('[data-save="1"]');
    await until(() => !!bad(p, "occ"));
    expect(bad(p, "occ")!.textContent).toContain("Please recheck");
    expect(p.$("#qbad-occ")!.textContent).toBe("Please choose the occasion.");
    expect(p.text()).toMatch(/1 to recheck/);
    p.click('[data-ck="occ"][data-v="Customer online party"]');
    await until(() => !bad(p, "occ"));
    expect(p.$("#qbad-occ")).toBeNull(); expect(p.text()).not.toMatch(/to recheck/);
    const d = new Date((p.win as any).Date.now() + 5.5 * 3600000 + 3 * 86400000);
    p.click('[data-ck="day"][data-v="other"]'); setField(p, "#f-dayo", d.toISOString().slice(0, 10)); p.click('[data-ck="time"][data-v="other"]'); setField(p, "#f-timeo", "18:30");
    p.click('[data-save="1"]'); await p.waitFor((x) => /Saved\./.test(x));
    await until(() => !!(p.win as any).__zc && !(p.win as any).__zc.saving);
    p.click('.zc-dot[data-open="1"]');
    await until(() => !!ok(p, "occ"));
    expect(ok(p, "occ")!.textContent).toContain("Completed");
    expect(p.$(".zc-qm-bad")).toBeNull();
    expect((await o.json(await o.api("GET", "/api/z/QM-ONE/summary", undefined, o.aiKey))).name).toBe("Customer online party");
  });

  test("a past date is marked on the day question, not the occasion or the time (fix round 1, F4)", async () => {
    const o = await organizer(); await make(o, "QM-PAST");
    const p = await consolePage(o, "QM-PAST"); await p.waitFor((x) => /Hello/.test(x));
    p.click('[data-ck="occ"][data-v="Office online party"]');
    p.click('[data-ck="day"][data-v="other"]'); setField(p, "#f-dayo", "2020-01-01"); p.click('[data-ck="time"][data-v="other"]'); setField(p, "#f-timeo", "10:00");
    p.click('[data-save="1"]');
    await until(() => !!bad(p, "day"));
    expect(!!bad(p, "occ")).toBe(false); expect(!!bad(p, "time")).toBe(false);
    expect(p.$("#qbad-day")!.textContent!.length).toBeGreaterThan(5);
  });
});
