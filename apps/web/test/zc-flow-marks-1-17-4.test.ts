// 1.17.4 fix round 1 (audit housie-1174-A F3b, F11, F6, F7, pack ownership, dark mode): the new flow's step 1 marks. Each test failed on 6118309 and passes after.
// Owner rule (5 Dec 2026): "Completed" only for an answer that was saved and is unchanged; "Please recheck" + one line only after a Save found it wrong;
// the cross goes as soon as that answer changes (typing too); the step heading says how many to recheck; the keyboard goes to the wrong control.
// FALSIFIED BY: Completed before Save, after a refused Save, or after a change; no heading count; the name cross staying while typing; no focus; the occasion list
// living in the shared pack instead of Housie's own zc-flow-game.js; a dark-mode line below 4.5:1.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

const PUB = join(import.meta.dir, "../public");
const read = (f: string) => readFileSync(join(PUB, f), "utf8");
let reply: { status: number; error?: string } = { status: 200 };
function page(files = ["zc-flow-game.js", "pack/zc-flow.js"]) {
  const src = files.map(read).join("\n");
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt: (ms: number) => Math.floor(ms / 3000) };
  const fakeFetch = async () => ({ ok: reply.status < 300, status: reply.status, json: async () => (reply.status < 300 ? { ok: true } : { error: reply.error }) });
  new Function("window", "document", "location", "fetch", src)(win, win.document, win.location, fakeFetch);
  return win;
}
const soon = () => new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
const wait = () => new Promise((r) => setTimeout(r, 30));
const set = (win: any, id: string, v: string) => { const n = win.document.getElementById(id); n.value = v; n.dispatchEvent(new win.Event("change")); };
const ok = (win: any, k: string) => win.document.querySelector(`.zc-qm-ok[data-qm="${k}"]`);
const bad = (win: any, k: string) => win.document.querySelector(`.zc-qm-bad[data-qm="${k}"]`);
const save = async (win: any) => { win.document.getElementById("zf-save1").click(); await wait(); };
const pickAll = (win: any) => { (win.document.querySelector('[data-occ="Office online party"]') as any).click(); set(win, "zf-date", soon()); set(win, "zf-time", "18:00"); };

test("F3b: nothing says Completed before a Save, even with every answer picked", async () => {
  reply = { status: 200 }; const win = page();
  pickAll(win);
  expect(!!(ok(win, "occ"))).toBe(false); expect(!!(ok(win, "when"))).toBe(false);
  await save(win); win.document.querySelector('[data-step="1"]').click();
  expect(!!(ok(win, "occ"))).toBe(true); expect(!!(ok(win, "when"))).toBe(true); // saved and unchanged
  (win.document.querySelector('[data-occ="Vendor online meet"]') as any).click();
  expect(!!(ok(win, "occ"))).toBe(false); expect(!!(ok(win, "when"))).toBe(true); // changed after the save, not saved again
});

test("F3b: a refused Save (400 or 500) never shows Completed; a 400 about the start marks the day-and-time question", async () => {
  const win = page();
  await save(win); expect(!!(bad(win, "occ"))).toBe(true); // a cross first
  pickAll(win);
  reply = { status: 500, error: "Something went wrong. Please try again in a minute." }; await save(win);
  expect(!!(ok(win, "occ"))).toBe(false); expect(!!(ok(win, "when"))).toBe(false); expect(!!(win.document.querySelector(".zc-qm-bad"))).toBe(false);
  expect(win.document.getElementById("zf-msg1").textContent).toContain("Something went wrong");
  reply = { status: 400, error: "Pick a start time in the future." }; await save(win);
  expect(!!(bad(win, "when"))).toBe(true); expect(win.document.getElementById("qbad-when").textContent).toBe("Pick a start time in the future."); expect(!!(ok(win, "occ"))).toBe(false);
  reply = { status: 200 };
});

test("F11 / F7: the heading says how many to recheck, and the keyboard goes to the wrong question", async () => {
  reply = { status: 200 }; const win = page();
  await save(win);
  expect(win.document.getElementById("zf-h1").textContent).toMatch(/2 to recheck/);
  expect(!!(win.document.activeElement.getAttribute("data-occ"))).toBe(true);
  (win.document.querySelector('[data-occ="Office online party"]') as any).click();
  expect(win.document.getElementById("zf-h1").textContent).toMatch(/1 to recheck/);
});

test("F6: typing the game's name clears the cross at once, keeping the keyboard and the cursor in the box", async () => {
  reply = { status: 200 }; const win = page();
  (win.document.querySelector('[data-occ="Other"]') as any).click(); set(win, "zf-date", soon()); set(win, "zf-time", "18:00");
  await save(win);
  expect(!!(bad(win, "occ"))).toBe(true); expect(win.document.getElementById("qbad-occ").textContent).toBe("Please type a name for your game.");
  expect(win.document.activeElement.id).toBe("zf-oname");
  const n = win.document.getElementById("zf-oname"); n.value = "D"; n.setSelectionRange(1, 1); n.dispatchEvent(new win.Event("input"));
  expect(!!(bad(win, "occ"))).toBe(false); expect(!!(win.document.getElementById("qbad-occ"))).toBe(false); expect(win.document.getElementById("zf-h1").textContent).not.toMatch(/recheck/);
  expect(win.document.activeElement.id).toBe("zf-oname"); expect(win.document.activeElement.value).toBe("D"); expect(win.document.activeElement.selectionStart).toBe(1);
});

// fix round 2 (audit housie-1174-B I3): more than 30 days ahead is fixed in the day box, so the keyboard goes there, not to the time.
test("I3: a day more than 30 days ahead puts the keyboard in the day box", async () => {
  reply = { status: 200 }; const win = page();
  (win.document.querySelector('[data-occ="Office online party"]') as any).click();
  set(win, "zf-date", new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10)); set(win, "zf-time", "18:00");
  await save(win);
  expect(!!(bad(win, "when"))).toBe(true); expect(win.document.getElementById("qbad-when").textContent).toMatch(/30 days/);
  expect(win.document.activeElement.id).toBe("zf-date");
});

test("the occasion list is Housie's own (zc-flow-game.js), not written into the shared pack", () => {
  const housie = page().document; const shared = page(["pack/zc-flow.js"]).document;
  const labels = (d: any) => Array.from(d.querySelectorAll("[data-occ]")).map((b: any) => b.textContent.trim());
  expect(labels(housie)).toEqual(["Employee online meet", "Employee and their family online party", "Vendor online meet", "Customer online party", "Office online party", "New Year online party", "Others (you can name it)"]);
  expect(housie.querySelectorAll("[data-occ].on").length).toBe(0); // nothing picked
  expect(labels(shared)).not.toContain("Employee online meet"); // the pack alone keeps the console's list
  expect(read("zc-flow-game.js")).toMatch(/occasions:\s*\[/);
});

test("dark mode: the maroon line under a question has a light tint (contrast at least 4.5:1 on the dark step)", () => {
  const css = read("pack/zc-flow.css");
  const m = css.match(/@media \(prefers-color-scheme: dark\)\s*\{[^{}]*\.zc-qbad\s*\{\s*color:\s*(#[0-9a-fA-F]{6})/);
  expect(!!(m)).toBe(true);
  const L = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
  const ratio = (a: string, b: string) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  expect(ratio(m![1]!, "#101a30")).toBeGreaterThanOrEqual(4.5); // .zf-sec background in dark mode
});

test("1.17.49: the waiting list swipes sideways on a phone, so Let in and Not now can be reached", () => {
  expect(read("pack/zc-flow.css")).toContain("#zf-waitsec .zf-tablewrap { overflow-x: auto; }");
});
