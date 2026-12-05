// 1.16.0: Housie through the console, free path, payment switched off (CONSOLE_PUBKEYS set, PAY_VIA_CONSOLE written as "0").
// Console sign-in -> "Try a free game" hand-off -> the sign-in page -> the organizer screens make the free game -> publish -> a player joins -> the console is told it is ready and free.
// FALSIFIED BY: signin.js sending "_new_" to a game of that name or ignoring `free`; keep.js reading the key kept on the device in a console tab; the adapter expecting an empty audience without PUBLIC_ORIGIN; no go_live in the health read.
import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { newWorld, openPage, roundMs, T, type Page } from "./harness";
import { makeKeyPair, signAssertion, type Payload } from "../../edge/src/console-bridge/assertion";
import { goLiveState } from "../../edge/src/console-origin";
import { BRAND } from "../../edge/src/brand";

setDefaultTimeout(60_000);
const EMAIL = "demo5@demo-test.invalid", OLD_KEY = "ctk_" + "0".repeat(48);
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const until = async (f: () => boolean, ms = 8000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 40)); expect(f()).toBe(true); };

async function setup(extra: Record<string, string> = {}) {
  const kp = await makeKeyPair();
  const w = newWorld({ CONSOLE_PUBKEYS: "k1:" + kp.publicB64u, PAY_VIA_CONSOLE: "0", ...extra });
  let n = 0;
  const assertion = async (act: "session" | "games", aud = "http://localhost") => {
    const iat = Math.floor(w.world.now / 1000);
    return signAssertion({ v: 1, kid: "k1", aud, sub: await sha("email|" + EMAIL), act, jti: "free-" + String(++n).padStart(16, "0"), iat, exp: iat + 60, ...(act === "session" ? { em: EMAIL } : {}) } as Payload, kp.privateKey);
  };
  const session = async () => (await w.json(await w.api("POST", "/api/console/session", { assertion: await assertion("session"), create: true }))).organizer.key as string;
  const games = async () => (await w.json(await w.api("POST", "/api/console/games", { assertion: await assertion("games") }))).games as any[];
  return { ...w, assertion, session, games };
}
type W = Awaited<ReturnType<typeof setup>>;
/** the console asks for a hand-off, the game's own sign-in page opens it; returns the page after it has moved on, with what the tab now holds */
async function handOff(w: W, consoleKey: string, body: Record<string, unknown>, device: Record<string, string> = {}) {
  const h = await w.json(await w.api("POST", "/api/console/handoff", body, consoleKey));
  expect(h.ok).toBe(true);
  const u = new URL(h.url);
  const p = await openPage(w.world, { url: "http://localhost" + u.pathname + u.search, html: "signin.html", scripts: ["signin.js"], session: {}, afterLoad: (win, f) => { if (f === "keep.js") for (const [k, v] of Object.entries(device)) win.localStorage.setItem(k, v); } });
  open.push(p);
  await until(() => String(p.win.location.pathname).includes("zc"));
  const tab = Object.fromEntries(["ctz-org", "ctz-tab"].map((k) => [k, p.win.sessionStorage.getItem(k) as string]));
  return { address: String(p.win.location.pathname + p.win.location.search), tab, page: p };
}
const organizerPage = async (w: W, address: string, tab: Record<string, string>, device: Record<string, string> = {}) => {
  const p = await openPage(w.world, { url: "http://localhost" + address, html: "zc.html", scripts: ["zgame.js", "idlist.js", "control.js", "zc.js"], session: tab, afterLoad: (win, f) => { if (f === "keep.js") for (const [k, v] of Object.entries(device)) win.localStorage.setItem(k, v); } });
  open.push(p);
  return p;
};
const rows = (w: W) => w.world.raw.prepare("SELECT * FROM engagement").all() as Record<string, any>[];

test("free try: console -> hand-off -> the free game is made, published, joined and reported as ready and free; the device's own sign-in is not touched", async () => {
  const w = await setup();
  const health = await w.json(await w.api("GET", "/api/status/health"));
  expect(health.ok).toBe(true);
  expect(health.go_live).toMatchObject({ free_only: true, ready: false, dark: false, problems: [] });

  const consoleKey = await w.session();
  const device = { "ctz-org": OLD_KEY, "ctz-alt": "{}" }; // this browser still holds an older sign-in
  const h = await handOff(w, consoleKey, { target: "new", free: true }, device);
  expect(h.address).toBe("/zc.html?new=1&demo=1");
  expect(h.tab["ctz-org"]).toMatch(/^ctk_[0-9a-f]{48}$/);

  const zc = await organizerPage(w, h.address, h.tab, device);
  await until(() => rows(w).length === 1);
  const g = rows(w)[0]!;
  expect(g.cap).toBe(10);
  expect(JSON.parse(g.config).demo).toBe(true);
  expect(zc.win.localStorage.getItem("ctz-org")).toBe(OLD_KEY);
  const key = h.tab["ctz-org"]!;

  // back from the console later ("Publish" on the draft): the key is for this one game, and the free game stays on the screens that know it is free
  const again = await handOff(w, consoleKey, { eid: g.id, target: "publish" }, device);
  expect(again.address).toBe(`/zc.html?e=${g.id}&demo=1`);
  const oneGame = again.tab["ctz-org"]!;
  expect((await w.api("GET", "/api/history", undefined, oneGame)).status).toBe(403);

  const pub = await w.json(await w.api("POST", `/api/z/${g.id}/publish`, { email: EMAIL, phone: "98765 43210" }, oneGame));
  expect(pub).toMatchObject({ ok: true, paid: true, demo: true });
  expect((await w.api("POST", `/api/z/${g.id}/people`, { people: [{ empId: "E1001" }] }, oneGame)).status).toBe(200);
  const joined = await w.json(await w.api("POST", `/api/z/${g.id}/join`, { empId: "E1001", name: "Asha", device: "01" + "a".repeat(30) }));
  expect(joined.pid).toBeTruthy();

  let mine = (await w.games()).find((x) => x.eid === g.id);
  expect(mine).toMatchObject({ status: "ready", nextAction: "share", payment: { state: "free" } });

  // at its start time the free game is not held for payment
  w.world.now = roundMs(g.start_round) + 5_000;
  const info = await w.json(await w.api("GET", `/api/z/${g.id}/info`, undefined, key));
  expect(info.locked ?? false).toBe(false);
  mine = (await w.games()).find((x) => x.eid === g.id);
  expect(mine.status).toBe("playing");
});

test("start a new game (not the free try): the game's own first step opens, and a chosen 'previous screens' is kept", async () => {
  const w = await setup();
  const consoleKey = await w.session();
  const fresh = await handOff(w, consoleKey, { target: "new" });
  expect(fresh.address).toBe("/zc.html?flow=new");
  const old = await handOff(w, consoleKey, { target: "new" }, { "ctz-zcflow": "old" });
  expect(old.address).toBe("/zc.html?new=1");
  expect(rows(w).length).toBe(0); // nothing is made by itself
});

test("keep.js: a console tab reads only its own key; a new sign-in in the tab, or Sign out, ends that; other tabs behave as before", () => {
  const src = readFileSync(join(import.meta.dir, "../public/keep.js"), "utf8");
  const store = (o: Record<string, string>) => ({ getItem: (k: string) => (k in o ? o[k] : null), setItem: (k: string, v: string) => { o[k] = v; }, removeItem: (k: string) => { delete o[k]; } });
  const boot = (local: Record<string, string>, session: Record<string, string>) => { const win: any = {}; new Function("window", "localStorage", "sessionStorage", src)(win, store(local), store(session)); return win.CTK; };

  let local: Record<string, string> = { "ctz-org": "mine", "ctz-alt": "alt" }, session: Record<string, string> = { "ctz-org": "console", "ctz-tab": "1" };
  let k = boot(local, session);
  expect([k.get("ctz-org"), k.get("ctz-alt")]).toEqual(["console", null]);
  k.set("ctz-org", ""); // a refused console key is cleared
  expect([k.get("ctz-org"), local["ctz-org"]]).toEqual(["", "mine"]);
  k.set("ctz-org", "typed"); // a real sign-in in this tab is kept on the device, as always
  expect([local["ctz-org"], session["ctz-tab"], k.get("ctz-org")]).toEqual(["typed", undefined, "typed"]);

  local = {}; session = { "ctz-org": "console", "ctz-tab": "1" }; k = boot(local, session);
  expect(k.get("ctz-org")).toBe("console");
  expect(local["ctz-org"]).toBeUndefined(); // the console key never reaches the device's own store
  k.signOut();
  expect([session["ctz-org"], session["ctz-tab"]]).toEqual(["", "1"]); // Sign out ends this tab's key and keeps the tab mark (the device's own key is tested in console-audit-fixes)

  local = { "ctz-org": "mine" }; session = { "ctz-org": "other" }; k = boot(local, session);
  expect(k.get("ctz-org")).toBe("mine"); // not a console tab: unchanged
});

test("without PUBLIC_ORIGIN the console's note is addressed to the game's own address", async () => {
  const w = await setup({ PUBLIC_ORIGIN: "" });
  const ok = await w.api("POST", "/api/console/session", { assertion: await w.assertion("session", BRAND.defaultOrigin), create: true });
  expect(ok.status).toBe(200);
});

test("the settings: pages/wrangler.toml switches payment on in the console (1.17.1), and a half switch fails the health read", async () => {
  const toml = readFileSync(join(import.meta.dir, "../../../pages/wrangler.toml"), "utf8");
  const vars = { CONSOLE_PUBKEYS: /^CONSOLE_PUBKEYS = "(k1:[A-Za-z0-9_-]{43})"/m.exec(toml)?.[1], PAY_VIA_CONSOLE: /^PAY_VIA_CONSOLE = "([^"]*)"/m.exec(toml)?.[1] };
  expect(vars.PAY_VIA_CONSOLE).toBe("1");
  expect(goLiveState(vars)).toMatchObject({ flag: true, keys: true, ready: true, freeOnly: false, problems: [] });
  expect(toml).not.toMatch(/^DEMO_GAME/m);
  expect(goLiveState({}).problems).toEqual([]);
  expect(goLiveState({ PAY_VIA_CONSOLE: "1" }).problems.length).toBe(1);
  expect(goLiveState({ CONSOLE_PUBKEYS: "k1:abc" }).problems.length).toBe(1);
  const w = newWorld({ PAY_VIA_CONSOLE: "1" });
  expect((await w.json(await w.api("GET", "/api/status/health"))).ok).toBe(false);
  // the real settings, as written in the file: health ok, the old own pay / credit / proforma routes answer the console reply, the pay screen is told so
  const on = newWorld({ ...(vars as Record<string, string>) });
  expect((await on.json(await on.api("GET", "/api/status/health"))).ok).toBe(true);
  for (const path of ["/api/checkout", "/api/proforma", "/api/org/credit", "/api/payments/verify", "/api/z/GAME-1/pay-with-credit"]) {
    const r = await on.api("POST", path, {});
    expect(r.status).toBe(410);
    expect((await on.json(r)).error).toBe("Payments for this game are made in your console.");
  }
  const status = await on.json(await on.api("GET", "/api/payments/status"));
  expect(status.viaConsole).toBe(true);
  expect(String(status.consoleOrigin)).toBe("https://console.corporatetambola.com");
  const off = newWorld({ ...(vars as Record<string, string>), PAY_VIA_CONSOLE: "0" });
  expect((await off.json(await off.api("GET", "/api/payments/status"))).viaConsole).toBe(false);
});

// 1.17.1: the game's own pay screen must say the truth with the flag on (no Pay button that only meets a 410) and with the flag off (the old screen).
import { KIT, draftOnly, organizer } from "./pay-helpers";
test("the pay screen with PAY_VIA_CONSOLE 1 sends the organizer to the console; with 0 it is the old screen", async () => {
  for (const flag of ["1", "0"]) {
    const o = await organizer({ PAY_VIA_CONSOLE: flag });
    await draftOnly(o, "PV-" + flag, "Pay screen");
    const p = await openPage(o.world, { url: `http://localhost/pay.html?e=PV-${flag}`, html: "pay.html", scripts: [...KIT, "pay.js"], session: { "ctz-org": o.token, "ctz-email": "boss@acme.com" } });
    open.push(p);
    if (flag === "1") {
      const txt = await p.waitFor((x) => /made in your console/.test(x));
      expect(txt).toMatch(/Open my console/);
      expect(p.$("#paygo")).toBeNull();
      expect((p.$("#viaconsole a") as any).href).toBe("https://console.corporatetambola.com/?currency=INR"); // 1.17.7: the console link carries the visitor's currency (no IP meta in a test -> INR)
      expect(txt).not.toMatch(/opens soon|switched on|coming soon/i);
    } else {
      await p.waitFor((x) => /Pay\b/.test(x) && !!p.$("#paygo"));
      expect(p.$("#viaconsole")).toBeNull();
    }
    expect(p.errors).toEqual([]);
  }
});
