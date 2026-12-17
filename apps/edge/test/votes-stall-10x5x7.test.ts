// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 16 Dec 2026.
// Pins the stall that CHANGELOG 1.17.16 states (option c: the base is NOT changed; owner decision pending):
// 10 phones on ONE address, 5 rounds, 7 houses = 35 results, each phone votes on every result = 350 counted rows.
// The base vote allowance is 300 a day per address (no bought pack), so the last 50 rows get the calm 429 busy answer.
import { expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(120_000);
import { deviceOf } from "./device";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const call = (env: Env, method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;

test("10 phones on one address, 5 rounds, 7 houses: 350 counted vote rows, the first 300 stored, the rest the calm 429 (the documented stall)", async () => {
  const d = makeD1();
  const env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "a-test-only-key", TEST_OPEN_JOIN: "1" } as unknown as Env;
  const x = await j(await call(env, "POST", "/api/start", { email: "bossstall@acme.com" }, { "cf-connecting-ip": "10.8.0.1" }));
  const h = { "x-organizer": x.token as string };
  await call(env, "POST", "/api/z", { id: "STL-1", startRound: roundAt(T) + 1200, callSeconds: 6, cap: 500, rounds: 5 }, h);
  await call(env, "POST", "/api/z/STL-1/publish", { email: "bossstall@acme.com", phone: "98765 43210" }, h);
  const seats: { pid: string; dev: string }[] = [];
  for (let i = 0; i < 10; i++) {
    const phone = "9" + String(811111100 + i); const dev = deviceOf(phone);
    const pid = (await j(await call(env, "POST", "/api/z/STL-1/join", { phone, name: "P" + i, device: dev }, { "cf-connecting-ip": "5.5.5.5" }))).pid as string;
    expect(typeof pid).toBe("string"); seats.push({ pid, dev });
  }
  const houses = ["early5", "top", "mid", "bot", "corners", "star", "full"];
  const statuses: number[] = [];
  for (let round = 1; round <= 5; round++) for (const key of houses) for (const s of seats) {
    const r = await call(env, "POST", "/api/z/STL-1/vote", { pid: s.pid, device: s.dev, results: [{ pattern: key, ordinal: 1, round, idx: 3, pids: [s.pid] }] }, { "cf-connecting-ip": "5.5.5.5" });
    statuses.push(r.status);
  }
  expect(statuses.length).toBe(350);
  expect(statuses.filter((s) => s === 200).length).toBe(300);
  expect(statuses.filter((s) => s === 429).length).toBe(50);
  expect(statuses.slice(300).every((s) => s === 429)).toBe(true);
});
