// 1.14.0 - three tickets per participant on the server: the game can be made with 3, the public settings say 3, a 3-ticket game keeps its own prizes only,
// and once anybody has joined the number of tickets cannot be changed to or from 3 (a 3-ticket game lays its tickets out three to a seat). 1 <-> 2 is exactly as before.
import { beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { withDevice } from "./device";
import { type Env } from "../src/worker";
import { PRIZES_FROM_MS } from "../src/approvals";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const START = roundAt(T) + 2400;
let env: Env; let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: withDevice(method, path, body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;
const P = { "x-organizer": "plat" };
beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_HASH_SALT: "s" } as unknown as Env; });
const make = async (id: string, tickets?: number) => { const r = await call("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100, ...(tickets ? { tickets } : {}) }, P); raw.prepare("UPDATE engagement SET pack=100, created_ms=? WHERE id=?").run(PRIZES_FROM_MS + 1000, id); return r; }; // made after the prize release instant, so prizes of one ticket may be saved
const join = async (id: string, n: number) => { const r = await j(await call("POST", `/api/z/${id}/join`, { phone: `98100000${String(n).padStart(2, "0")}`, name: "P" + n })); expect(r.pid).toBeTruthy(); return r.pid as string; };
const col = (id: string) => (raw.query("SELECT tickets, config FROM engagement WHERE id=?").get(id) as any);

describe("server: 3 tickets", () => {
  test("a game is made with 3 tickets, the stored column and the public settings say 3; 4 is refused in plain words and nothing is made", async () => {
    expect((await make("TH-1", 3)).status).toBe(200);
    expect(col("TH-1").tickets).toBe(3);
    const jn = await j(await call("POST", "/api/z/TH-1/join", { phone: "9810000001", name: "Asha" })); // the join answer carries the public settings every phone reads
    expect(jn.tickets).toBe(3);
    const bad = await call("POST", "/api/z", { id: "TH-BAD", startRound: START, callSeconds: 9, cap: 100, tickets: 4 }, P);
    expect(bad.status).toBe(400); expect((await j(bad)).error).toBe("Each participant gets 1, 2 or 3 tickets.");
    expect(raw.query("SELECT COUNT(*) AS c FROM engagement WHERE id='TH-BAD'").get()).toEqual({ c: 0 });
  });
  test("before anybody joins, 1 -> 3, 3 -> 2 and 2 -> 3 are all allowed; the 2-ticket prizes are dropped on the way to 3", async () => {
    await make("TH-2");
    const rw = [{ pattern: "full", scope: "two_ticket", ordinal: 1 }, { pattern: "top", scope: "ticket_1", ordinal: 1 }, { pattern: "full", scope: "ticket", ordinal: 1 }];
    expect((await call("PATCH", "/api/z/TH-2/settings", { tickets: 2, rewards: rw }, P)).status).toBe(200);
    expect(JSON.parse(col("TH-2").config).rewards.length).toBe(3);
    expect((await call("PATCH", "/api/z/TH-2/settings", { tickets: 3 }, P)).status).toBe(200);
    const c = col("TH-2"); expect(c.tickets).toBe(3); expect(JSON.parse(c.config).rewards.every((l: any) => l.scope === "ticket")).toBe(true);
    expect((await call("PATCH", "/api/z/TH-2/settings", { tickets: 2 }, P)).status).toBe(200); expect(col("TH-2").tickets).toBe(2);
    expect((await call("PATCH", "/api/z/TH-2/settings", { tickets: 3, rewards: [{ pattern: "full", scope: "two_ticket", ordinal: 1 }] }, P)).status).toBe(400); // a Super Bumper needs exactly 2
  });
  test("once somebody has joined: to or from 3 tickets is refused (409 tickets-locked, nothing changes); 1 <-> 2 and other settings work exactly as before", async () => {
    await make("TH-3", 3); await join("TH-3", 1);
    for (const t of [1, 2]) { const r = await call("PATCH", "/api/z/TH-3/settings", { tickets: t }, P); expect([t, r.status]).toEqual([t, 409]); expect((await j(r)).code).toBe("tickets-locked"); }
    expect(col("TH-3").tickets).toBe(3);
    expect((await call("PATCH", "/api/z/TH-3/settings", { tickets: 3, name: "Annual day" }, P)).status).toBe(200); // saving other things, 3 stays
    await make("TH-4", 2); await join("TH-4", 1);
    const r = await call("PATCH", "/api/z/TH-4/settings", { tickets: 3 }, P); expect(r.status).toBe(409); expect((await j(r)).code).toBe("tickets-locked"); expect(col("TH-4").tickets).toBe(2);
    expect((await call("PATCH", "/api/z/TH-4/settings", { tickets: 1 }, P)).status).toBe(200); expect(col("TH-4").tickets).toBe(1); // 2 -> 1 after joining: as before
    expect((await call("PATCH", "/api/z/TH-4/settings", { tickets: 2 }, P)).status).toBe(200); expect(col("TH-4").tickets).toBe(2);
  });
});
