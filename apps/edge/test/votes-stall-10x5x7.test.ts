// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 16 Dec 2026.
// Pins the vote allowance after the PM decision M2 (16 Dec 2026): 1000 COUNTED ROWS a network a UTC day (soft cap; it was 300 POSTs).
// The stall case from CHANGELOG 1.17.16: 10 phones on ONE address, 5 rounds, 7 houses = 35 results, each phone votes on every result = 350 rows.
// Those 350 all succeed. A larger game on the same address (30 phones = 1050 rows in all) shows the 1001st counted row is refused with the honest daily-limit 429.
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

test("10 phones on one address, 5 rounds, 7 houses: 350 counted vote rows all pass; the 1001st counted row on the same address is refused with the daily-limit 429 (PM decision M2, 16 Dec 2026)", async () => {
  const d = makeD1();
  const env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "a-test-only-key", TEST_OPEN_JOIN: "1" } as unknown as Env;
  const x = await j(await call(env, "POST", "/api/start", { email: "bossstall@acme.com" }, { "cf-connecting-ip": "10.8.0.1" }));
  const h = { "x-organizer": x.token as string };
  await call(env, "POST", "/api/z", { id: "STL-1", startRound: roundAt(T) + 1200, callSeconds: 6, cap: 500, rounds: 5 }, h);
  await call(env, "POST", "/api/z/STL-1/publish", { email: "bossstall@acme.com", phone: "98765 43210" }, h);
  // Each phone joins from its own address (the join limit is per address); every vote comes from the one shared address 5.5.5.5.
  const seats: { pid: string; dev: string }[] = [];
  for (let i = 0; i < 30; i++) {
    const phone = "9" + String(811111100 + i); const dev = deviceOf(phone);
    const pid = (await j(await call(env, "POST", "/api/z/STL-1/join", { phone, name: "P" + i, device: dev }, { "cf-connecting-ip": "6.6.0." + i }))).pid as string;
    expect(typeof pid).toBe("string"); seats.push({ pid, dev });
  }
  const houses = ["early5", "top", "mid", "bot", "corners", "star", "full"];
  const statuses: number[] = [];
  let firstRefused: Response | null = null;
  const voteAll = async (who: { pid: string; dev: string }[]) => {
    for (let round = 1; round <= 5; round++) for (const key of houses) for (const s of who) {
      const r = await call(env, "POST", "/api/z/STL-1/vote", { pid: s.pid, device: s.dev, results: [{ pattern: key, ordinal: 1, round, idx: 3, pids: [s.pid] }] }, { "cf-connecting-ip": "5.5.5.5" });
      statuses.push(r.status);
      if (r.status === 429 && !firstRefused) firstRefused = r.clone();
    }
  };
  await voteAll(seats.slice(0, 10));
  expect(statuses.length).toBe(350);
  expect(statuses.every((s) => s === 200)).toBe(true); // the 10-phone stall: all 350 rows pass the 1000-row allowance
  await voteAll(seats.slice(10));
  expect(statuses.length).toBe(1050);
  expect(statuses.slice(0, 1000).every((s) => s === 200)).toBe(true); // rows 1 to 1000 pass
  expect(statuses.slice(1000).every((s) => s === 429)).toBe(true); // the 1001st row and after are refused
  const refused = firstRefused as unknown as Response;
  expect(await j(refused)).toEqual({ error: DAY_LIMIT_MSG, code: "busy" });
  expect(refused.headers.get("retry-after")).toBe("50400"); // 10:00 UTC: 14 hours to the next midnight, not 600
  expect(d.raw.query("SELECT v FROM kv WHERE k LIKE 'wlim/vote/%'").all()).toEqual([{ v: "1000" }]); // only the 1000 counted rows are charged
});
