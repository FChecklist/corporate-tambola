// G-02: a saved draft, reopened on the new organizer screens, shows what was saved (never blanks or defaults), and unsaved answers survive a refresh in the same tab.
import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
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
  expect(JSON.parse(p.win.sessionStorage.getItem("zf-keep-" + eid)).who.per).toBe(5);
});
