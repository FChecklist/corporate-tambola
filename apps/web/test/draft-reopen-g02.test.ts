// G-02: a saved draft, reopened on the new organizer screens, shows what was saved (never blanks or defaults), and unsaved answers survive a refresh in the same tab.
import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { PRIZES_FROM_MS } from "../../edge/src/approvals";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";

setDefaultTimeout(60_000);
const SCRIPTS = ["zc-mode.js", "consent.js", "zgame.js", "control.js", "zc.js", "zc-flow-game.js", "pack/zc-flow.js", "zc-flow-roles.js", "zc-flow-tambola.js", "prize-planner.js", "zc-flow-prizes.js"];
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => boolean, ms = 8000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await wait(40); };

test("a saved draft opens with its saved answers, and saving step 2 without an edit changes nothing", async () => {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  const eid = "EG02001", start = roundAt(T) + 1200;
  expect((await w.api("POST", "/api/z", { id: eid, name: "Founders evening", startRound: start, callSeconds: 12, cap: 10, verify: "id" }, s.token)).status).toBe(200);
  const rewards = [{ pattern: "top", scope: "ticket", ordinal: 1, text: "Gift hamper" }, { pattern: "full", scope: "ticket", ordinal: 1, text: "Smart watch" }];
  expect((await w.api("PATCH", `/api/z/${eid}/settings`, { cap: 250, verify: "id", invites: { on: true, per: 3, cats: ["family"] }, rewards }, s.token)).status).toBe(200);
  const info = async () => w.json(await w.api("GET", `/api/z/${eid}/info`, undefined, s.token));
  const before = await info();
  const p = await openPage(w.world as any, { url: `http://localhost/zc.html?flow=new&e=${eid}`, html: "zc.html", scripts: SCRIPTS, session: { "ctz-org": s.token } });
  open.push(p);
  const F = p.win.ZFLOW;
  await until(() => F.state.loading === false);
  expect(F.form.occ).toBe("Other");
  expect(F.form.oname).toBe("Founders evening");
  expect(F.form.date).toMatch(/^\d{4}-\d\d-\d\d$/);
  expect(F.form.time).toMatch(/^\d\d:\d\d$/);
  expect(F.who).toMatchObject({ card: "family", upTo: 250, per: 3 });
  expect(F.prizes.sel.top).toMatchObject({ on: true, gift: "Gift hamper" });
  expect(F.prizes.sel.full).toMatchObject({ on: true, gift: "Smart watch" });
  expect(F.state.done[1] && F.state.done[2]).toBe(true);
  F.state.open = 2; F.draw();
  await until(() => !!p.win.document.getElementById("zf-save2"));
  p.win.document.getElementById("zf-save2").click();
  await until(() => F.state.open !== 2);
  const after = await info();
  for (const k of ["name", "startMs", "cap", "invites", "rewards"]) expect(after[k]).toEqual(before[k]);
  // an answer not yet saved is kept in the tab
  F.who.per = 5; p.win.dispatchEvent(new p.win.Event("pagehide"));
  expect(JSON.parse(p.win.sessionStorage.getItem("zf-keep-" + eid)).changed.per).toEqual([3, 5]);
});

// The fault of 1.17.46: the tab kept EVERY answer and laid it over the saved game, so an old tab overwrote a newer save made elsewhere.
const setUp = async (eid: string, now = T) => {
  const w = newWorld();
  w.world.now = now;
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  expect((await w.api("POST", "/api/z", { id: eid, name: "Founders evening", startRound: roundAt(now) + 1200, callSeconds: 12, cap: 10, verify: "id" }, s.token)).status).toBe(200);
  const patch = (body: unknown) => w.api("PATCH", `/api/z/${eid}/settings`, body, s.token);
  const tab = async (kept?: Record<string, string>, afterLoad?: (win: any, file: string) => void) => {
    const p = await openPage(w.world as any, { url: `http://localhost/zc.html?flow=new&e=${eid}`, html: "zc.html", scripts: SCRIPTS, session: { "ctz-org": s.token, ...(kept || {}) }, afterLoad });
    open.push(p);
    return p;
  };
  return { w, s, patch, tab };
};
const leave = (p: Page) => { p.win.dispatchEvent(new p.win.Event("pagehide")); return { ["zf-keep-" + p.win.ZFLOW.state.eid]: p.win.sessionStorage.getItem("zf-keep-" + p.win.ZFLOW.state.eid) as string }; };

test("an old copy in a tab does not overwrite a newer saved answer; an unsaved answer is still kept", async () => {
  const { patch, tab } = await setUp("EG02002");
  expect((await patch({ cap: 250 })).status).toBe(200);
  const a = await tab();
  await until(() => a.win.ZFLOW.state.loading === false);
  a.win.ZFLOW.who.per = 7; // typed, not saved
  const kept = leave(a);
  expect((await patch({ cap: 500 })).status).toBe(200); // saved elsewhere
  const b = await tab(kept);
  await until(() => b.win.ZFLOW.state.loading === false);
  expect(b.win.ZFLOW.who.upTo).toBe(500);
  expect(b.win.ZFLOW.who.per).toBe(7);
});

test("an answer changed in the tab AND elsewhere shows the saved one; a copy of the old kind is not used", async () => {
  const { patch, tab } = await setUp("EG02003");
  expect((await patch({ cap: 250 })).status).toBe(200);
  const a = await tab();
  await until(() => a.win.ZFLOW.state.loading === false);
  a.win.ZFLOW.who.upTo = 100;
  const kept = leave(a);
  expect((await patch({ cap: 500 })).status).toBe(200);
  for (const copy of [kept, { "zf-keep-EG02003": JSON.stringify({ who: { card: "people", upTo: 250, per: 4 } }) }]) {
    const b = await tab(copy);
    await until(() => b.win.ZFLOW.state.loading === false);
    expect(b.win.ZFLOW.who.upTo).toBe(500);
  }
});

test("a retry after a failed load keeps what was typed and fills the rest from the saved game", async () => {
  const { patch, tab } = await setUp("EG02004");
  expect((await patch({ cap: 250 })).status).toBe(200);
  let fail = true;
  const p = await tab(undefined, (win, f) => {
    if (f !== "consent.js") return;
    const real = win.fetch;
    win.fetch = (u: any, init?: any) => (fail && String(u).endsWith("/info") ? Promise.reject(new Error("offline")) : real(u, init));
  });
  const F = p.win.ZFLOW;
  await until(() => !!F.state.loadError);
  expect(F.state.loadError).toBeTruthy();
  F.form.occ = "Other"; F.form.oname = "Typed while offline";
  fail = false;
  await until(() => !F.state.loadError && F.state.loading === false, 15_000);
  if (F.state.loadError) { p.win.document.getElementById("zf-reload").click(); await until(() => !F.state.loadError); }
  expect(F.form.oname).toBe("Typed while offline");
  expect(F.who.upTo).toBe(250);
  expect(F.form.date).toMatch(/^\d{4}-\d\d-\d\d$/);
});

test("a saved prize plan comes back after a reload with its budget and gift, and only to the organizer side", async () => {
  const { w, s, patch, tab } = await setUp("EG02005", PRIZES_FROM_MS + 86_400_000); // the prize planner is for games made from this moment
  expect((await patch({ cap: 250 })).status).toBe(200);
  const a = await tab();
  await until(() => a.win.ZFLOW.state.loading === false);
  const step3 = async (p: Page) => { p.win.ZFLOW.state.open = 3; p.win.ZFLOW.draw(); await until(() => !!p.$("#zp-budget")); };
  const type = (p: Page, el: any, value: string) => { el.value = value; el.dispatchEvent(new p.win.Event("input", { bubbles: true })); };
  await step3(a);
  type(a, a.$("#zp-budget"), "5000");
  const gift = (p: Page) => p.$('#zp-table input[aria-label^="Gift name for"]') as any;
  type(a, gift(a), "Coffee mug");
  a.click("#zp-save");
  await until(() => a.win.ZFLOW.state.open !== 3);
  expect(a.win.ZFLOW.state.done[3]).toBe(true);
  const b = await tab();
  await until(() => b.win.ZFLOW.state.loading === false);
  await step3(b);
  expect((b.$("#zp-budget") as any).value).toBe("5000");
  expect(gift(b).value).toBe("Coffee mug");
  b.click("#zp-save"); // saving again without an edit keeps the gift
  await until(() => b.win.ZFLOW.state.open !== 3);
  const mine = await w.json(await w.api("GET", "/api/z/EG02005/info", undefined, s.token));
  expect(mine.prizePlan.budget).toBe(5000);
  expect(mine.prizePlan.prizes[0].gift).toBe("Coffee mug");
  expect((await w.api("POST", "/api/z/EG02005/publish", { email: "boss@acme.com", phone: "9876543210" }, s.token)).status).toBe(200);
  const open_ = await w.api("GET", "/api/z/EG02005/info");
  expect(open_.status).toBe(200);
  const text = await open_.text();
  expect(text).not.toContain("prizePlan");
  expect(text).not.toContain("Coffee mug");
});
