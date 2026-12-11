// 1.17.13 (11 Dec 2026, owner rule): a game cannot be created or moved to a start time that is already past.
// Past starts would make the numbers derivable from public drand rounds before the first call (fairness).
import { beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { withDevice } from "./device";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const NOW_ROUND = roundAt(T);
let env: Env;
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: withDevice(method, path, body) }), env, now);
const P = { "x-organizer": "plat" };

beforeEach(() => {
  const d = makeD1();
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" } as any;
});

describe("the start time must be in the future", () => {
  test("creating a game with a start time already past is refused (400, start-in-past)", async () => {
    const r = await call("POST", "/api/z", { id: "SIF-PAST", startRound: NOW_ROUND - 10, callSeconds: 9, cap: 100 }, P, T);
    expect(r.status).toBe(400);
    const body = (await r.json()) as any;
    expect(body.code).toBe("start-in-past");
  });

  test("creating a game with a start time in the future is accepted", async () => {
    const r = await call("POST", "/api/z", { id: "SIF-FUTURE", startRound: NOW_ROUND + 2400, callSeconds: 9, cap: 100 }, P, T);
    expect(r.status).toBe(200);
  });
});
