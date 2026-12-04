// 1.17.2 (F7): in a 250-player game about 730 phone requests to GET /api/z/{id}/cv got HTTP 500. The route answers before everything else and had no error handling, so any database error
// (D1 turning requests away for a 10-second window, a lost connection) went out as a bare 500. Now: a recent number from this server's memory, or a clean 503 "busy" the phones already wait out. Never a 500.
// No limit of spending or traffic was changed. FALSIFIED BY: the try/catch in cvFast removed (the request throws); the memory answer removed (a phone that had a number gets a 503).
import { beforeEach, expect, test } from "bun:test";
import { CV_STALE_MS, type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
let env: Env; let raw: ReturnType<typeof makeD1>["raw"]; let failing: string | null = null;
const cv = (id: string, now = T) => handle(new Request(`http://x/api/z/${id}/cv`), env, now);
beforeEach(() => {
  const d = makeD1(); raw = d.raw; failing = null;
  const flaky = { ...d.db, prepare: (q: string) => { if (failing) throw new Error(failing); return d.db.prepare(q); } }; // the database turns requests away
  env = { DB: flaky, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" } as any;
});

test("normal answer: the signal number as plain text", async () => {
  raw.prepare("INSERT INTO kv(k,v) VALUES(?,?)").run("cv/CVS-A1", "7");
  const r = await cv("CVS-A1"); expect([r.status, await r.text()]).toEqual([200, "7"]);
  const none = await cv("CVS-NEW"); expect([none.status, await none.text()]).toEqual([200, "0"]);
});

test("the database says 'overloaded' and nobody has a number yet: a clean 503 busy, never a 500 and never a thrown error", async () => {
  failing = "D1_ERROR: D1 DB is overloaded. Requests queued for too long.";
  const r = await cv("CVS-B1");
  expect(r.status).toBe(503); expect(r.headers.get("retry-after")).toBeTruthy(); expect((await r.json() as any).code).toBe("busy");
});

test("the database fails after a recent good answer: the phones get that number (200), not an error", async () => {
  raw.prepare("INSERT INTO kv(k,v) VALUES(?,?)").run("cv/CVS-C1", "12");
  expect(await (await cv("CVS-C1", T)).text()).toBe("12");
  failing = "D1_ERROR: Network connection lost";
  const r = await cv("CVS-C1", T + 5_000);
  expect([r.status, await r.text()]).toEqual([200, "12"]);
  expect(r.headers.get("cache-control")).toBe("no-store"); // a stale number is never cached by the edge
});

test("a number older than the limit is not served: a clean 503 instead", async () => {
  raw.prepare("INSERT INTO kv(k,v) VALUES(?,?)").run("cv/CVS-D1", "3");
  await cv("CVS-D1", T);
  failing = "D1_ERROR: D1 DB is overloaded.";
  expect((await cv("CVS-D1", T + CV_STALE_MS + 1)).status).toBe(503);
});

test("any other failure (not only an overload) is also a 503, not a 500", async () => {
  failing = "something nobody planned for";
  expect((await cv("CVS-E1")).status).toBe(503);
});

test("250 phones asking at once while the database is turning requests away: not one 500", async () => {
  failing = "D1_ERROR: D1 DB is overloaded.";
  const rs = await Promise.all(Array.from({ length: 250 }, () => cv("CVS-F1")));
  expect(rs.filter((r) => r.status >= 500 && r.status !== 503).length).toBe(0);
  expect(rs.filter((r) => r.status === 503).length).toBe(250);
});
