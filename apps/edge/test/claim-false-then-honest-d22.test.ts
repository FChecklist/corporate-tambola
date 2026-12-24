// Project CORP_TAMBOLA, Housie 1.17.23, change CHG-CORP-20261223-WO25 (D-22, REG-S1205).
// A false claim sent first used to keep the ticket's one slot for a house, so the honest claim that followed was ignored.
// FALSIFIED BY: the store still holding the first call number after a claim for another call; a second row for one slot.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { deviceOf } from "./device";
import { type Env, WRITE_PER_IP_DAY, publicClaims } from "../src/worker";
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

for (const [name, first, second] of [["false then honest", 3, 40], ["honest then false", 40, 3]] as const)
  test(`${name}: the first claim is not changed, the second is kept beside it, and both reach the phones as the same house`, async () => {
    await published("FTH-1");
    const dev = deviceOf("9811111113");
    const pid = (await j(await call("POST", "/api/z/FTH-1/join", { phone: "9811111113", name: "Asha", device: dev }, { "cf-connecting-ip": "11.1.1.3" }))).pid as string;
    const post = async (idx: number) => j(await call("POST", "/api/z/FTH-1/claims", { pid, device: dev, claims: [{ pattern: "top", idx }] }, { "cf-connecting-ip": "11.1.1.3" }));
    expect((await post(first)).stored).toBe(1);
    expect((await post(second)).stored).toBe(1);
    expect((await post(second)).stored).toBe(0); // a repeat changes nothing
    expect((await post(first)).stored).toBe(0);
    expect(raw.query("SELECT pattern, idx FROM claim WHERE eid='FTH-1' ORDER BY pattern").all()).toEqual([{ pattern: "top", idx: first }, { pattern: `top~${second}`, idx: second }]);
    expect((await publicClaims(env.DB as any, "FTH-1", 0)).map((c) => c.pattern)).toEqual(["top", "top"]);
  });
