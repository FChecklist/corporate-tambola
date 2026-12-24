// Project CORP_TAMBOLA, Housie 1.17.16, change CHG-CORP-20261214-69 (13 Dec 2026).
// Without this, one person could store a row for every number (90) of every house (about 20) in every round (5): far more than the office's floor, each row charged.
// This test drives the real claims route and checks that junk rows for numbers the person never won are refused and not stored.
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
  const x = await j(await call("POST", "/api/start", { email: "boss" + id + "@acme.com" }, { "cf-connecting-ip": "10.3.0." + id.length }));
  const h = { "x-organizer": x.token as string };
  await call("POST", "/api/z", { id, startRound: roundAt(T) + 1200, callSeconds: 6, cap: 500 }, h);
  await call("POST", "/api/z/" + id + "/publish", { email: "boss" + id + "@acme.com", phone: "98765 43210" }, h);
  return h;
}

beforeEach(() => {
  const d = makeD1();
  raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "k", TEST_OPEN_JOIN: "1" } as PayEnv;
  WRITE_PER_IP_DAY.claims = 2000;
});

test("junk rows: a person with one ticket stores one claim per house and round, plus one extra call (D-22); the other numbers are refused and not stored", async () => {
  await published("PTB-1");
  const dev = deviceOf("9811111111");
  const pid = (await j(await call("POST", "/api/z/PTB-1/join", { phone: "9811111111", name: "Asha", device: dev }, { "cf-connecting-ip": "11.1.1.1" }))).pid as string;
  expect(typeof pid).toBe("string");
  // three numbers of the same house in the same round: the game allows one claim per ticket (one ticket here)
  await call("POST", "/api/z/PTB-1/claims", { pid, device: dev, claims: [{ pattern: "top", idx: 3 }, { pattern: "top", idx: 4 }, { pattern: "top", idx: 5 }] }, { "cf-connecting-ip": "11.1.1.1" });
  const n = Number((raw.query("SELECT COUNT(*) AS c FROM claim WHERE eid='PTB-1'").get() as any).c);
  expect(n).toBe(2); // the first claim and CLAIM_EXTRAS = 1, never one row per number
});

test("house, house@1 and house@2 are one house for the bound: a 1-ticket person stores one of the three", async () => {
  await published("PTB-2");
  const dev = deviceOf("9811111112");
  const pid = (await j(await call("POST", "/api/z/PTB-2/join", { phone: "9811111112", name: "Ravi", device: dev }, { "cf-connecting-ip": "11.1.1.2" }))).pid as string;
  await call("POST", "/api/z/PTB-2/claims", { pid, device: dev, claims: [{ pattern: "top", idx: 3 }, { pattern: "top@1", idx: 4 }, { pattern: "top@2", idx: 5 }] }, { "cf-connecting-ip": "11.1.1.2" });
  const n = Number((raw.query("SELECT COUNT(*) AS c FROM claim WHERE eid='PTB-2'").get() as any).c);
  expect(n).toBe(1);
});
