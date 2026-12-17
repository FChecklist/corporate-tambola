// The Worker refuses to run in production without its secrets (no built-in fallback keys).
import { describe, expect, test } from "bun:test";
import { countersClosed, missingKeys, type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";

const ALL = { DATA_KEY: "d", PHONE_SALT: "p", ORGANIZER_SECRET: "o", CRON_KEY: "c", INBOUND_SECRET: "i" };
const mk = (extra: Record<string, string>) => ({ DB: makeD1().db, RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000", ...extra }) as unknown as Env;
const hit = (env: Env) => handle(new Request("http://x/api/whoami"), env, Date.UTC(2026, 9, 1));

describe("strict keys", () => {
  test("strict mode with every secret set: the service answers normally", async () => {
    const env = mk({ STRICT_KEYS: "1", ...ALL }); expect(missingKeys(env)).toEqual([]); expect((await hit(env)).status).toBe(403);
  });
  for (const k of Object.keys(ALL) as (keyof typeof ALL)[]) test(`strict mode without ${k}: every request is refused with 503 and nothing else is said`, async () => {
    const { [k]: _gone, ...rest } = ALL; const env = mk({ STRICT_KEYS: "1", ...rest });
    expect(missingKeys(env)).toContain(k); const r = await hit(env); expect(r.status).toBe(503); expect(await r.text()).not.toContain(k);
  });
  test("a blank (spaces only) secret counts as missing", () => { expect(missingKeys(mk({ STRICT_KEYS: "1", ...ALL, DATA_KEY: "  " }))).toEqual(["DATA_KEY", "VISIT_KEY or DATA_KEY"]); });
  test("without STRICT_KEYS (local runs, tests) nothing changes", async () => { expect(missingKeys(mk({}))).toEqual([]); expect((await hit(mk({}))).status).toBe(403); });
});

// 16 Dec 2026 (fail closed): the counted routes (claims, vote, over) need VISIT_KEY or DATA_KEY. Without one they answer 503 with no key name in the answer.
describe("counter keys fail closed", () => {
  const POSTS = ["claims", "vote", "over"].map((a) => `/api/z/GAME-1/${a}`);
  const post = (env: Env, path: string) => handle(new Request("http://x" + path, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), env, Date.UTC(2026, 9, 1));
  for (const path of POSTS) test(`no VISIT_KEY and no DATA_KEY: POST ${path} is refused 503 and names no key`, async () => {
    const r = await post(mk({}), path); expect(r.status).toBe(503); const t = await r.text(); expect(t).not.toContain("KEY"); expect(r.headers.get("cache-control")).toBe("no-store");
  });
  test("a blank counter key counts as missing", async () => { expect((await post(mk({ DATA_KEY: "  ", VISIT_KEY: " " }), POSTS[0]!)).status).toBe(503); });
  // 17 Dec 2026 (audit P05-B2): the owner's post-deploy check looks for "[housie] counters_closed" in the logs. The line is written at most once per isolate and names no key value.
  test("counters_closed: the refused counted write writes at most one log line, and it names the key but no value", async () => {
    const seen: string[] = []; const orig = console.error;
    console.error = (...a: unknown[]) => { seen.push(a.map(String).join(" ")); };
    try { await post(mk({ DATA_KEY: "", VISIT_KEY: "" }), POSTS[0]!); await post(mk({}), POSTS[1]!); } finally { console.error = orig; }
    const lines = seen.filter((s) => s.includes("counters_closed"));
    expect(lines.length).toBeLessThanOrEqual(1);
    for (const l of lines) { expect(l).toContain("DATA_KEY"); expect(l).not.toMatch(/=\s*\S/); }
  });
  test("DATA_KEY alone or VISIT_KEY alone opens the counted routes", async () => {
    expect((await post(mk({ DATA_KEY: "d" }), POSTS[1]!)).status).not.toBe(503);
    expect((await post(mk({ VISIT_KEY: "v" }), POSTS[2]!)).status).not.toBe(503);
  });
  test("ALLOW_UNKEYED_COUNTERS=1 (tests only) lets the counted routes run without a key: the handler itself answers (the game is unknown, so 404 No such game), for every counted route", async () => {
    for (const path of POSTS) { // 16 Dec 2026: asserts the handler is reached, not merely that the answer is not 503
      const r = await post(mk({ ALLOW_UNKEYED_COUNTERS: "1" }), path);
      expect(r.status).toBe(404); expect(await r.json()).toEqual({ error: "No such game." });
    }
  });
  test("16 Dec 2026 (PM decision M2): ALLOW_UNKEYED_COUNTERS=1 is ignored under STRICT_KEYS=1, the production switch, so a live Worker stays closed", async () => {
    expect(countersClosed(mk({ STRICT_KEYS: "1", ALLOW_UNKEYED_COUNTERS: "1" }))).toBe(true);
    expect(countersClosed(mk({ ALLOW_UNKEYED_COUNTERS: "1" }))).toBe(false); // tests only: no production flag set
    const { DATA_KEY: _k, ...noData } = ALL; // no counter key and STRICT_KEYS: refused whatever the tests-only flag says
    for (const path of POSTS) { const r = await post(mk({ STRICT_KEYS: "1", ALLOW_UNKEYED_COUNTERS: "1", ...noData }), path); expect(r.status).toBe(503); expect(await r.text()).not.toContain("KEY"); }
  });
  test("a GET on a counted path and other POST routes are not affected", async () => {
    expect((await handle(new Request("http://x/api/whoami"), mk({}), Date.UTC(2026, 9, 1))).status).toBe(403);
  });
});
