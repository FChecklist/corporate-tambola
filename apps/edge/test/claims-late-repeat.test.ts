// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 15 Dec 2026.
// M1 (audit B, and the contract in claim-window.test.ts): a stored claim sent again after its late time is refused with 409 claim-late, the earlier row stays,
// nothing is charged, and the answer is given before the full-network 429.
// The harness (a running game, the claim rule's clock, the claim call) is the one in claim-window.test.ts.
// Revert check: with the old order (the late branch before the repeat check) this test fails on the counter and on the 429 assertion.
import { afterEach, beforeEach, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { withDevice } from "./device";
import { type Env, WRITE_PER_IP_DAY } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
import { nextMessage, publicKeyFromSecret, readPublished, signControlWithSecret, type KV } from "../../../packages/beacon/src/control";
import { callTimeMs } from "../src/lifecycle";
import { CLAIM_LATE_MSG } from "../src/modes";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const START = roundAt(T) + 2400;
const ORIG_CAPS = { ...WRITE_PER_IP_DAY };
let env: Env; let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: withDevice(method, path, body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;
const P = { "x-organizer": "plat" };
beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt", DATA_KEY: "a-test-only-key" } as any; }); // a test-only key: the per-network counter is keyed, so it is skipped without one (15 Dec fail-closed)
afterEach(() => Object.assign(WRITE_PER_IP_DAY, ORIG_CAPS));

/** a running game (auto start, auto calls) with one player; returns the player's id and when each of the first four numbers was announced */
async function running(id: string) {
  expect((await call("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100, startMode: "auto", callMode: "auto" }, P)).status).toBe(200);
  raw.prepare("UPDATE engagement SET pack=100 WHERE id=?").run(id);
  const jn = await j(await call("POST", `/api/z/${id}/join`, { phone: "9810000001", name: "Asha" })); expect(jn.pid).toBeTruthy();
  const e = raw.query("SELECT * FROM engagement WHERE id=?").get(id) as any;
  const at: number[] = []; for (let k = 0; k < 4; k++) { const ms = await callTimeMs(env as any, e, 1, k); expect(ms).not.toBeNull(); at.push(ms!); }
  return { pid: jn.pid as string, at };
}
const claim = (id: string, pid: string, pattern: string, idx: number, now: number) => call("POST", `/api/z/${id}/claims`, { pid, claims: [{ pattern, idx }] }, {}, now);
const claimCounter = () => (raw.query("SELECT COALESCE(SUM(CAST(v AS INTEGER)),0) AS n FROM kv WHERE k LIKE 'wlim/claims/%'").get() as any).n as number;

test("a stored claim sent again after its late time: 409 claim-late, the earlier row stays, nothing charged, and a full network still gets 409 (not 429)", async () => {
  const id = "LR-1";
  const { pid, at } = await running(id);
  const next = at[2]!; // a claim for call number 1 is late once number 2 is announced
  const onTime = await claim(id, pid, "top", 1, next - 1000);
  expect(onTime.status).toBe(200); expect((await j(onTime)).stored).toBe(1);
  expect(claimCounter()).toBe(1);
  // the same claim, resent at the late time: the friendly 409, the earlier row stays, and no charge
  const late = await claim(id, pid, "top", 1, next + 30_000);
  expect(late.status).toBe(409);
  const lb = await j(late); expect(lb.code).toBe("claim-late"); expect(lb.error).toBe(CLAIM_LATE_MSG);
  expect((raw.query("SELECT COUNT(*) AS c FROM claim WHERE eid=? AND pattern='top' AND idx=1").get(id) as any).c).toBe(1);
  expect(claimCounter()).toBe(1);
  // a full network (the allowance is used up): the late resend is still the 409, not the calm 429
  WRITE_PER_IP_DAY.claims = 1;
  const full = await claim(id, pid, "top", 1, next + 60_000);
  expect(full.status).toBe(409);
  expect((await j(full)).code).toBe("claim-late");
});

test("a FIRST claim sent after its late time (never stored): 409 claim-late, no row, nothing charged", async () => {
  const id = "LR-2";
  const { pid, at } = await running(id);
  const next = at[2]!;
  const late = await claim(id, pid, "top", 1, next + 30_000);
  expect(late.status).toBe(409);
  const lb = await j(late); expect(lb.code).toBe("claim-late"); expect(lb.error).toBe(CLAIM_LATE_MSG); expect(lb.stored).toBe(0);
  expect((raw.query("SELECT COUNT(*) AS c FROM claim WHERE eid=?").get(id) as any).c).toBe(0);
  expect(claimCounter()).toBe(0);
});

test("a FIRST late claim while the network is over its allowance: 409 claim-late (it can never be stored, so the phone stops; not the 429 'try later'), nothing stored (audit P05-A2 m2, 17 Dec 2026)", async () => {
  const id = "LR-3";
  const { pid, at } = await running(id);
  WRITE_PER_IP_DAY.claims = 0; // the allowance is already used up for this network today
  const r = await claim(id, pid, "top", 1, at[2]! + 30_000);
  expect(r.status).toBe(409);
  const b = await j(r); expect(b.code).toBe("claim-late"); expect(b.stored).toBe(0);
  expect((raw.query("SELECT COUNT(*) AS c FROM claim WHERE eid=?").get(id) as any).c).toBe(0);
});

test("the late contract needs a counter key: with neither key set the claim is refused 503 (fail closed), not 409", async () => {
  const id = "LR-4";
  const { pid, at } = await running(id);
  const { DATA_KEY: _k, ...noKey } = env as any; env = noKey as Env;
  const r = await claim(id, pid, "top", 1, at[2]! + 30_000);
  expect(r.status).toBe(503);
  expect(await r.text()).not.toContain("DATA_KEY");
});
