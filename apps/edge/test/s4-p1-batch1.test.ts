// Phase 1 points: REG-S1416 (the optional name can be changed until the first number is called) and REG-S0957 (a join that lands while the number of tickets is being changed to 3).
import { beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { deviceOf, withDevice } from "./device";
import { type Env } from "../src/worker";
import { openPii } from "../src/pii";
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
const make = async (id: string, tickets?: number) => expect((await call("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100, ...(tickets ? { tickets } : {}) }, P)).status).toBe(200);
const PHONE = "9810000001";
const join = async (id: string) => (await j(await call("POST", `/api/z/${id}/join`, { phone: PHONE, name: "Asha" }))).pid as string;
const storedName = async (id: string) => (await openPii(env as any, (raw.query("SELECT pii FROM participant WHERE eid=?").get(id) as any).pii))?.name;

describe("REG-S1416: the optional name", () => {
  test("can be changed before the first number, and is refused after it", async () => {
    await make("NM-1"); const pid = await join("NM-1");
    const ok = await call("POST", "/api/z/NM-1/myname", { pid, device: deviceOf(PHONE), name: "Asha R" });
    expect(ok.status).toBe(200); expect(await storedName("NM-1")).toBe("Asha R");
    const late = await call("POST", "/api/z/NM-1/myname", { pid, device: deviceOf(PHONE), name: "Late" }, {}, (1692803367 + (START + 200) * 3) * 1000);
    expect(late.status).toBe(409); expect((await j(late)).code).toBe("name-locked"); expect(await storedName("NM-1")).toBe("Asha R");
  });
  test("the saved name is shown after a reload, and saving keeps the location", async () => {
    await make("NM-3");
    const pid = (await j(await call("POST", "/api/z/NM-3/join", { phone: PHONE, name: "Asha \u00b7 Pune" }))).pid as string;
    const shown = await j(await call("GET", `/api/z/NM-3/myname?pid=${pid}&device=${deviceOf(PHONE)}`));
    expect(shown.name).toBe("Asha");
    expect((await call("POST", "/api/z/NM-3/myname", { pid, device: deviceOf(PHONE), name: "Asha R" })).status).toBe(200);
    expect(await storedName("NM-3")).toBe("Asha R \u00b7 Pune");
    expect((await call("POST", "/api/z/NM-3/myname", { pid, device: deviceOf(PHONE), name: "" })).status).toBe(400);
    expect(await storedName("NM-3")).toBe("Asha R \u00b7 Pune");
  });
  test("only the ticket's own phone can change it", async () => {
    await make("NM-2"); const pid = await join("NM-2");
    expect((await call("POST", "/api/z/NM-2/myname", { pid, device: "b".repeat(32), name: "Someone" })).status).toBe(403);
    expect(await storedName("NM-2")).toBe("Asha");
  });
});

describe("REG-S0957: tickets to or from 3", () => {
  test("a join that lands after the count was read still refuses the change (409), and nothing changes", async () => {
    await make("RC-1");
    const db = env.DB as any, real = db.prepare.bind(db);
    let slipped = false;
    db.prepare = (sql: string) => {
      if (!slipped && sql.startsWith("UPDATE engagement SET start_round=?")) { slipped = true; raw.prepare("INSERT INTO participant(eid,pid,phone_hash,joined_ms) VALUES('RC-1','1xrace','h',0)").run(); }
      return real(sql);
    };
    const r = await call("PATCH", "/api/z/RC-1/settings", { tickets: 3 }, P);
    expect(slipped).toBe(true); expect(r.status).toBe(409); expect((await j(r)).code).toBe("tickets-locked");
    expect((raw.query("SELECT tickets FROM engagement WHERE id='RC-1'").get() as any).tickets).toBe(1);
  });
  test("a copy of a 3-ticket game keeps 3 tickets", async () => {
    await make("CL-1", 3);
    const c = await j(await call("POST", "/api/z/CL-1/clone", {}, P));
    const id = c.id ?? c.eid ?? c.code;
    expect((raw.query("SELECT tickets FROM engagement WHERE id=?").get(id) as any).tickets).toBe(3);
  });
});

describe("late check-in", () => {
  test("after the first number a check-in counts but cannot change the name", async () => {
    await make("NM-4"); raw.prepare("UPDATE engagement SET created_ms=? WHERE id='NM-4'").run(Date.UTC(2026, 9, 24)); const pid = await join("NM-4");
    const late = (1692803367 + (START + 200) * 3) * 1000;
    const shown = await j(await call("GET", `/api/z/NM-4/checkin?pid=${pid}&device=${deviceOf(PHONE)}`, undefined, {}, late));
    expect(shown.code).toBeTruthy();
    const r = await call("POST", "/api/z/NM-4/checkin", { pid, device: deviceOf(PHONE), code: shown.code, confirmName: true, confirmMobile: true, name: "Someone else" }, {}, late);
    expect(r.status).toBe(200);
    expect(await storedName("NM-4")).toBe("Asha");
  });
});
