// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 17 Dec 2026.
// Audit P05-A2 F2 and the PM decision: the vote allowance a UTC day is max(1000, 40 x seats) counted rows per network.
// Seats = the game's cap. The counter is moved to the edge of each allowance directly (the real key is a keyed hash, so the test reads it back from the table).
import { describe, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { deviceOf } from "./device";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import type { PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const j = async (r: Response) => (await r.json()) as any;

async function gameWithSeat(cap: number) {
  const d = makeD1();
  const env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "a-test-only-key", TEST_OPEN_JOIN: "1" } as unknown as PayEnv;
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env as Env, T);
  const id = "SEAT" + cap;
  const x = await j(await call("POST", "/api/start", { email: "boss" + id + "@acme.com" }, { "cf-connecting-ip": "10.9.0." + cap }));
  const h = { "x-organizer": x.token as string };
  await call("POST", "/api/z", { id, startRound: roundAt(T) + 1200, callSeconds: 6, cap, rounds: 5 }, h);
  await call("POST", "/api/z/" + id + "/publish", { email: "boss" + id + "@acme.com", phone: "98765 43210" }, h);
  const phone = "9811111111", dev = deviceOf(phone);
  const pid = (await j(await call("POST", "/api/z/" + id + "/join", { phone, name: "Asha", device: dev }, { "cf-connecting-ip": "4.4.4.4" }))).pid as string;
  d.raw.run("UPDATE engagement SET start_round=? WHERE id=?", [roundAt(T) - 30000, id]); // the numbers have been called by now: a vote on a number not yet called is not counted (audit HSE-09)
  const vote = () => call("POST", "/api/z/" + id + "/vote", { pid, device: dev, results: [{ pattern: "early5", ordinal: 1, round: 1, idx: 3, pids: [pid] }] }, { "cf-connecting-ip": "5.5.5.5" });
  // the counter for this network (one row, written by the first counted vote)
  const setCounter = (v: number) => d.raw.run("UPDATE kv SET v=? WHERE k LIKE 'wlim/vote/%'", [String(v)]);
  return { vote, setCounter, raw: d.raw };
}

describe("the vote allowance is max(1000, 40 x seats) counted rows a UTC day (PM decision, 17 Dec 2026)", () => {
  for (const [seats, floor] of [[10, 1000], [30, 1200], [100, 4000]] as const) {
    test(`a ${seats}-seat game: the row below ${floor} passes, the row at ${floor} is refused with the daily-limit 429`, async () => {
      const g = await gameWithSeat(seats);
      expect((await g.vote()).status).toBe(200); // first row: the counter exists now
      g.setCounter(floor - 2);
      expect((await g.vote()).status).toBe(200); // counted row number floor-1
      g.setCounter(floor);
      const r = await g.vote(); // counted row number floor+1
      expect(r.status).toBe(429);
      expect(await j(r)).toEqual({ error: "Daily limit reached from this network; try again after midnight UTC. Your vote was NOT counted.", code: "busy" });
      expect(Number(r.headers.get("retry-after"))).toBe(50400); // 10:00 UTC
    });
  }
});
