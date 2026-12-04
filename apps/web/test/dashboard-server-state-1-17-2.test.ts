// 1.17.2 (F3): on the new organizer screen (?flow=new) the Game ID bar said "Saved as a draft. Nobody can join yet", the Game dashboard step stayed shut ("Opens after you publish") and a reload showed the
// first-step wizard again, although the server had the game published and paid. The screen now reads published and paid from the server, again if an answer is lost or refused, after Publish and on reload.
// FALSIFIED BY: the one-shot read of the pack being the only read again; the Publish handler no longer asking the server; paid read from anywhere but the server's `unpaid`.
import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";

setDefaultTimeout(60_000);
const SCRIPTS = ["zc-mode.js", "consent.js", "zgame.js", "control.js", "zc.js", "zc-flow-game.js", "pack/zc-flow.js", "zc-flow-roles.js", "zc-flow-tambola.js", "prize-planner.js", "zc-flow-prizes.js"]; // zc.html's own order
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => boolean, ms = 8000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await wait(40); };
const DRAFT_WORDS = "Saved as a draft";

/** A game made the way the new screens make it (an ID game), published; `paid` makes it a bought size. */
async function game(eid: string, o: { publish: boolean; paid: boolean }) {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  expect((await w.api("POST", "/api/z", { id: eid, name: "Diwali party", startRound: roundAt(T) + 1200, callSeconds: 12, cap: 10, verify: "id" }, s.token)).status).toBe(200);
  expect((await w.api("PATCH", `/api/z/${eid}/settings`, { cap: 100 }, s.token)).status).toBe(200);
  if (o.publish) expect((await w.api("POST", `/api/z/${eid}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, s.token)).status).toBe(200);
  if (o.paid) w.world.raw.prepare("UPDATE engagement SET pack=100 WHERE id=?").run(eid);
  return { w, token: s.token as string };
}
/** The page talks to the real Worker, except what `net` changes: a number of refused info answers, and a Publish whose answer never arrives (the server still did it). */
async function page(x: Awaited<ReturnType<typeof game>>, eid: string, net: { failInfo?: number; loseInfoFrom?: number; lostPublish?: boolean } = {}) {
  const st = { failInfo: net.failInfo ?? 0, calls: 0 };
  const p = await openPage(x.w.world as any, { url: `http://localhost/zc.html?flow=new&e=${eid}`, html: "zc.html", scripts: SCRIPTS, session: { "ctz-org": x.token },
    afterLoad: (win: any, f: string) => {
      if (f !== "keep.js") return;
      win.ZFLOW_SYNC_DELAYS = [20, 20, 20, 20, 20]; // the waits between tries, short for the test
      const real = win.fetch;
      win.fetch = async (u: any, i: any) => {
        const url = String(u), method = String(i?.method || "GET");
        if (method === "GET" && url.endsWith(`/api/z/${eid}/info`)) { st.calls++; if (st.failInfo > 0) { st.failInfo--; return { ok: false, status: 503, json: async () => ({ error: "busy" }) } as any; } }
        if (net.lostPublish && method === "POST" && url.endsWith(`/api/z/${eid}/publish`)) { await real(u, i); throw new TypeError("network lost"); }
        return real(u, i);
      };
    } });
  open.push(p);
  return { p, st, F: p.win.ZFLOW, d: p.win.document };
}
const dashOpen = (c: Awaited<ReturnType<typeof page>>) => c.F.state.view === "dash" && !c.d.getElementById("zf-dash").hasAttribute("disabled");

test("reload of a published and paid game: two refused answers do not leave the draft wizard; the dashboard opens and says Published and paid", async () => {
  const x = await game("ESRV001", { publish: true, paid: true });
  const c = await page(x, "ESRV001", { failInfo: 2 });
  await until(() => dashOpen(c), 6000);
  expect(dashOpen(c)).toBe(true);
  expect(c.p.text()).toContain("Published and paid");
  expect(c.p.text()).not.toContain(DRAFT_WORDS);
});

test("reload of a published game that is not paid yet says so, from the server's own answer", async () => {
  const x = await game("ESRV002", { publish: true, paid: false });
  const c = await page(x, "ESRV002", { failInfo: 3 });
  await until(() => dashOpen(c), 6000);
  expect(dashOpen(c)).toBe(true);
  expect(c.p.text()).toContain("Published, payment pending");
  expect(c.F.state.info.paid).toBe(false);
});

test("a game that really is a draft stays on the wizard and says draft", async () => {
  const x = await game("ESRV003", { publish: false, paid: false });
  const c = await page(x, "ESRV003");
  await wait(1800);
  expect(c.F.state.view).not.toBe("dash");
  expect(c.d.getElementById("zf-dash").hasAttribute("disabled")).toBe(true);
  expect(c.p.text()).toContain("Game ID ESRV003 Draft");
});

/** The organizer is on step 5 with their contact filled in; the harness ticks the Terms boxes. */
async function atStep5(c: Awaited<ReturnType<typeof page>>) {
  const F = c.F, s = F.state;
  for (const n of [1, 2, 3, 4]) s.done[n] = true; s.open = 5; s.view = "steps"; F.draw();
  const type = (id: string, v: string) => { const n = c.d.getElementById(id); n.value = v; n.dispatchEvent(new c.p.win.Event("input")); };
  type("zf-pemail", "boss@acme.com"); type("zf-pphone", "98765 43210");
  await until(() => !c.d.getElementById("zf-publish").disabled, 3000);
}

test("Publish whose answer is lost on the way: the server has published, so the screen opens the dashboard by itself", async () => {
  const x = await game("ESRV004", { publish: false, paid: false });
  const c = await page(x, "ESRV004", { lostPublish: true });
  await wait(1600); // the reload read has come and gone: the game was a draft then
  await atStep5(c);
  c.d.getElementById("zf-publish").click();
  await until(() => dashOpen(c), 8000);
  expect(x.w.world.raw.prepare("SELECT 1 AS x FROM kv WHERE k=?").get("pub/ESRV004")).toBeTruthy(); // the server did publish
  expect(dashOpen(c)).toBe(true);
  expect(c.p.text()).toContain("Published, payment pending");
  expect(c.p.text()).not.toContain(DRAFT_WORDS);
});

test("Publish on a game that has been paid for meanwhile: the dashboard says Published and paid, even when the first reads after Publish are refused", async () => {
  const x = await game("ESRV005", { publish: false, paid: false });
  const c = await page(x, "ESRV005");
  await wait(1600); // the reload read has come and gone: the game was a draft then
  await atStep5(c);
  x.w.world.raw.prepare("UPDATE engagement SET pack=100 WHERE id=?").run("ESRV005"); // it is paid for (the console, or a Host) while the organizer is on this screen
  c.st.failInfo = 2; // the reads that follow Publish are refused twice
  c.d.getElementById("zf-publish").click();
  await until(() => dashOpen(c) && c.p.text().includes("Published and paid"), 8000);
  expect(dashOpen(c)).toBe(true);
  expect(c.p.text()).toContain("Published and paid");
  expect(c.p.text()).not.toContain(DRAFT_WORDS);
});
