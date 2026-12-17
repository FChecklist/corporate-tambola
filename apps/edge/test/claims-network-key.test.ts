// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 14 Dec 2026.
// Route-level tests of the network key of the claims allowance (13 Dec 2026):
//  - a spoofed X-Forwarded-For header does not change the key (the key is the connecting address only);
//  - a repeat of an already-stored claim from a full network is still answered as stored, before the calm 429;
//  - the calm 429 carries Retry-After.
// The base claims allowance is lowered to 2 here, and every test restores the real figures afterwards.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { deviceOf } from "./device";
import { type Env, WRITE_PER_IP_DAY } from "../src/worker";
import { handle } from "./with-terms";
import type { PayEnv } from "../src/pay";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const ORIG_CAPS = { ...WRITE_PER_IP_DAY };
let env: PayEnv;
let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env as Env, now);
const j = async (r: Response) => (await r.json()) as any;
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;

async function published(id: string) {
  const x = await j(await call("POST", "/api/start", { email: "boss" + id + "@example.com" }, { "cf-connecting-ip": "10.6.0." + id.length }));
  const h = { "x-organizer": x.token as string };
  await call("POST", "/api/z", { id, startRound: roundAt(T) + 1200, callSeconds: 6, cap: 500 }, h);
  await call("POST", "/api/z/" + id + "/publish", { email: "boss" + id + "@example.com", phone: "98765 43210" }, h);
  return h;
}

beforeEach(() => {
  const d = makeD1();
  raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", DATA_KEY: "k", TEST_OPEN_JOIN: "1" } as PayEnv;
  WRITE_PER_IP_DAY.claims = 2;
});
afterEach(() => Object.assign(WRITE_PER_IP_DAY, ORIG_CAPS));

async function joined(id: string, phone: string, ip: string) {
  await published(id);
  const dev = deviceOf(phone);
  const pid = (await j(await call("POST", "/api/z/" + id + "/join", { phone, name: "Asha", device: dev }, { "cf-connecting-ip": ip }))).pid as string;
  expect(typeof pid).toBe("string");
  return { pid, dev };
}
const claimPost = (id: string, s: { pid: string; dev: string }, pattern: string, ip: string, xff?: string) =>
  call("POST", "/api/z/" + id + "/claims", { pid: s.pid, device: s.dev, claims: [{ pattern, idx: 3 }] }, { "cf-connecting-ip": ip, ...(xff ? { "x-forwarded-for": xff } : {}) });

test("a spoofed X-Forwarded-For does not change the key: the third claim from one address is refused whatever header it sends", async () => {
  const s = await joined("CNK-1", "9844444441", "3.3.3.3");
  const a = await claimPost("CNK-1", s, "early5", "3.3.3.3", "1.1.1.1");
  const b = await claimPost("CNK-1", s, "early7", "3.3.3.3", "2.2.2.2");
  const c = await claimPost("CNK-1", s, "early10", "3.3.3.3", "4.4.4.4");
  expect([a.status, b.status, c.status]).toEqual([200, 200, 429]);
});

test("a repeat of a stored claim from a full network is answered as stored (not refused), and a new claim is refused with Retry-After", async () => {
  const s = await joined("CNK-2", "9844444442", "3.3.3.4");
  await claimPost("CNK-2", s, "early5", "3.3.3.4");
  await claimPost("CNK-2", s, "early7", "3.3.3.4");
  const repeat = await claimPost("CNK-2", s, "early5", "3.3.3.4");
  expect(repeat.status).toBe(200);
  expect(await j(repeat)).toMatchObject({ ok: true, stored: 0 });
  const fresh = await claimPost("CNK-2", s, "early10", "3.3.3.4");
  expect(fresh.status).toBe(429);
  expect(fresh.headers.get("retry-after")).toBe("50400"); // 10:00 UTC: 14 hours to the next midnight, the real reset (16 Dec 2026)
  expect(await j(fresh)).toEqual({ error: "Daily limit reached from this network; try again after midnight UTC or ask the host. Your claim was NOT recorded.", code: "busy", stored: 0 });
});

test("the write-counter key is a keyed hash, not a plain hash of the address (14 Dec 2026)", async () => {
  const s = await joined("CNK-3", "9844444443", "203.0.113.9");
  await claimPost("CNK-3", s, "early5", "203.0.113.9");
  const rows = (raw.query("SELECT k FROM kv WHERE k LIKE 'wlim/claims/%'").all() as any[]).map((r) => r.k as string);
  expect(rows.length).toBe(1);
  const suffix = rows[0].split("/").pop() as string;
  const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("");
  // m1 (14 Dec 2026): the key must equal the KEYED value writeKey computes (secret = VISIT_KEY, else DATA_KEY; this test env sets DATA_KEY), so an unkeyed key fails here
  const keyed = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("wip|k|203.0.113.9"))).slice(0, 16);
  expect(suffix).toBe(keyed);
  const plain = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("wip|203.0.113.9"))).slice(0, 16);
  expect(suffix).not.toBe(plain);
  expect(suffix).toMatch(/^[0-9a-f]{16}$/);
});
