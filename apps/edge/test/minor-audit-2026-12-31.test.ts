// Project CORP_TAMBOLA (Housie), minor audit items HSE-09, HSE-16 and HSE-18, 31 Dec 2026. Purpose: prove the three server guards do what they say.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { DEMO_PASSES } from "../src/worker";
import { sentReports } from "../src/mail";
import { sameSecret } from "../src/secret-compare";
import { endBoundMs, lifecycleTick } from "../src/lifecycle";
import { HOUR, T, W, call, create, j, keyH, one, organizer, paidGame, q, reset, restore, startIn, uid } from "./param-harness";

beforeEach(() => reset());
afterEach(restore);
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");

describe("minor audit items", () => {
  test("HSE-09: a winner reported on a number that has not been called yet is not counted; the same report after the call is", async () => {
    const id = uid("MA"); await paidGame({ id });
    const pid = (await j(await call("POST", `/api/z/${id}/join`, { phone: "9811111111", name: "Asha" }))).pid as string;
    const vote = (now: number) => call("POST", `/api/z/${id}/vote`, { pid, results: [{ pattern: "full", ordinal: 1, round: 1, idx: 70, pids: [pid] }] }, {}, now);
    expect((await j(await vote(T))).counted).toBe(0);
    expect((await j(await vote(T + 3 * HOUR))).counted).toBe(1);
  });
  test("HSE-16: a failure while the free game is being given leaves the demo link unused", async () => {
    const tok = "0123456789abcdef0123456789abcdef", hash = await sha("dpass|" + tok);
    DEMO_PASSES.push({ hash, cap: 100, label: "t100" });
    const o = await organizer();
    W.raw.exec("CREATE TRIGGER no_pack BEFORE INSERT ON entitlement BEGIN SELECT RAISE(ABORT, 'test failure'); END");
    await call("POST", "/api/pass", { token: tok }, keyH(o.key)).catch(() => null);
    expect(one("SELECT COUNT(*) AS c FROM kv WHERE k=?", `dpass/${hash}`).c).toBe(0);
    W.raw.exec("DROP TRIGGER no_pack");
    expect((await call("POST", "/api/pass", { token: tok }, keyH(o.key))).status).toBe(200);
    expect(one("SELECT COUNT(*) AS c FROM entitlement WHERE payment_id='demo-pass'").c).toBe(1);
    DEMO_PASSES.pop();
  });
  test("HSE-18: the secret comparison answers the same as plain equality", () => {
    expect(sameSecret("abc", "abc")).toBe(true);
    expect(sameSecret("abc", "abd")).toBe(false);
    expect(sameSecret("abc", "abcd")).toBe(false);
  });
  test("HSE-10: when another result is marked settled first, the winner and prize records follow the settled one", async () => {
    const id = uid("MA"); await paidGame({ id });
    const pids: string[] = [];
    for (let n = 1; n <= 2; n++) pids.push((await j(await call("POST", `/api/z/${id}/join`, { phone: "981111111" + n, name: "P" + n }))).pid);
    // stands in for the other phones' result arriving a moment earlier: it takes the settled place just before ours is written
    const real = W.env.DB as any;
    const race = async () => { await real.prepare("INSERT OR IGNORE INTO settled(eid,pattern,ordinal,round,idx,pids) VALUES(?,'full',1,1,70,?)").bind(id, JSON.stringify([pids[1]])).run(); };
    const wrap = (st: any): any => ({ bind: (...a: any[]) => wrap(st.bind(...a)), first: st.first?.bind(st), all: st.all?.bind(st), run: async () => { await race(); return st.run(); } });
    (W.env as any).DB = new Proxy(real, { get(t, k) { if (k === "prepare") return (sql: string) => (sql.startsWith("INSERT OR IGNORE INTO settled") ? wrap(t.prepare(sql)) : t.prepare(sql)); const v = t[k]; return typeof v === "function" ? v.bind(t) : v; } });
    for (const who of pids) await call("POST", `/api/z/${id}/vote`, { pid: who, results: [{ pattern: "full", ordinal: 1, round: 1, idx: 70, pids: [pids[0]] }] }, {}, T + 3 * HOUR);
    const other = Number(pids[1]!.split("x")[0]);
    expect(q("SELECT seat FROM winner WHERE eid=?", id).map((r) => r.seat)).toEqual([other]);
    expect(q("SELECT seat FROM prize WHERE eid=?", id).map((r) => r.seat)).toEqual([other]);
  });
  test("HSE-12: two scheduled runs at the same moment send the end-of-game report once", async () => {
    const id = uid("MA");
    expect((await create(undefined, id, { startRound: startIn(-2 * HOUR), callSeconds: 6, cap: 5000 })).status).toBe(200);
    await W.env.DB.prepare("INSERT INTO kv(k,v) VALUES(?,?)").bind(`contact/${id}`, JSON.stringify({ email: "boss-ma@acme.com", phone: "9876543210" })).run();
    expect((await call("POST", `/api/z/${id}/join`, { phone: "9811111111", name: "Asha" }, {}, T - 3 * HOUR)).status).toBe(200);
    const at = (await endBoundMs(W.env as any, one("SELECT * FROM engagement WHERE id=?", id))) + HOUR;
    sentReports.length = 0;
    for (let n = 0; n < 4; n++) await Promise.all([lifecycleTick(W.env as any, at), lifecycleTick(W.env as any, at)]);
    expect(sentReports.filter((m) => m.to === "boss-ma@acme.com" && /report is ready/i.test(m.subject)).length).toBe(1);
  });
});
