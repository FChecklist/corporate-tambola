// Project CORP_TAMBOLA, Housie 1.17.16, change CHG-CORP-20261214-69 (13 Dec 2026).
// Now each network has its own daily allowance per route. The vote route is exercised by the paid-pack test and its pack-0 control (the join limit's network key), and a refusal is a calm 429 "busy".
// A request is charged only when it changed something: a claim only when it stored a new claim, a vote or an over only when counted. Repeats, no-ops and junk are free.
// The check-in and bogey routes are not capped: their writes are already bounded per ticket by the routes themselves. The master console bridge is not capped (server to server, keyed).
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { deviceOf } from "./device";
import { type Env, WRITE_PER_IP_DAY, writeOverLimit, writeOverFull, writeCharge, DAY_LIMIT_MSG, secsToUtcMidnight } from "../src/worker";
import { handle } from "./with-terms";
import type { PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const H = 3_600_000;
const DAY = 86_400_000;
const DEFAULT_CAPS = { ...WRITE_PER_IP_DAY };
afterEach(() => Object.assign(WRITE_PER_IP_DAY, DEFAULT_CAPS)); // restore the real figures after each test (13 Dec 2026)
let env: PayEnv;
let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env as Env, now);
const j = async (r: Response) => (await r.json()) as any;
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const req = (ip: string) => new Request("http://x/", { headers: { "cf-connecting-ip": ip } });
const BUSY = { error: DAY_LIMIT_MSG + " Your report was NOT counted.", code: "busy" }; // 16 Dec 2026 (PM decision M2): the honest daily-limit text

// A published game that is not yet locked (it starts an hour after T), so the joins below reach their own checks.
async function published(id: string) {
  const x = await j(await call("POST", "/api/start", { email: "boss" + id + "@acme.com" }, { "cf-connecting-ip": "10.2.0." + id.length }));
  const h = { "x-organizer": x.token as string };
  await call("POST", "/api/z", { id, startRound: roundAt(T) + 1200, callSeconds: 6, cap: 500 }, h);
  await call("POST", "/api/z/" + id + "/publish", { email: "boss" + id + "@acme.com", phone: "98765 43210" }, h);
  return h;
}

beforeEach(() => {
  Object.assign(WRITE_PER_IP_DAY, DEFAULT_CAPS); // every test starts from the real figures
  const d = makeD1();
  raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "k", TEST_OPEN_JOIN: "1" } as PayEnv;
});

describe("claims: a 503 from the shared budget charges the rows stored before it", () => {
  test("the shared budget runs out after 3 of 7 new rows: 503 with stored 3, and the counter goes up by 3", async () => {
    WRITE_PER_IP_DAY.claims = 100;
    await published("WRC-6");
    const dev = deviceOf("9877777777");
    const pid = (await j(await call("POST", "/api/z/WRC-6/join", { phone: "9877777777", name: "Kiran", device: dev }, { "cf-connecting-ip": "7.7.7.7" }))).pid as string;
    expect(typeof pid).toBe("string");
    const used = Number((raw.query("SELECT COALESCE(SUM(writes),0) AS w FROM usage").get() as any).w);
    env.DAILY_WRITE_BUDGET = String(used + 3); // three rows fit in the shared budget, the fourth does not
    const pats = ["early5", "early7", "early10", "top", "mid", "bot", "twolines"];
    const r = await call("POST", "/api/z/WRC-6/claims", { pid, device: dev, claims: pats.map((p) => ({ pattern: p, idx: 3 })) }, { "cf-connecting-ip": "7.7.7.7" });
    expect(r.status).toBe(503);
    expect(await j(r)).toMatchObject({ stored: 3 });
    expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/claims/%'").all()).toEqual([{ v: "3" }]); // the counter went up by the 3 rows stored
  });
});

describe("claims: a POST is charged by the rows it stores", () => {
  test("a POST of 7 new claims stores 7 and adds 7 to the counter; the next new claim from that network is refused calmly", async () => {
    WRITE_PER_IP_DAY.claims = 7;
    await published("WRC-5");
    const dev = deviceOf("9866666666");
    const pid = (await j(await call("POST", "/api/z/WRC-5/join", { phone: "9866666666", name: "Meena", device: dev }, { "cf-connecting-ip": "6.6.6.6" }))).pid as string;
    expect(typeof pid).toBe("string");
    const pats = ["early5", "early7", "early10", "top", "mid", "bot", "twolines"];
    const seven = await call("POST", "/api/z/WRC-5/claims", { pid, device: dev, claims: pats.map((p) => ({ pattern: p, idx: 3 })) }, { "cf-connecting-ip": "6.6.6.6" });
    expect(seven.status).toBe(200);
    expect(await j(seven)).toMatchObject({ ok: true, stored: 7 });
    expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/claims/%'").all()).toEqual([{ v: "7" }]); // the counter went up by the 7 stored rows
    const r = await call("POST", "/api/z/WRC-5/claims", { pid, device: dev, claims: [{ pattern: "topbottom", idx: 3 }] }, { "cf-connecting-ip": "6.6.6.6" });
    expect(r.status).toBe(429);
    expect(await j(r)).toEqual({ error: DAY_LIMIT_MSG + " Your claim was NOT recorded.", code: "busy", stored: 0 });
  });
});


describe("the counter: the office floor, no count on a refusal, the day rollover, fail-open", () => {
  test("a paid office's floor raises the allowance: with a floor of 3 the fourth call in a day is refused", async () => {
    WRITE_PER_IP_DAY.claims = 1;
    const results: boolean[] = [];
    for (let i = 0; i < 4; i++) results.push(await writeOverLimit(env, req("5.5.5.5"), T, "claims", 3));
    expect(results).toEqual([false, false, false, true]);
  });

  test("a refused call is not counted: the stored count stops at the allowance", async () => {
    WRITE_PER_IP_DAY.claims = 3;
    for (let i = 0; i < 6; i++) await writeOverLimit(env, req("5.5.5.5"), T, "claims");
    expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/claims/%'").get()).toEqual({ v: "3" });
    expect(await writeOverFull(env, req("5.5.5.5"), T, "claims")).toBe(true);
  });

  test("the allowance starts again on a new day", async () => {
    WRITE_PER_IP_DAY.claims = 1;
    expect(await writeOverLimit(env, req("6.6.6.6"), T, "claims")).toBe(false);
    expect(await writeOverLimit(env, req("6.6.6.6"), T, "claims")).toBe(true);
    expect(await writeOverLimit(env, req("6.6.6.6"), T + DAY, "claims")).toBe(false);
  });

  test("fail-open: a counter that cannot be read or written never blocks a person", async () => {
    const broken = { DB: { prepare: () => { throw new Error("database down"); } } } as any;
    expect(await writeOverFull(broken, req("7.7.7.7"), T, "claims")).toBe(false);
    expect(await writeOverLimit(broken, req("7.7.7.7"), T, "claims")).toBe(false);
    await writeCharge(broken, req("7.7.7.7"), T, "claims"); // must not throw
  });
});

describe("claims: junk and repeats are free; a new stored claim uses the network's allowance; the refusal is calm", () => {
  test("junk posts use none; a repeat of a stored claim is a no-op; a second network's new claims are stored and charged; the next new claim from the first network is refused calmly", async () => {
    WRITE_PER_IP_DAY.claims = 2;
    await published("WRC-1");
    const dev = deviceOf("9811111111");
    const pid = (await j(await call("POST", "/api/z/WRC-1/join", { phone: "9811111111", name: "Asha", device: dev }, { "cf-connecting-ip": "1.1.1.1" }))).pid as string;
    expect(typeof pid).toBe("string");
    const counts = () => raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/claims/%' ORDER BY v").all();
    const junk = () => call("POST", "/api/z/WRC-1/claims", { pid: "nobody", device: dev, claims: [{ pattern: "early5", idx: 3 }] }, { "cf-connecting-ip": "2.2.2.2" });
    for (let i = 0; i < 3; i++) expect((await junk()).status).toBe(403); // never 429: junk is not charged
    expect(counts()).toEqual([]);
    const post = (ip: string, pattern: string, idx: number) => call("POST", "/api/z/WRC-1/claims", { pid, device: dev, claims: [{ pattern, idx }] }, { "cf-connecting-ip": ip });
    expect(await j(await post("2.2.2.2", "early5", 3))).toMatchObject({ ok: true, stored: 1 }); // a new claim: stored and charged once
    expect(counts()).toEqual([{ v: "1" }]);
    for (let i = 0; i < 5; i++) expect(await j(await post("2.2.2.2", "early5", 3))).toMatchObject({ ok: true, stored: 0 }); // the same claim again: a no-op, not charged
    expect(counts()).toEqual([{ v: "1" }]);
    expect(await j(await post("3.3.3.3", "top", 3))).toMatchObject({ ok: true, stored: 1 }); // a new claim from another network: stored, charged to that network
    expect(counts()).toEqual([{ v: "1" }, { v: "1" }]);
    expect(await j(await post("2.2.2.2", "mid", 3))).toMatchObject({ ok: true, stored: 1 }); // the first network's second new claim: charged, its allowance of 2 is used up
    expect(counts()).toEqual([{ v: "1" }, { v: "2" }]);
    expect(await writeOverFull(env, req("2.2.2.2"), T, "claims")).toBe(true); // the first network holds its 2 charges: full
    expect(await writeOverFull(env, req("3.3.3.3"), T, "claims")).toBe(false); // the second network holds 1 charge: not full
    const r = await post("2.2.2.2", "bot", 3); // a third new claim from the first network: refused calmly
    expect(r.status).toBe(429);
    expect(await j(r)).toEqual({ error: DAY_LIMIT_MSG + " Your claim was NOT recorded.", code: "busy", stored: 0 });
  });
});

describe("over: a no-op over is not charged; one counted over is; the next is refused calmly", () => {
  test("over before the game ended repeated many times is not charged; one counted over is; a repeat from the same phone gets the calm 429 once the network allowance of 1 is used up", async () => {
    WRITE_PER_IP_DAY.over = 1;
    await published("WRC-2");
    const dev = deviceOf("9822222222");
    const join = await call("POST", "/api/z/WRC-2/join", { phone: "9822222222", name: "Ravi", device: dev }, { "cf-connecting-ip": "4.4.4.4" });
    const pid = (await j(join)).pid as string;
    expect(typeof pid).toBe("string");
    for (let i = 0; i < 5; i++) expect(await j(await call("POST", "/api/z/WRC-2/over", { pid, device: dev }, { "cf-connecting-ip": "4.4.4.4" }, T))).toEqual({ ok: true, counted: false });
    expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/over/%'").get()).toBe(null);
    const later = T + 2 * H; // the game has started by then, so the report is counted
    const over = () => call("POST", "/api/z/WRC-2/over", { pid, device: dev }, { "cf-connecting-ip": "4.4.4.4" }, later);
    const first = await over();
    expect(first.status).toBe(200);
    expect(await j(first)).toEqual({ ok: true, counted: true });
    const second = await over();
    expect(second.status).toBe(429);
    expect(await j(second)).toEqual(BUSY);
    expect(second.headers.get("retry-after")).toBe(String(secsToUtcMidnight(later))); // the real seconds to the next UTC midnight
    expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/over/%'").get()).toEqual({ v: "1" });
  });
});

describe("vote: a paid pack and a pack-0 office both pass 308 counted POSTs (the base is 1000 counted rows a UTC day, 16 Dec 2026)", () => {
  async function run(pack: number | null, id: string) {
    await published(id);
    if (pack !== null && pack > 0) raw.run("INSERT INTO entitlement(id,org,pack,payment_id,eid,created_ms) VALUES(?,?,?,?,?,?)", ["ent-" + id, "org-" + id, pack, "test", id, T]); // a bought pack lifts the vote floor (14 Dec 2026)
    const seats: { pid: string; dev: string }[] = [];
    for (let i = 0; i < 44; i++) {
      const phone = "9" + String(700000000 + i);
      const dev = deviceOf(phone);
      const pid = (await j(await call("POST", "/api/z/" + id + "/join", { phone, name: "S" + i, device: dev }, { "cf-connecting-ip": "5.5.5.5" }))).pid as string;
      seats.push({ pid, dev });
    }
    raw.run("UPDATE engagement SET start_round=? WHERE id=?", [roundAt(T) - 30000, id]); // the numbers have been called by now: a vote on a number not yet called is not counted (audit HSE-09)
    const keys = ["early5","top","mid","bot","corners","star","full"];
    const statuses: number[] = [];
    for (const key of keys) for (const s of seats) { // one new counted row per seat per house (valid default keys only)
      const r = await call("POST", "/api/z/" + id + "/vote", { pid: s.pid, device: s.dev, results: [{ pattern: key, ordinal: 1, round: 1, idx: 3, pids: [s.pid] }] }, { "cf-connecting-ip": "5.5.5.5" });
      statuses.push(r.status);
    }
    return statuses;
  }
  test("a 100-seat paid office sends 308 counted POSTs; none is refused busy and the counter holds them all", async () => {
    const st = await run(100, "WRC-8");
    expect(st.length).toBe(308);
    expect(st.every((s) => s === 200)).toBe(true);
    expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/vote/%'").get()).toEqual({ v: "308" });
  });
  test("control: a pack-0 office also passes its 308 counted POSTs (under the base of 1000 rows)", async () => {
    const st = await run(null, "WRC-9");
    expect(st.length).toBe(308);
    expect(st.every((s) => s === 200)).toBe(true);
    expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/vote/%'").get()).toEqual({ v: "308" });
  });
  test("the base vote allowance is 1000 counted rows a day (pinned figure; the 1001st row is refused in votes-stall-10x5x7.test.ts)", () => {
    expect(DEFAULT_CAPS.vote).toBe(1000);
  });
});
