// 1.17.2 (F1): "Add to your list" with 100 IDs showed "Adding..." for about 15 seconds. The page already sends the 100 IDs in ONE request; the server then wrote the "ID -> person" index
// of each ID as its own database call (100 calls in a row). It is now written in batches, so the number of database calls no longer grows with the number of IDs.
// FALSIFIED BY: the per-ID index write in people.ts addPeople (a call per person) coming back.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { handle } from "./with-terms";
import type { PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";
import { EMP_LEGACY_BEFORE_MS } from "../src/empid";

const T = Math.max(Date.UTC(2026, 10, 20, 10, 0, 0), EMP_LEGACY_BEFORE_MS + 86_400_000);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
let env: PayEnv; let n = { singles: 0, batches: 0 };
const realFetch = globalThis.fetch;
const call = (method: string, path: string, body?: unknown, key?: string) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...(key ? { "x-organizer": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), env as any, T);
const j = async (r: Response) => (await r.json()) as any;
/** The database as the Worker sees it, counting every call that is its own round trip (a batch is one). */
function counting(db: any) {
  const wrap = (s: any): any => ({ bind: (...v: unknown[]) => wrap(s.bind(...v)), run: () => { n.singles++; return s.run(); }, all: () => { n.singles++; return s.all(); }, first: () => { n.singles++; return s.first(); }, inner: s });
  return { prepare: (q: string) => wrap(db.prepare(q)), batch: (xs: any[]) => { n.batches++; return db.batch(xs.map((x) => x.inner ?? x)); } };
}
beforeEach(() => {
  const d = makeD1(); n = { singles: 0, batches: 0 };
  env = { DB: counting(d.db), ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test", PHONE_SALT: "salt" } as any;
  (globalThis as any).fetch = async () => new Response("{}");
});
afterEach(() => { globalThis.fetch = realFetch; });

async function idGame() {
  const st = await j(await handle(new Request("http://x/api/start", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "7.7.7.1" }, body: JSON.stringify({ email: "demo1@demo-test.invalid" }) }), env as any, T));
  const key = st.token as string;
  await call("POST", "/api/z", { id: "BATCH-1", startRound: roundAt(T) + 1200, callSeconds: 6, cap: 200, whoCanJoin: "list" }, key);
  await call("POST", "/api/z/BATCH-1/publish", { email: "demo1@demo-test.invalid", phone: "98765 43210" }, key);
  expect((await call("PATCH", "/api/z/BATCH-1/settings", { verify: "id" }, key)).status).toBe(200);
  return key;
}
const ids = (k: number) => Array.from({ length: k }, (_, i) => "EMP" + String(1000 + i));

test("100 IDs go in with a handful of database round trips, not one or more per ID", async () => {
  const key = await idGame();
  n.singles = 0; n.batches = 0;
  const r = await call("POST", "/api/z/BATCH-1/people", { people: ids(100).map((empId) => ({ empId })) }, key);
  const out = await j(r);
  expect([r.status, out.added]).toEqual([200, 100]);
  expect(n.singles + n.batches).toBeLessThan(40); // measured before the fix: more than 100 single calls for 100 IDs
  expect(n.singles).toBeLessThan(30);
});

test("the number of round trips does not grow with the number of IDs", async () => {
  const key = await idGame();
  n.singles = 0; n.batches = 0;
  await call("POST", "/api/z/BATCH-1/people", { people: ids(20).map((empId) => ({ empId })) }, key); const small = n.singles;
  n.singles = 0; n.batches = 0;
  await call("POST", "/api/z/BATCH-1/people", { people: ids(120).slice(20).map((empId) => ({ empId })) }, key); const big = n.singles;
  expect(big - small).toBeLessThan(10);
});

test("every added ID still finds its person: each one joins by ID, and the same list sent again adds nobody", async () => {
  const key = await idGame();
  await call("POST", "/api/z/BATCH-1/people", { people: ids(100).map((empId) => ({ empId })) }, key);
  expect(Number(((await env.DB.prepare("SELECT COUNT(*) AS c FROM kv WHERE k LIKE 'idx/BATCH-1/%'").first()) as any).c)).toBe(100);
  for (const [i, id] of [[1, "EMP1000"], [2, "EMP1050"], [3, "EMP1099"]] as const) {
    const jr = await call("POST", "/api/z/BATCH-1/join", { empId: id, device: (String(i).padStart(2, "0") + "c".repeat(32)).slice(0, 32) });
    expect([id, jr.status]).toEqual([id, 200]);
  }
  const again = await j(await call("POST", "/api/z/BATCH-1/people", { people: ids(100).map((empId) => ({ empId })) }, key));
  expect([again.added, again.duplicates]).toEqual([0, 100]);
});
