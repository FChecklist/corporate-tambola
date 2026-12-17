// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, CHG-CORP-20261214-69). Date 17 Dec 2026.
// Audit P05-A1 finding M1: the fail-closed counter gate (no VISIT_KEY and no DATA_KEY) must also stop counted POSTs that arrive
// through the AI link (/ai/<key>/...), including a GET with _method=POST, because the AI link calls the handler directly.
// Revert check: with the gate removed from handle0 these POSTs reach the handler and the first assertion fails.
import { beforeEach, expect, test } from "bun:test";
import { deviceOf } from "./device";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const ORIGIN = "https://tambola.test";
let env: Env;
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, T);
const j = async (r: Response) => (await r.json()) as any;

beforeEach(() => {
  const d = makeD1();
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "100000", PUBLIC_ORIGIN: ORIGIN, DATA_KEY: "test-data-key" } as unknown as Env;
});

test("the AI link cannot reach a counted write when neither counter key is set (POST and GET with _method=POST)", async () => {
  const x = await j(await call("POST", "/api/start", { email: "boss@acme.com" }, { "cf-connecting-ip": "1.1.1.1" }));
  const key = x.aiKey as string;
  // the key is set up; now take both counter keys away: the counted routes must refuse
  delete (env as any).DATA_KEY;
  const dev = deviceOf("9800000001");
  const body = { pid: "P1", device: dev, results: [] };
  const direct = await call("POST", `/ai/${key}/z/ANY-1/vote`, body);
  expect(direct.status).toBe(503);
  expect(await direct.text()).not.toMatch(/DATA_KEY|VISIT_KEY/);
  const viaGet = await call("GET", `/ai/${key}/z/ANY-1/vote?_method=POST&_body=${encodeURIComponent(JSON.stringify(body))}`);
  expect(viaGet.status).toBe(503);
  expect(await viaGet.text()).not.toMatch(/DATA_KEY|VISIT_KEY/);
});

test("with a counter key set, the same AI-link POST is not refused by the gate (control)", async () => {
  const x = await j(await call("POST", "/api/start", { email: "boss2@acme.com" }, { "cf-connecting-ip": "1.1.1.2" }));
  const r = await call("POST", `/ai/${x.aiKey}/z/ANY-1/vote`, { pid: "P1", device: deviceOf("9800000002"), results: [] });
  expect(r.status).toBe(404); // the handler itself is reached: the game ANY-1 does not exist (17 Dec 2026, audit P05-A2 m5)
  expect((await r.json() as any).error).toBe("No such game.");
});
