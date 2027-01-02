// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 17 Dec 2026.
// The vote allowance a UTC day is max(1000, 40 x seats) counted rows per network (PM decision, 17 Dec 2026). Seats = the game's cap.
// The stall case from CHANGELOG 1.17.16: a 10-seat game, 10 phones on ONE address, 5 rounds, 7 houses = 35 results, each phone votes on every result = 350 rows. All 350 pass.
// The 1001st counted row on the same address is refused: the counter is moved to 1000 directly (the real key is a keyed hash; the test reads the row back from the table).
import { expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(120_000);
import { deviceOf } from "./device";
import { type Env, DAY_LIMIT_MSG } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const call = (env: Env, method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;

test("10 phones on one address, 5 rounds, 7 houses: 350 counted vote rows all pass; the 1001st counted row on the address is refused with the daily-limit 429 (17 Dec 2026)", async () => {
  const d = makeD1();
  const env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "a-test-only-key", TEST_OPEN_JOIN: "1" } as unknown as Env;
  const x = await j(await call(env, "POST", "/api/start", { email: "bossstall@acme.com" }, { "cf-connecting-ip": "10.8.0.1" }));
  const h = { "x-organizer": x.token as string };
  await call(env, "POST", "/api/z", { id: "STL-1", startRound: roundAt(T) + 1200, callSeconds: 6, cap: 10, rounds: 5 }, h);
  await call(env, "POST", "/api/z/STL-1/publish", { email: "bossstall@acme.com", phone: "98765 43210" }, h);
  const seats: { pid: string; dev: string }[] = [];
  for (let i = 0; i < 10; i++) {
    const phone = "9" + String(811111100 + i); const dev = deviceOf(phone);
    const pid = (await j(await call(env, "POST", "/api/z/STL-1/join", { phone, name: "P" + i, device: dev }, { "cf-connecting-ip": "6.6.0." + i }))).pid as string;
    expect(typeof pid).toBe("string"); seats.push({ pid, dev });
  }
  d.raw.run("UPDATE engagement SET start_round=? WHERE id=?", [roundAt(T) - 30000, "STL-1"]); // the numbers have been called by now: a vote on a number not yet called is not counted (audit HSE-09)
  const houses = ["early5", "top", "mid", "bot", "corners", "star", "full"];
  const statuses: number[] = [];
  for (let round = 1; round <= 5; round++) for (const key of houses) for (const s of seats) {
    const r = await call(env, "POST", "/api/z/STL-1/vote", { pid: s.pid, device: s.dev, results: [{ pattern: key, ordinal: 1, round, idx: 3, pids: [s.pid] }] }, { "cf-connecting-ip": "5.5.5.5" });
    statuses.push(r.status);
  }
  expect(statuses.length).toBe(350);
  expect(statuses.every((s) => s === 200)).toBe(true); // the stall case: all 350 rows pass
  const rows = d.raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/vote/%'").all() as { v: string }[];
  expect(rows).toEqual([{ v: "350" }]);
  d.raw.run("UPDATE kv SET v=? WHERE k LIKE 'wlim/vote/%'", ["1000"]); // the base: 1000 counted rows a UTC day (a 10-seat game: 40 x 10 = 400, so the base applies)
  const refused = await call(env, "POST", "/api/z/STL-1/vote", { pid: seats[0]!.pid, device: seats[0]!.dev, results: [{ pattern: "early5", ordinal: 1, round: 1, idx: 3, pids: [seats[0]!.pid] }] }, { "cf-connecting-ip": "5.5.5.5" });
  expect(refused.status).toBe(429); // the 1001st counted row
  expect(await j(refused)).toEqual({ error: DAY_LIMIT_MSG + " Your vote was NOT counted.", code: "busy" });
  expect(refused.headers.get("retry-after")).toBe("50400"); // 10:00 UTC: 14 hours to the next midnight
});
