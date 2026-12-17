// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 14 Dec 2026.
// The daily sweep purges the per-network write counters (wlim/) older than two days, and keeps today's.
import { beforeEach, expect, test } from "bun:test";
import { type Env, retentionSweep } from "../src/worker";
import { makeD1 } from "./d1-sqlite";

const NOW = Date.UTC(2026, 11, 14, 10, 0, 0);
let raw: ReturnType<typeof makeD1>["raw"];
let env: Env;
beforeEach(() => {
  const d = makeD1();
  raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test" } as Env;
});

test("the daily sweep purges an old wlim/ counter and keeps today's", async () => {
  raw.run("INSERT INTO kv(k,v) VALUES(?,?)", ["wlim/vote/2026-12-10/aaaaaaaaaaaaaaaa", "7"]);
  raw.run("INSERT INTO kv(k,v) VALUES(?,?)", ["wlim/vote/2026-12-14/bbbbbbbbbbbbbbbb", "3"]);
  await retentionSweep(env, NOW);
  const keys = (raw.query("SELECT k FROM kv WHERE k LIKE 'wlim/%'").all() as any[]).map((r) => r.k);
  expect(keys).toEqual(["wlim/vote/2026-12-14/bbbbbbbbbbbbbbbb"]);
});

test("the per-prefix passes: old start/ rows above the 2000-key pass do not starve the old wlim/ counter (14 Dec 2026)", async () => {
  for (let i = 0; i < 2100; i++) raw.run("INSERT INTO kv(k,v) VALUES(?,?)", ["start/2026-11-01/" + String(i).padStart(5, "0"), "1"]);
  raw.run("INSERT INTO kv(k,v) VALUES(?,?)", ["wlim/vote/2026-12-10/cccccccccccccccc", "9"]);
  await retentionSweep(env, NOW);
  const wlim = (raw.query("SELECT k FROM kv WHERE k LIKE 'wlim/%'").all() as any[]).length;
  expect(wlim).toBe(0);
});

test("retention: an old vote or over counter is purged even when many old claims counters sort first (15 Dec 2026, m4)", async () => {
  for (let i = 0; i < 2100; i++) raw.run("INSERT INTO kv(k,v) VALUES(?,?)", ["wlim/claims/2026-11-01/" + String(i).padStart(5, "0"), "1"]);
  raw.run("INSERT INTO kv(k,v) VALUES(?,?)", ["wlim/vote/2026-12-10/dddddddddddddddd", "9"]);
  raw.run("INSERT INTO kv(k,v) VALUES(?,?)", ["wlim/over/2026-12-10/eeeeeeeeeeeeeeee", "9"]);
  await retentionSweep(env, NOW);
  const left = (raw.query("SELECT k FROM kv WHERE k LIKE 'wlim/vote/%' OR k LIKE 'wlim/over/%'").all() as any[]).length;
  expect(left).toBe(0);
});

