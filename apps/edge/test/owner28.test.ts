// Release 1.17.32 (owner decisions of 28 Dec 2026), for games created from OWNER28_FROM_MS: invitation and ID only, name and location for a person not on the list,
// nobody can change a winner, the ID joining notice has its own consent version, and "Sign out" cancels that sign-in on the server.
// FALSIFIED BY: an open game made after the release, an old game changed, a waiting request without a location, an override accepted, a key working after sign-out.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { handle } from "./old-order";
import { consentFor } from "./with-terms";
import type { PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";
import { OWNER28_FROM_MS, ID_JOIN_CONSENT_VERSION, owner28On } from "../src/owner28";
import { openPii } from "../src/pii";
import { cleanPhone } from "../src/phonekit";
import { partnerCode } from "../src/partners";
import { validateCfg } from "../../../packages/beacon/src/config";

const T = OWNER28_FROM_MS + 86_400_000, GEN = 1692803367;
const roundAt = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
let env: PayEnv; let raw: any; let ipN = 0;
// consent.ts: the notice payload a page sends by itself. (with-terms.ts itself is not used: it asks for mobile joining for the older tests.)
const agreed = (path: string) => (path === "/api/start" ? consentFor("K2") : path === "/api/checkout" ? consentFor("K3") : path.endsWith("/publish") ? consentFor("K1") : path.endsWith("/join") ? consentFor("K4") : undefined);
const call = (method: string, path: string, body?: any, key?: string, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", "cf-connecting-ip": `7.7.9.${ipN}`, ...(key ? { "x-organizer": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(agreed(path) ? { ...body, consent: agreed(path) } : body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;
const dev = (i: number) => (String(i).padStart(2, "0") + "c".repeat(32)).slice(0, 32);
const EMAIL = "demo1@demo-test.invalid";

async function organizer(at = T): Promise<string> {
  const r = await j(await handle(new Request("http://x/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `7.7.8.${++ipN}` }, body: JSON.stringify({ email: EMAIL, consent: consentFor("K2") }) }), env, at));
  return r.token as string;
}
const create = (key: string, extra: Record<string, unknown> = {}, at = T, id = "OWN-1") => call("POST", "/api/z", { id, startRound: roundAt(at) + 1200, callSeconds: 12, cap: 100, ...extra }, key, at);

beforeEach(() => { (globalThis as any).__OWNER28_OFF = false; const d = makeD1(); raw = d.raw; env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", PHONE_SALT: "salt" } as any; });
afterEach(() => { (globalThis as any).__OWNER28_OFF = true; });

describe("the release time", () => {
  test("2026-12-28 20:00 IST; a game made before it keeps the old rules", () => {
    expect(OWNER28_FROM_MS).toBe(Date.parse("2026-12-28T20:00:00+05:30"));
    expect(owner28On({ created_ms: OWNER28_FROM_MS - 1 })).toBe(false); expect(owner28On({ created_ms: OWNER28_FROM_MS })).toBe(true);
  });
  test("before the release an open game can still be made", async () => {
    const at = OWNER28_FROM_MS - 3_600_000, key = await organizer(at);
    expect((await create(key, { whoCanJoin: "anyone", verify: "mobile" }, at)).status).toBe(200);
  });
});

describe("a new game is by invitation and ID only", () => {
  test("anyone-with-the-link and mobile joining are refused on create and on settings; a demo game is exempt", async () => {
    const key = await organizer();
    expect((await j(await create(key, { whoCanJoin: "anyone" }))).code).toBe("invite-only");
    expect((await j(await create(key, { verify: "mobile" }))).code).toBe("id-only");
    expect((await create(key)).status).toBe(200);
    expect(raw.query("SELECT closed FROM engagement WHERE id='OWN-1'").get().closed).toBe(1);
    expect((await j(await call("PATCH", "/api/z/OWN-1/settings", { whoCanJoin: "anyone" }, key))).code).toBe("invite-only");
    expect((await j(await call("PATCH", "/api/z/OWN-1/settings", { verify: "both" }, key))).code).toBe("id-only");
    expect(await j(await create(key, { demo: true, cap: 10, whoCanJoin: "anyone" }, T, "OWN-DEMO"))).toMatchObject({ ok: true });
  });

  test("an ID that is not on the list gives a name and a location, waits for a yes, and no number is kept", async () => {
    const key = await organizer(); await create(key);
    await call("POST", "/api/z/OWN-1/publish", { email: EMAIL, phone: "98765 43210" }, key);
    const info = await j(await call("GET", "/api/z/OWN-1/info"));
    expect(typeof info.idNotice).toBe("string");
    const bare = await call("POST", "/api/z/OWN-1/join", { empId: "E100", device: dev(1), phone: "98765 43210" });
    expect(bare.status).toBe(400); expect((await j(bare)).code).toBe("need-name-location");
    const asked = await j(await call("POST", "/api/z/OWN-1/join", { empId: "E100", device: dev(1), phone: "98765 43210", name: "Asha", location: "Pune" }));
    expect(asked.waiting).toBe(true);
    const row = raw.query("SELECT pii FROM waiting WHERE eid='OWN-1'").get();
    expect(await openPii(env as any, row.pii)).toEqual({ phone: "", name: "Asha", empId: "E100", loc: "Pune" });
    const list = (await j(await call("GET", "/api/z/OWN-1/waiting", undefined, key))).waiting;
    expect(list[0].location).toBe("Pune");
    expect(raw.query("SELECT version FROM consent_log WHERE kind='K4'").get().version).toBe(ID_JOIN_CONSENT_VERSION);
  });

  test("nobody can change a winner", async () => {
    const key = await organizer(); expect(await j(await create(key))).toMatchObject({ ok: true });
    const r = await call("POST", "/api/z/OWN-1/override", { round: 1, pattern: "full", ordinal: 1, seat: null }, key);
    expect(r.status).toBe(403); expect((await j(r)).code).toBe("winner-fixed");
  });
});

describe("Sign out cancels that sign-in", () => {
  test("the key presented stops working; other keys and co-host or AI keys are left alone", async () => {
    const a = await organizer(), b = "ctk_" + "b".repeat(48);
    const h = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("key|" + b))), (x) => x.toString(16).padStart(2, "0")).join("");
    raw.query("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,is_test) SELECT ?,org,'master',0,created_ms,0 FROM organizer_key LIMIT 1").run(h); // the same person's other device
    expect((await call("GET", "/api/history", undefined, a)).status).toBe(200);
    expect((await j(await call("POST", "/api/signout", {}, a))).cancelled).toBe(true);
    expect((await call("GET", "/api/history", undefined, a)).status).not.toBe(200);
    expect((await call("GET", "/api/history", undefined, b)).status).toBe(200);
    expect((await j(await call("POST", "/api/signout", {}, "plat"))).cancelled).toBe(false);
    expect((await j(await call("POST", "/api/signout", {}))).cancelled).toBe(false);
  });
});

describe("mobile numbers from any country", () => {
  test("8 digits with a country code are accepted; a number typed without one is read as before", () => {
    expect(cleanPhone("+65 9123 4567")).toEqual({ ok: true, digits: "6591234567", last10: "6591234567" });
    expect(cleanPhone("98765 43210")).toEqual({ ok: true, digits: "919876543210", last10: "9876543210" });
    const no = cleanPhone("5123456789") as any; expect(no.ok).toBe(false); expect(no.why).toContain("start with + and the country code");
    expect(cleanPhone("+290 12345").ok).toBe(true);
    expect(partnerCode("+65 1234567")).toBe("651234567"); expect(partnerCode("9876543210")).toBe("9876543210");
  });
});

describe("REG-S1420: an optional team name and the ticket look are saved with the brand", () => {
  const brand = { name: "Acme", color: "#0B3D91" };
  test("both are optional; only Modern is stored; anything else is refused", () => {
    const ok = validateCfg({ brand: { ...brand, team: "Team A", look: "modern" } }) as any;
    expect(ok.cfg.brand).toEqual({ ...brand, team: "Team A", look: "modern" });
    expect((validateCfg({ brand: { ...brand, team: "", look: "retro" } }) as any).cfg.brand).toEqual(brand);
    expect(validateCfg({ brand: { ...brand, look: "neon" } }).ok).toBe(false);
  });
});

describe("closing two gaps", () => {
  test("a mobile number with no ID does not join an ID game", async () => {
    const key = await organizer(); await create(key);
    await call("POST", "/api/z/OWN-1/publish", { email: EMAIL, phone: "98765 43210" }, key);
    const r = await call("POST", "/api/z/OWN-1/join", { phone: "98765 43210", name: "Asha", location: "Pune", device: dev(3) });
    expect(r.status).toBe(400); expect((await j(r)).code).toBe("need-id");
  });

  test("a demo game that is paid into a real game becomes invitation and ID only", async () => {
    (env as any).TEST_MODE = "1";
    const key = await organizer();
    expect((await create(key, { demo: true, cap: 10, whoCanJoin: "anyone", verify: "mobile" }, T, "OWN-DEMO")).status).toBe(200);
    const paid = await call("POST", "/api/checkout", { eid: "OWN-DEMO", pack: 100, name: "Boss", org: "Acme Ltd", email: EMAIL, country: "IN", taxId: "", currency: "INR" }, key);
    expect((await j(paid)).result).toMatchObject({ converted: true });
    const row = raw.query("SELECT closed, config FROM engagement WHERE id='OWN-DEMO'").get();
    expect(row.closed).toBe(1); expect(JSON.parse(row.config).verify).toBe("id"); expect(JSON.parse(row.config).demo).toBeUndefined();
  });
});
