// 1.16.0, after the two audits of the console path: one test per finding.
// FALSIFIED BY: the console routes accepting a key the console did not make; a label typed by a person counting as a console key; a payable item or an accepted paid notice with PAY_VIA_CONSOLE="0";
// a paid notice that half writes; no results for the organizer after the end; a reloaded free try on the paid setup screens; Sign out or another tab touching the device's own key.
import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { makeKeyPair, signAssertion, type Payload } from "../../edge/src/console-bridge/assertion";
import { lifecycleTick, REPORT_LINK_MS } from "../../edge/src/lifecycle";
import { PhoneRuntime, type PhoneDeps } from "../../../packages/beacon/src/phone-runtime";
import { GRACE_ROUNDS, PRIZE_HOUSES } from "../../../packages/beacon/src/config";
import { roundTimeMs, type Fetcher } from "../../../packages/beacon/src";

setDefaultTimeout(120_000);
const EMAIL = "demo5@demo-test.invalid";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const rnd = (r: number) => sha("round|" + r);
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function setup(extra: Record<string, string> = {}) {
  const kp = await makeKeyPair();
  const w = newWorld({ CONSOLE_PUBKEYS: "k1:" + kp.publicB64u, PAY_VIA_CONSOLE: "0", ...extra });
  let n = 0;
  const assertion = async (act: string, eid?: string) => {
    const iat = Math.floor(w.world.now / 1000);
    return signAssertion({ v: 1, kid: "k1", aud: "http://localhost", sub: sha("email|" + EMAIL), act, ...(eid ? { eid } : {}), jti: "fix-" + String(++n).padStart(16, "0"), iat, exp: iat + 60, ...(act === "session" ? { em: EMAIL } : {}) } as Payload, kp.privateKey);
  };
  const session = async () => (await w.json(await w.api("POST", "/api/console/session", { assertion: await assertion("session"), create: true }))).organizer.key as string;
  const handoff = (key: string, body: Record<string, unknown>) => w.api("POST", "/api/console/handoff", body, key);
  /** console hand-off and redeem: the key the game's own screens get */
  const gameKey = async (key: string, eid: string) => {
    const h = await w.json(await handoff(key, { eid, target: "organizer" }));
    return (await w.json(await w.api("POST", "/api/console/handoff/redeem", { t: new URL(h.url).searchParams.get("t") }))).key as string;
  };
  return { ...w, assertion, session, handoff, gameKey };
}
type W = Awaited<ReturnType<typeof setup>>;
const START = roundAt(T) + 1200;
async function game(w: W, key: string, id: string, over: Record<string, unknown> = {}) {
  expect((await w.api("POST", "/api/z", { id, startRound: START, callSeconds: 12, cap: 10, ...over }, key)).status).toBe(200);
}
const count = (w: W, sql: string, ...a: unknown[]) => (w.world.raw.prepare(sql).all(...(a as any[])) as unknown[]).length;
const addKey = (w: W, key: string, org: string, kind: string, o: { label?: string; createdBy?: string | null; eid?: string | null } = {}) =>
  w.world.raw.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,label,eid,created_by) VALUES(?,?,?,0,?,?,?,?)").run(sha("key|" + key), org, kind, T, o.label ?? null, o.eid ?? null, o.createdBy ?? null);
const orgOf = (w: W) => (w.world.raw.prepare("SELECT org FROM organizer_email WHERE email_hash=?").get(sha("email|" + EMAIL)) as any).org as string;

test("1 and 2: only a key the console made can use the console routes: no approval key, Host, Co-host, Help Desk or organizer key is turned into a console key", async () => {
  const w = await setup();
  const consoleKey = await w.session();
  await game(w, consoleKey, "KEYS-1");
  const org = orgOf(w);
  const cases: [string, string, Parameters<typeof addKey>[4]][] = [
    ["ctk_" + "1".repeat(48), "master", { createdBy: "dp" }], // the publish-only Help Desk approval key
    ["cth_" + "2".repeat(48), "host", { createdBy: "o" }],
    ["ctc_" + "3".repeat(48), "cohost", { createdBy: "h:abcdef1", eid: "KEYS-1" }],
    ["cth_" + "4".repeat(48), "host", { createdBy: "d" }], // a Help Desk Host
    ["ctk_" + "5".repeat(48), "master", { createdBy: org }], // an ordinary sign-in
    ["ctk_" + "6".repeat(48), "master", { label: "console", createdBy: "o" }], // the word typed as a name
    ["ctk_" + "7".repeat(48), "master", { label: "console", createdBy: "c:" + org }], // no person behind it
  ];
  for (const [key, kind, o] of cases) {
    addKey(w, key, org, kind, o);
    const r = await w.handoff(key, { eid: "KEYS-1", target: "organizer" });
    expect([key.slice(0, 5), r.status]).toEqual([key.slice(0, 5), 403]);
    expect([key.slice(0, 5), (await w.handoff(key, { target: "new" })).status]).toEqual([key.slice(0, 5), 403]);
  }
  expect(count(w, "SELECT 1 FROM console_handoff")).toBe(0);
  expect((await w.handoff(consoleKey, { eid: "KEYS-1", target: "organizer" })).status).toBe(200);
});

test("1: a name that says 'console' gives a key no console rights", async () => {
  const w = await setup();
  const consoleKey = await w.session();
  await game(w, consoleKey, "NAME-1");
  const org = orgOf(w), typed = "cth_" + "8".repeat(48);
  addKey(w, typed, org, "host", { label: "console", createdBy: "o" }); // a Host the organizer named "console"
  const who = await w.json(await w.api("GET", "/api/whoami", undefined, typed));
  expect(who.ready).not.toBe(true); // still has to finish a Host's own setup
  const gk = await w.json(await w.api("POST", "/api/z/NAME-1/v2/keys", { label: "console" }, consoleKey));
  expect(gk.key).toBeTruthy();
  expect((await w.api("GET", "/api/history", undefined, gk.key)).status).toBe(403); // a key for ONE game stays that
});

test("3: with PAY_VIA_CONSOLE=0 nothing is payable and a signed paid notice is refused: no pack, no payment row", async () => {
  const w = await setup();
  const key = await w.session();
  await game(w, key, "MONEY-1", { cap: 50 });
  // Housie 1.17.22 (WO-29, console bridge build 3, D-23 (c)): with the switch at "0" the bridge closes both routes before the game is asked: the ordinary 404.
  // Before 1.17.22 payable answered item null and paid answered 409 game_refused; either way nothing is payable and nothing below is written.
  const info = await w.api("POST", "/api/console/payable", { assertion: await w.assertion("payable", "MONEY-1"), eid: "MONEY-1" });
  expect(info.status).toBe(404);
  expect((await w.json(info)).error).toBe("not_found");
  const r = await w.api("POST", "/api/console/paid", { assertion: await w.assertion("paid", "MONEY-1"), eid: "MONEY-1", item: "100", orderRef: "GAME-tambola-MONEY1" });
  expect(r.status).toBe(404);
  expect((await w.json(r)).error).toBe("not_found");
  expect((w.world.raw.prepare("SELECT pack FROM engagement WHERE id='MONEY-1'").get() as any).pack).toBe(0);
  expect(count(w, "SELECT 1 FROM payment")).toBe(0);
  expect(count(w, "SELECT 1 FROM entitlement")).toBe(0);
  expect(count(w, "SELECT 1 FROM console_paid")).toBe(0);
});

test("4: a paid notice is all or nothing: when a later write fails no payment row stays, and the console's repeat marks the game", async () => {
  const w = await setup({ PAY_VIA_CONSOLE: "1" });
  const key = await w.session();
  await game(w, key, "ATOM-1", { cap: 50 });
  const raw = w.world.raw;
  (w.world.env.DB as any).batch = async (xs: { run: () => Promise<unknown> }[]) => { // D1 runs a batch as ONE transaction; the stand-in database is made to do the same
    raw.run("BEGIN");
    try { const out = []; for (const x of xs) out.push(await x.run()); raw.run("COMMIT"); return out; } catch (e) { raw.run("ROLLBACK"); throw e; }
  };
  raw.run("CREATE TRIGGER fail_later BEFORE INSERT ON entitlement BEGIN SELECT RAISE(ABORT, 'later write failed'); END");
  const paid = async () => w.api("POST", "/api/console/paid", { assertion: await w.assertion("paid", "ATOM-1"), eid: "ATOM-1", item: "100", orderRef: "GAME-tambola-ATOM1" });
  expect((await paid()).status).toBe(503);
  expect(count(w, "SELECT 1 FROM payment WHERE id='GAME-tambola-ATOM1'")).toBe(0);
  raw.run("DROP TRIGGER fail_later");
  w.world.now += 60_000; // past the bridge's short lease
  expect((await paid()).status).toBe(200);
  expect((raw.prepare("SELECT pack FROM engagement WHERE id='ATOM-1'").get() as any).pack).toBe(100);
  expect(count(w, "SELECT 1 FROM entitlement WHERE payment_id='GAME-tambola-ATOM1'")).toBe(1);
});

/** The public beacon, in a test: the test's own clock and made-up randomness. */
const beacon = (nowMs: () => number): Fetcher => async (url) => {
  const last = url.split("/").pop()!, nowR = roundAt(nowMs()), r = last === "latest" ? nowR : Number(last);
  if (r > nowR) return { ok: false, status: 404, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({ round: r, randomness: rnd(r), signature: "aa" }) };
};
const MIRRORS = ["https://a.test", "https://b.test", "https://c.test"];

test("5: a free game through the console: draw, end, and the organizer reads results, log and winners from the console, read-only, for the report period", async () => {
  const w = await setup();
  const t0 = roundTimeMs(START + GRACE_ROUNDS - 3);
  w.world.now = T;
  let consoleKey = await w.session();
  await game(w, consoleKey, "DRAW-1", { demo: true });
  let key = await w.gameKey(consoleKey, "DRAW-1");
  expect((await w.api("POST", "/api/z/DRAW-1/publish", { email: EMAIL, phone: "98765 43210" }, key)).status).toBe(200);
  const beforeEnd = key;

  // the draw: two players join and mark along
  let t = 0;
  const now = () => t0 + t;
  const phones = [1, 2].map((n) => {
    const mem = new Map<string, string>();
    const api: PhoneDeps["api"] = async (method, path, body) => { const r = await w.api(method, path, body); const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error((j as any).error ?? "http " + r.status), { status: r.status }); return j as any; };
    const rt = new PhoneRuntime("DRAW-1", { api, mono: () => t, store: { get: (k) => mem.get(k) ?? null, set: (k, v) => void mem.set(k, v) }, beacon: { fetcher: beacon(now), mirrors: MIRRORS, timeoutMs: 500 }, verify: (y: any) => y.signature === "aa" && y.randomness === rnd(y.round) } as any);
    return { rt, phone: "9" + String(100000000 + n) };
  });
  w.world.now = t0 - 600_000;
  for (const p of phones) { await p.rt.boot(); expect(await p.rt.join(p.phone)).toBe(true); }
  const settled = () => count(w, "SELECT 1 FROM settled WHERE eid='DRAW-1'");
  for (let i = 0; i < 500 && !phones.every((p) => (p.rt as any).phase === "ended"); i++) {
    t += 3000; w.world.now = now();
    for (const p of phones) { await p.rt.tick(); await p.rt.playAlong(); }
  }
  for (let i = 0; i < 10; i++) { t += 3000; w.world.now = now(); for (const p of phones) await p.rt.tick(); }
  expect(settled()).toBeGreaterThan(0);

  // the end
  for (let i = 0; i < 3; i++) { w.world.now = now() + (i + 1) * 5 * 60_000; await lifecycleTick(w.world.env as any, w.world.now); }
  const endMs = (w.world.raw.prepare("SELECT end_ms FROM life WHERE eid='DRAW-1'").get() as any)?.end_ms as number;
  expect(endMs).toBeGreaterThan(t0);
  w.world.now = endMs + 10 * 60_000;
  expect([401, 403]).toContain((await w.api("GET", "/api/z/DRAW-1/summary", undefined, beforeEnd)).status); // the key given before the end stops, as before

  consoleKey = await w.session();
  key = await w.gameKey(consoleKey, "DRAW-1");
  for (const path of ["whoami", "z/DRAW-1/info", "z/DRAW-1/participants", "z/DRAW-1/summary", "z/DRAW-1/claims", "z/DRAW-1/results", "z/DRAW-1/prizes", "z/DRAW-1/life", "z/DRAW-1/gamelog"]) {
    expect([path, (await w.api("GET", "/api/" + path, undefined, key)).status]).toEqual([path, 200]);
  }
  const results = (await w.json(await w.api("GET", "/api/z/DRAW-1/results", undefined, key))).results;
  expect(results.length).toBe(settled());
  // read only, this game only, and not a console key
  for (const [m, path, body] of [["PATCH", "/api/z/DRAW-1/settings", {}], ["POST", "/api/z/DRAW-1/erase", {}], ["POST", "/api/z/DRAW-1/publish", {}], ["POST", "/api/z/DRAW-1/prizegiven", {}], ["GET", "/api/history", undefined], ["GET", "/api/org/team", undefined], ["POST", "/api/z", { id: "DRAW-2" }]] as const) {
    expect([m, path, (await w.api(m, path, body, key)).status]).toEqual([m, path, 403]);
  }
  expect((await w.handoff(key, { eid: "DRAW-1", target: "organizer" })).status).toBe(403);

  // and the organizer's screen shows the winner
  const page = await openPage(w.world, {
    url: "http://localhost/zc.html?e=DRAW-1&flow=old", html: "zc.html", scripts: ["zgame.js", "idlist.js", "control.js", "zc.js"], session: { "ctz-org": key, "ctz-tab": "1" },
    afterLoad: (win: any, f: string) => {
      if (f !== "zgame.js") return;
      if (!win.ZG.PRIZE_HOUSES) win.ZG.PRIZE_HOUSES = PRIZE_HOUSES;
      const fetcher = beacon(() => w.world.now), Orig = win.ZG.RoundStore;
      win.ZG.RoundStore = class extends Orig { constructor(o: any = {}) { super({ ...o, fetcher, mirrors: MIRRORS, timeoutMs: 500 }, (y: any) => y.signature === "aa" && y.randomness === rnd(y.round)); } };
      win.ZG.fetchRound = async (r: any) => { const res = await fetcher(`x/${r}`); return res.ok ? res.json() : null; };
    },
  });
  open.push(page);
  await page.waitFor((x) => /The game is over/.test(x) && /Early FiveTicket number \d+/.test(x), 30_000);
  expect(page.text()).not.toMatch(/does not open with this sign-in/);

  w.world.now = endMs + REPORT_LINK_MS + 1000; // the report period is over
  expect([401, 403]).toContain((await w.api("GET", "/api/z/DRAW-1/summary", undefined, key)).status);
});

test("6: a reload of a free try stays on the screens that know it is free", async () => {
  const w = await setup();
  const key = await w.session();
  await game(w, key, "FREE-R", { demo: true });
  expect((await w.api("GET", "/api/z/FREE-R/info")).status).toBe(403); // a game not published yet answers only its own organizer: the page sends the key it holds
  const info = await w.json(await w.api("GET", "/api/z/FREE-R/info", undefined, key));
  expect(info).toMatchObject({ draft: true, demo: true });
  const src = readFileSync(join(import.meta.dir, "../public/zc-mode.js"), "utf8");
  const run = (answer: unknown) => {
    let address = "", sent = "";
    const store = { getItem: () => null, setItem: () => {} }, win: any = {}, held = { getItem: (k: string) => (k === "ctz-org" ? key : null), setItem: () => {} };
    class X { status = 200; responseText = JSON.stringify(answer); open() {} setRequestHeader(n: string, v: string) { if (n === "x-organizer") sent = v; } send() {} }
    new Function("window", "location", "history", "localStorage", "sessionStorage", "XMLHttpRequest", "URLSearchParams", src)(win, { search: "?e=FREE-R", pathname: "/zc.html", hash: "" }, { replaceState: (_a: unknown, _b: unknown, u: string) => { address = u; } }, store, held, X, URLSearchParams);
    expect(sent).toBe(key);
    return address;
  };
  expect(run(info)).toBe("/zc.html?e=FREE-R&flow=old");
  expect(run({ ...info, demo: false })).toBe("/zc.html?e=FREE-R&flow=new");
});

test("7: pause and 'start from an earlier game' are answered plainly as not here (the contract has no capabilities flag for them)", async () => {
  const w = await setup();
  const c = await w.json(await w.api("GET", "/api/console/capabilities"));
  expect(Object.keys(c.features)).not.toContain("control");
  const key = await w.session();
  for (const path of ["/api/console/control", "/api/console/earlier"]) expect((await w.api("POST", path, {}, key)).status).toBe(404);
});

test("8: Sign out in a console tab keeps the device's own sign-in; the console's key never reaches the device, and is not offered to another tab", async () => {
  const src = readFileSync(join(import.meta.dir, "../public/keep.js"), "utf8");
  const store = (o: Record<string, string>) => ({ getItem: (k: string) => (k in o ? o[k]! : null), setItem: (k: string, v: string) => { o[k] = v; }, removeItem: (k: string) => { delete o[k]; } });
  const boot = (local: Record<string, string>, session: Record<string, string>) => { const win: any = {}; new Function("window", "localStorage", "sessionStorage", src)(win, store(local), store(session)); return win.CTK; };
  let local: Record<string, string> = { "ctz-org": "mine", "ctz-alt": "my-alt", "ctz-last": "here" }, session: Record<string, string> = { "ctz-org": "console-key", "ctz-tab": "1" };
  let k = boot(local, session);
  k.signOut();
  expect(local).toEqual({ "ctz-org": "mine", "ctz-alt": "my-alt", "ctz-last": "here" });
  expect([k.get("ctz-org"), k.get("ctz-alt")]).toEqual(["", null]); // this tab is signed out
  k.remove("ctz-org");
  expect(local["ctz-org"]).toBe("mine");

  // the page switches role: the console's key is set aside as the other role, then a new key is taken
  local = {}; session = { "ctz-org": "console-key", "ctz-tab": "1" }; k = boot(local, session);
  k.set("ctz-alt", JSON.stringify({ token: "console-key" }));
  k.set("ctz-org", "console-key");
  expect(local).toEqual({});
  k.set("ctz-org", "new-sign-in");
  k.get("ctz-alt");
  expect(JSON.stringify(local)).not.toContain("console-key");

  // another tab asks for a key: a console tab gives none; an ordinary tab still does
  for (const tab of [true, false]) {
    const w = await setup();
    const key = await w.session();
    const sent: any[] = [];
    let channel: any;
    const page = await openPage(w.world, {
      url: "http://localhost/zc.html?flow=old", html: "zc.html", scripts: ["zgame.js", "idlist.js", "control.js", "zc.js"], session: tab ? { "ctz-org": key, "ctz-tab": "1" } : { "ctz-org": key },
      afterLoad: (win: any, f: string) => { if (f === "control.js") { win.BroadcastChannel = class { onmessage: any; constructor() { channel = this; } postMessage(m: any) { sent.push(m); } }; (globalThis as any).__bc = win.BroadcastChannel; } },
    });
    open.push(page);
    await new Promise((r) => setTimeout(r, 700));
    expect(channel).toBeTruthy();
    await channel.onmessage({ data: { ask: true } });
    expect([tab, sent.filter((m) => m.key).length]).toEqual([tab, tab ? 0 : 1]);
  }
});
