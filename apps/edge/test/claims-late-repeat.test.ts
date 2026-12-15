// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 15 Dec 2026.
// M1 (second audit B): a claim already stored is answered as stored BEFORE the late answer and the network allowance, and a late resend costs nothing.
// The harness (a running game, the claim rule's clock, the claim call) is the one in claim-window.test.ts.
// Revert check: with the old order (the late branch before the repeat check) this test fails: the late resend gets 409 claim-late, not the stored answer.
import { afterEach, beforeEach, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { withDevice } from "./device";
import { type Env, WRITE_PER_IP_DAY } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
import { nextMessage, publicKeyFromSecret, readPublished, signControlWithSecret, type KV } from "../../../packages/beacon/src/control";
import { callTimeMs } from "../src/lifecycle";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const START = roundAt(T) + 2400, AT = T + 2 * 3_600_000;
const ORG = "11".repeat(32);
const ORIG_CAPS = { ...WRITE_PER_IP_DAY };
let env: Env; let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: withDevice(method, path, body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;
const P = { "x-organizer": "plat" };
const kv = (): KV => ({ get: async (k) => (raw.query("SELECT v FROM kv WHERE k=?").get(k) as any)?.v ?? null, put: async () => {} });
beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" } as any; });
afterEach(() => Object.assign(WRITE_PER_IP_DAY, ORIG_CAPS));

const press = async (id: string, now: number) => {
  const m = signControlWithSecret(ORG, nextMessage((await readPublished(kv(), id))!, roundAt(now), { action: "go" }));
  const r = await call("POST", `/api/z/${id}/control`, { message: m }, {}, now); expect(r.status).toBe(200);
};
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

test("a claim stored on time, resent after its late time: answered as stored, not charged, and not refused by a full network", async () => {
  const id = "LR-1";
  const { pid, at } = await running(id);
  void press; // the game is started by the scheduler in the harness; the clock below decides lateness
  const next = at[2]!; // a claim for call number 1 is late once number 2 is announced
  const onTime = await claim(id, pid, "top", 1, next - 1000);
  expect(onTime.status).toBe(200); expect((await j(onTime)).stored).toBe(1);
  const before = claimCounter();
  expect(before).toBe(1);
  // the same claim, resent after the late time: the stored answer, no charge
  const resent = await claim(id, pid, "top", 1, next + 30_000);
  expect(resent.status).toBe(200);
  expect(await j(resent)).toMatchObject({ ok: true, stored: 0 });
  expect(claimCounter()).toBe(before);
  // a full network (the allowance is used up): the resend is still the stored answer, not the calm 429
  WRITE_PER_IP_DAY.claims = 1;
  const full = await claim(id, pid, "top", 1, next + 60_000);
  expect(full.status).toBe(200);
  expect(await j(full)).toMatchObject({ ok: true, stored: 0 });
});
