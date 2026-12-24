// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 14 Dec 2026.
// Route-level test (audit B, 13 Dec 2026): a paid office's claims floor (pack x 300) lifts the per-network claims allowance.
// The base allowance is lowered to 2 here, so the third claims POST from one network is refused for a free office and passes for a paid one.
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
  const x = await j(await call("POST", "/api/start", { email: "boss" + id + "@acme.com" }, { "cf-connecting-ip": "10.4.0." + id.length }));
  const h = { "x-organizer": x.token as string };
  await call("POST", "/api/z", { id, startRound: roundAt(T) + 1200, callSeconds: 6, cap: 500 }, h);
  await call("POST", "/api/z/" + id + "/publish", { email: "boss" + id + "@acme.com", phone: "98765 43210" }, h);
  return h;
}

beforeEach(() => {
  const d = makeD1();
  raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "k", TEST_OPEN_JOIN: "1" } as PayEnv;
  WRITE_PER_IP_DAY.claims = 2;
});

/** Three claims POSTs from one network, each a new house: returns their status codes. */
async function threePosts(id: string, pack: number, phone: string, ip: string) {
  await published(id);
  if (pack) raw.run("INSERT INTO entitlement(id,org,pack,payment_id,eid,created_ms) VALUES(?,?,?,?,?,?)", ["ent-" + id, "org-" + id, pack, "test", id, T]); // a bought pack: the only thing that lifts the floor (14 Dec 2026)
  const dev = deviceOf(phone);
  const pid = (await j(await call("POST", "/api/z/" + id + "/join", { phone, name: "Asha", device: dev }, { "cf-connecting-ip": ip }))).pid as string;
  expect(typeof pid).toBe("string");
  const codes: number[] = [];
  for (const pattern of ["early5", "early7", "early10"]) {
    const r = await call("POST", "/api/z/" + id + "/claims", { pid, device: dev, claims: [{ pattern, idx: 3 }] }, { "cf-connecting-ip": ip });
    codes.push(r.status);
  }
  return codes;
}

test("a free office's claims allowance (2) refuses the third claims POST from one network", async () => {
  const codes = await threePosts("PFR-0", 0, "9822222220", "8.8.8.1");
  expect(codes).toEqual([200, 200, 429]);
});

test("a paid office's claims floor (pack 1 x 300) lifts the cap: all three claims POSTs from one network pass", async () => {
  const codes = await threePosts("PFR-1", 1, "9822222221", "8.8.8.2");
  expect(codes).toEqual([200, 200, 200]);
});

test("an unpaid FREE_LAUNCH game keeps pack = cap but gets only the base claims allowance: the third claims POST from one network is refused (14 Dec 2026)", async () => {
  env.FREE_LAUNCH = "1";
  const x = await j(await call("POST", "/api/start", { email: "bossfl@example.com" }, { "cf-connecting-ip": "10.4.9.9" }));
  const h = { "x-organizer": x.token as string };
  await call("POST", "/api/z", { id: "PFR-F", startRound: roundAt(T) + 1200, callSeconds: 6, cap: 10 }, h);
  await call("POST", "/api/z/PFR-F/publish", { email: "bossfl@example.com", phone: "98765 43210" }, h);
  expect((raw.query("SELECT pack FROM engagement WHERE id='PFR-F'").get() as any).pack).toBe(10);
  const dev = deviceOf("9822222229");
  const pid = (await j(await call("POST", "/api/z/PFR-F/join", { phone: "9822222229", name: "Asha", device: dev }, { "cf-connecting-ip": "8.8.8.9" }))).pid as string;
  const codes: number[] = [];
  for (const pattern of ["early5", "early7", "early10"]) codes.push((await call("POST", "/api/z/PFR-F/claims", { pid, device: dev, claims: [{ pattern, idx: 3 }] }, { "cf-connecting-ip": "8.8.8.9" })).status);
  expect(codes).toEqual([200, 200, 429]);
});

