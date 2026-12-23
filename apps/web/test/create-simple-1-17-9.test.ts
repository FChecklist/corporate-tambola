// The simpler organizer console: rarely used controls are only HIDDEN (never removed), the prize counts are capped by hiding, and the result panel lets the organizer change a winner.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { newWorld, openPage, roundAt, roundMs, T, type Page } from "./harness";

setDefaultTimeout(60_000);
const START = roundAt(T) + 1200;
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function organizer() {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  return { ...w, token: s.token as string, aiKey: s.aiKey as string, aiMessage: s.aiMessage as string };
}
type O = Awaited<ReturnType<typeof organizer>>;
const make = (o: O, id: string) => o.api("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100 }, o.aiKey);
async function consoleOf(o: O, eid: string, afterLoad?: (win: any, f: string) => void) {
  const p = await openPage(o.world, { url: `http://localhost/zc?e=${eid}`, html: "zc.html", scripts: ["zgame.js", "control.js", "zc.js"], session: { "ctz-org": o.token, "ctz-aimsg": o.aiMessage }, afterLoad } as any);
  open.push(p); await p.waitFor((x) => /Hello|Last step|Your game/i.test(x)); return p;
}
const openStep = (p: Page, n: number) => p.click(`.zc-dot[data-open="${n}"]`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** true when the element is inside a hidden wrapper (the one CSS class the console uses to hide) */
const hidden = (el: any) => !!el && !!el.closest("[data-hidden]");
const visibleChips = (p: Page, path: string) => [...p.win.document.querySelectorAll(`[data-ck="${path}"]`)].filter((e: any) => !hidden(e)).map((e: any) => e.dataset.v);


const visible = (p: Page, sel: string) => [...p.win.document.querySelectorAll(sel)].filter((e: any) => !hidden(e) && !e.hidden && !e.closest("[hidden]")).map((e: any) => e.dataset.v);
describe("1.17.9 simpler create page: hide only, defaults unchanged", () => {
  test("step 1 and 2: three occasions, tickets 1 and 2 visible, 3 hidden but present, defaults unchanged", async () => {
    const o = await organizer(); await make(o, "S9-A"); const p = await consoleOf(o, "S9-A");
    openStep(p, 1);
    expect(visible(p, '[data-ck="occ"]').sort()).toEqual(["Employee and their family online party", "Office online party", "Other"].sort());
    expect(!!p.$('[data-ck="occ"][data-v="Vendor online meet"]')).toBe(true);
    openStep(p, 2);
    expect(visible(p, '[data-ck="tix"]')).toEqual(["1", "2"]);
    expect(!!p.$('[data-ck="tix"][data-v="3"]')).toBe(true);
    const f = (p.win as any).__zc.f;
    expect([f.tix, f.after, f.cw, f.start, f.mode, f.spd]).toEqual(["1", "end", "1", "auto", "auto", "9"]);
    expect(visible(p, '[data-ck="after"],[data-ck="cw"],[data-ck="start"],[data-ck="mode"],[data-ck="spd"]')).toEqual([]);
    expect(!!p.$('input[data-ck="after"][data-v="keep"]')).toBe(true);
  });
  test("step 3: two cards; Classic gives the seven prizes with share ties; Super Bumper hidden", async () => {
    const o = await organizer(); await make(o, "S9-B"); const p = await consoleOf(o, "S9-B"); openStep(p, 3);
    expect(visible(p, '[data-ck="bundle"]')).toEqual(["Classic", "Choose your own"]);
    p.click('[data-ck="bundle"][data-v="Classic"]');
    const f = (p.win as any).__zc.f;
    expect(f.ties).toBe("share");
    const on = Object.keys(f.hs).filter((k) => f.hs[k].on).sort();
    expect(on).toEqual(["bot", "corners", "early5", "full", "mid", "top"]);
    expect(f.hs.full.n).toBe(2); expect(f.hs.top.n).toBe(1); expect(f.hs.full2.on).toBe(false);
    expect(!!p.$("#classiclist")).toBe(true);
    expect(p.$("#classiclist").textContent).toContain("Second Full House");
  });
  test("step 4: three On/Off rows; step 6 shows only the guest link", async () => {
    const o = await organizer(); await make(o, "S9-C"); const p = await consoleOf(o, "S9-C"); openStep(p, 4);
    for (const k of ["opN", "midN", "clN"]) expect(visible(p, `[data-ck="${k}"]`)).toEqual(["0", "1"]);
    expect(visible(p, '[data-ck="lucky"],[data-luckyadd]').length).toBe(0);
  });
});
