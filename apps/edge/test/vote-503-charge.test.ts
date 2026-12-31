// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 14 Dec 2026.
// Route-level test (audit B, 13 Dec 2026): a vote POST refused with 503 after some rows were counted is charged for exactly those rows,
// and a successful vote POST is charged once, as before.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { deviceOf } from "./device";
import { type Env, WRITE_PER_IP_DAY } from "../src/worker";
const ORIG_CAPS = { ...WRITE_PER_IP_DAY };
afterEach(() => Object.assign(WRITE_PER_IP_DAY, ORIG_CAPS)); // restore the real figures after each test (13 Dec 2026)
import { handle } from "./with-terms";
import type { PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
let env: PayEnv;
let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env as Env, now);
const j = async (r: Response) => (await r.json()) as any;
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;

async function published(id: string) {
  const x = await j(await call("POST", "/api/start", { email: "boss" + id + "@acme.com" }, { "cf-connecting-ip": "10.5.0." + id.length }));
  const h = { "x-organizer": x.token as string };
  await call("POST", "/api/z", { id, startRound: roundAt(T) + 1200, callSeconds: 6, cap: 500 }, h);
  await call("POST", "/api/z/" + id + "/publish", { email: "boss" + id + "@acme.com", phone: "98765 43210" }, h);
  return h;
}

beforeEach(() => {
  const d = makeD1();
  raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "k", TEST_OPEN_JOIN: "1" } as PayEnv;
});

/** One participant, joined on a published game. */
async function seat(id: string, phone: string) {
  await published(id);
  const dev = deviceOf(phone);
  const pid = (await j(await call("POST", "/api/z/" + id + "/join", { phone, name: "Vikram", device: dev }, { "cf-connecting-ip": "4.4.4.4" }))).pid as string;
  expect(typeof pid).toBe("string");
  raw.run("UPDATE engagement SET start_round=? WHERE id=?", [roundAt(T) - 30000, id]); // the numbers have been called by now: a vote on a number not yet called is not counted (audit HSE-09)
  return { pid, dev };
}

/** A vote POST with one counted row per key (the default keys, ordinal 1, round 1, number 3). */
function votePost(id: string, s: { pid: string; dev: string }, keys: string[]) {
  return call("POST", "/api/z/" + id + "/vote", { pid: s.pid, device: s.dev, results: keys.map((pattern) => ({ pattern, ordinal: 1, round: 1, idx: 3, pids: [s.pid] })) }, { "cf-connecting-ip": "4.4.4.4" });
}

test("a vote refused with 503 after two rows were counted is charged for those two rows", async () => {
  const s = await seat("VCH-1", "9833333331");
  const used = Number((raw.query("SELECT COALESCE(SUM(writes),0) AS w FROM usage").get() as any).w);
  env.DAILY_WRITE_BUDGET = String(used + 6); // two rows fit in the shared budget (3 each), the third does not
  const r = await votePost("VCH-1", s, ["early5", "top", "mid"]);
  expect(r.status).toBe(503);
  expect(await j(r)).toMatchObject({ counted: 2 });
  expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/vote/%'").all()).toEqual([{ v: "2" }]); // charged by the two counted rows
});

test("a successful vote POST is charged per counted row (two rows counted: charged 2)", async () => {
  const s = await seat("VCH-2", "9833333332");
  const r = await votePost("VCH-2", s, ["early5", "top"]);
  expect(r.status).toBe(200);
  expect(await j(r)).toMatchObject({ counted: 2 });
  expect(raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/vote/%'").all()).toEqual([{ v: "2" }]); // charged per counted row (AZ2 m2)
});

test("a vote refused by the network allowance answers the honest daily-limit 429 with Retry-After = seconds to midnight UTC (14 Dec 2026; text and wait 16 Dec 2026)", async () => {
  const s = await seat("VCH-3", "9833333333");
  const first = await votePost("VCH-3", s, ["early5"]);
  expect(first.status).toBe(200);
  raw.run("UPDATE kv SET v=? WHERE k LIKE 'wlim/vote/%'", ["20000"]); // this game has cap 500 seats, so its floor is 40 x 500 = 20000 (17 Dec 2026): the network has used it all today
  const second = await votePost("VCH-3", s, ["top"]);
  expect(second.status).toBe(429);
  expect(await j(second)).toEqual({ error: "Daily limit reached from this network; try again after midnight UTC. Your vote was NOT counted.", code: "busy" });
  expect(second.headers.get("retry-after")).toBe("50400"); // the request is at 10:00 UTC: 14 hours to the next midnight
});

