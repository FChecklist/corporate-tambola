// 1.17.2 (F4): the new organizer screen (?flow=new, Step 4) offered six swatches, four of which the server refused ("Pick one of the brand colours from the list.").
// Now the screen reads the ONE server list (BRAND_COLORS, through the public manifest) and the two can never differ.
// FALSIFIED BY: the swatches coming from the pack's own list again; the manifest not carrying the list; the fallback offering a colour the server refuses.
import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { BRAND_COLORS, validateCfg } from "../../../packages/beacon/src/config";

setDefaultTimeout(60_000);
const SCRIPTS = ["zc-mode.js", "consent.js", "zgame.js", "control.js", "zc.js", "zc-flow-game.js", "pack/zc-flow.js", "zc-flow-roles.js", "zc-flow-tambola.js"]; // zc.html's own order
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });
const until = async (f: () => boolean, ms = 6000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 30)); };

async function step4(opts: { manifestFails?: boolean } = {}) {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  const eid = "EBRAND1";
  expect((await w.api("POST", "/api/z", { id: eid, startRound: roundAt(T) + 1200, callSeconds: 6, cap: 100 }, s.aiKey)).status).toBe(200);
  const p = await openPage(w.world as any, { url: `http://localhost/zc.html?flow=new&e=${eid}`, html: "zc.html", scripts: SCRIPTS, session: { "ctz-org": s.token } });
  open.push(p);
  if (opts.manifestFails) { const real = p.win.fetch; p.win.fetch = (u: any, i: any) => (String(u).includes("ai-manifest") ? Promise.reject(new Error("offline")) : real(u, i)); }
  const F = p.win.ZFLOW; expect(F).toBeTruthy();
  F.state.done[1] = F.state.done[2] = F.state.done[3] = true; F.state.open = 4; F.state.eid = eid; F.draw();
  const colours = () => Array.from(p.win.document.querySelectorAll(".zf-swatch")).map((n: any) => n.getAttribute("data-color") as string);
  return { w, p, F, token: s.token as string, eid, colours };
}

test("the public manifest carries the server's one colour list", async () => {
  const w = newWorld();
  const m = await w.json(await w.api("GET", "/api/z/ai-manifest"));
  expect(m.choices.brand_colors).toEqual([...BRAND_COLORS]);
});

test("Step 4 offers exactly the server's colours, and every one of them is accepted when saved", async () => {
  const x = await step4();
  await until(() => x.colours().length === BRAND_COLORS.length);
  expect(x.colours()).toEqual([...BRAND_COLORS]); // fails if the screen and the server list ever differ
  for (const c of BRAND_COLORS) {
    x.p.win.document.querySelector(`.zf-swatch[data-color="${c}"]`).click();
    const patch = x.F.buildBrandPatch({ brand: { name: "Acme Foods", color: x.F.brandForm.brand.color, logo: "" }, breaks: [] }, 1);
    expect(patch.brand.color).toBe(c);
    expect(validateCfg({ brand: patch.brand }).ok).toBe(true);
    const r = await x.w.api("PATCH", `/api/z/${x.eid}/settings`, { brand: patch.brand }, x.token);
    expect([c, r.status, r.status === 200 ? "" : JSON.stringify(await r.clone().json())]).toEqual([c, 200, ""]);
  }
});

test("the four colours that used to be refused are on the screen and are saved (the pack's old list is gone from the screen)", async () => {
  const x = await step4();
  await until(() => x.colours().length === BRAND_COLORS.length);
  for (const old of ["#1A7A46", "#7A3EB1", "#C75B00", "#0F6E7A"]) expect(x.colours()).not.toContain(old);
  for (const c of ["#1B7F5C", "#6A1B9A", "#C26A00", "#00798C"]) expect(x.colours()).toContain(c);
});

test("when the list cannot be read, only colours the server accepts are offered", async () => {
  const x = await step4({ manifestFails: true });
  await new Promise((r) => setTimeout(r, 200));
  expect(x.colours().length).toBeGreaterThan(0);
  for (const c of x.colours()) expect(BRAND_COLORS).toContain(c);
});

test("the pack's default colour (no swatch picked) is a server colour", async () => {
  const x = await step4();
  expect(BRAND_COLORS).toContain(x.F.buildBrandPatch({ brand: { name: "Acme", color: "", logo: "" }, breaks: [] }, 1).brand.color);
});
