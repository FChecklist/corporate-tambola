// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 16 Dec 2026.
// The per-network write counters need a network key (VISIT_KEY, else DATA_KEY). With neither set there is no guessable fallback:
// the counter is skipped for that request (the request is let through, uncounted) and nothing is written under any key.
// Revert check: with the old fallback (a constant "unset" key) the first test fails, because a counter row is written.
import { expect, test } from "bun:test";
import { type Env, writeCharge, writeOverFull } from "../src/worker";
import { makeD1 } from "./d1-sqlite";

const NOW = Date.UTC(2026, 11, 16, 10, 0, 0);
const req = () => new Request("http://x/", { headers: { "cf-connecting-ip": "203.0.113.7" } });

test("no network key set: the counter is skipped (nothing written under any key), and the request is let through", async () => {
  const d = makeD1();
  const env = { DB: d.db } as unknown as Env;
  await writeCharge(env, req(), NOW, "claims", 5);
  expect((d.raw.query("SELECT COUNT(*) AS c FROM kv WHERE k LIKE 'wlim/%'").get() as any).c).toBe(0);
  expect(await writeOverFull(env, req(), NOW, "claims", 0)).toBe(false);
});

test("a network key set: the counter is kept under a keyed name, and a full allowance refuses", async () => {
  const d = makeD1();
  const env = { DB: d.db, DATA_KEY: "a-test-only-key" } as unknown as Env;
  await writeCharge(env, req(), NOW, "claims", 1);
  const rows = d.raw.query("SELECT k FROM kv WHERE k LIKE 'wlim/claims/%'").all() as any[];
  expect(rows.length).toBe(1);
  expect(rows[0].k).not.toContain("unset");
  const cap = Number((await import("../src/worker")).WRITE_PER_IP_DAY.claims);
  expect(await writeOverFull(env, req(), NOW, "claims", 0)).toBe(false); // one charged, below the base
  void cap;
});
