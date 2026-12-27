import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
// @ts-ignore the contract kit is plain JavaScript copied from the console repo
import { makeCtx, buildAssertion } from "./console-contract/kit.mjs";

const T = Date.UTC(2026, 9, 1, 10, 0, 0), GEN = 1692803367;
const roundOf = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
let env: Env, ctx: any, n = 0, raw: any;
const origin = "https://tambola.test";
const realFetch = globalThis.fetch;
let outbound: string[] = [];

async function boot(flag: "1" | undefined) {
  ctx = await makeCtx();
  const d = makeD1(); raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", DAILY_WRITE_BUDGET: "10000000", PHONE_SALT: "salt", DATA_KEY: "k", PUBLIC_ORIGIN: origin, CONSOLE_ORIGIN: "https://console.test", CONSOLE_PUBKEYS: "k1:" + ctx.publicB64u, ...(flag ? { PAY_VIA_CONSOLE: flag } : {}) } as any;
  outbound = [];
  globalThis.fetch = (async (u: any, i?: any) => { outbound.push(String(u instanceof Request ? u.url : u)); return realFetch(u, i); }) as any;
}
afterEach(() => { globalThis.fetch = realFetch; });
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, T);
const j = async (r: Response) => (await r.json()) as any;
async function person(email: string) { const name = "p" + ++n; ctx.people[name] = { email, sub: await sha("email|" + email) }; return name; }
const asr = async (spec: any) => (await buildAssertion(ctx, spec, origin, T)).token;
const payable = async (who: string, eid: string) => call("POST", "/api/console/payable", { assertion: await asr({ act: "payable", person: who, eid }), eid });
const paid = async (who: string, eid: string, item: string, orderRef: string) => call("POST", "/api/console/paid", { assertion: await asr({ act: "paid", person: who, eid }), eid, item, orderRef });
async function organizer(email: string) {
  const s = await j(await call("POST", "/api/start", { email }, { "cf-connecting-ip": "10.1.0." + ++n }));
  return { key: s.token as string, who: await person(email) };
}
async function draft(key: string, id: string, cap = 50) {
  expect((await call("POST", "/api/z", { id, startRound: roundOf(T) + 1200, callSeconds: 12, cap }, { "x-organizer": key })).status).toBe(200);
  await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, { "x-organizer": key });
}
const rows = (sql: string, ...a: any[]) => raw.prepare(sql).all(...a);

async function freeGame(key: string, id: string) {
  expect((await call("POST", "/api/z", { id, startRound: roundOf(T) + 1200, callSeconds: 12, cap: 10, demo: true }, { "x-organizer": key })).status).toBe(200);
  expect((await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, { "x-organizer": key })).status).toBe(200);
}
const upsize = (key: string, id: string, pack: unknown) => call("POST", `/api/z/${id}/upsize`, { pack }, { "x-organizer": key });
const game = (id: string) => rows("SELECT id, org, cap, pack, start_round, config FROM engagement WHERE id=?", id)[0];

describe("a published free game is made bigger with a paid size", () => {
  beforeEach(async () => { await boot("1"); });

  test("choosing a size unlocks nothing: unpaid, the game stays free and only the chosen size is payable", async () => {
    const a = await organizer("free1@acme.com"); await freeGame(a.key, "free0001");
    const before = game("free0001");
    expect(await j(await payable(a.who, "free0001"))).toMatchObject({ owner: true, item: null, paid: false });
    expect((await upsize(a.key, "free0001", 250)).status).toBe(200);
    expect(await j(await payable(a.who, "free0001"))).toMatchObject({ owner: true, item: "250", paid: false });
    expect(game("free0001")).toEqual(before);
  });

  test("only the listed paid sizes, only the Organizer of that game", async () => {
    const a = await organizer("free2@acme.com"), b = await organizer("free2b@evil.com"); await freeGame(a.key, "free0002");
    for (const bad of [10, 11, 50, 99, 101, 0, "abc"]) expect((await upsize(a.key, "free0002", bad)).status).toBe(400);
    expect((await upsize(b.key, "free0002", 100)).status).toBe(404);
    for (const under of ["10", "50", "99"]) expect(await j(await paid(a.who, "free0002", under, "GAME-tambola-u" + under))).toMatchObject({ error: "game_refused" });
    expect(game("free0002").pack).toBeLessThanOrEqual(10);
  });

  test("paid: the size rises to what was paid; game id, numbers, settings and joined people stay; a repeat changes nothing", async () => {
    const a = await organizer("free3@acme.com"); await freeGame(a.key, "free0003");
    await upsize(a.key, "free0003", 100);
    raw.prepare("UPDATE engagement SET start_round=? WHERE id='free0003'").run(roundOf(T) - 50); // already playing
    const before = game("free0003");
    const people = () => JSON.stringify(rows("SELECT * FROM participant"));
    const joined = people();
    expect((await paid(a.who, "free0003", "100", "free0003")).status).toBe(200);
    const after = game("free0003");
    expect(after).toMatchObject({ pack: 100, cap: 100, start_round: before.start_round, org: before.org });
    expect(JSON.parse(after.config).demo).toBeUndefined();
    expect(people()).toBe(joined);
    expect(await j(await paid(a.who, "free0003", "100", "free0003"))).toMatchObject({ repeat: true });
    raw.prepare("UPDATE console_paid SET state='marking', at_ms=0 WHERE order_ref='free0003'").run();
    expect((await paid(a.who, "free0003", "100", "free0003")).status).toBe(200);
    expect(rows("SELECT id FROM payment WHERE id='free0003'").length).toBe(1);
    expect(rows("SELECT id FROM entitlement WHERE payment_id='free0003'").length).toBe(1);
    expect(await j(await payable(a.who, "free0003"))).toMatchObject({ paid: true, item: "100" });
    expect((await upsize(a.key, "free0003", 250)).status).toBe(409);
  });

  test("payments off: nothing is noted, nothing is payable, a paid notice changes nothing", async () => {
    const a = await organizer("free4@acme.com"); await freeGame(a.key, "free0004");
    await upsize(a.key, "free0004", 100);
    (env as any).PAY_VIA_CONSOLE = "0";
    const r = await upsize(a.key, "free0004", 250);
    expect(r.status).toBe(409); expect((await j(r)).error).toContain("cannot be paid for just now");
    expect((await paid(a.who, "free0004", "100", "free0004")).status).toBe(404);
    expect(game("free0004").pack).toBeLessThanOrEqual(10);
  });

  test("a free game that has ended: nothing is payable, no size is noted, a paid notice changes nothing and is refused for review", async () => {
    const a = await organizer("free5@acme.com"); await freeGame(a.key, "free0005");
    await upsize(a.key, "free0005", 250);
    raw.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES('free0005',?,'test') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms").run(T - 1000);
    const before = game("free0005");
    expect(await j(await payable(a.who, "free0005"))).toMatchObject({ owner: true, item: null, paid: false });
    expect((await upsize(a.key, "free0005", 100)).status).toBe(409);
    expect(await j(await paid(a.who, "free0005", "250", "free0005"))).toMatchObject({ error: "game_refused" });
    expect(game("free0005")).toEqual(before);
    expect(rows("SELECT id FROM payment").length).toBe(0);
    const s = await j(await call("GET", "/api/z/free0005/summary", undefined, { "x-organizer": a.key }));
    expect(s.nextSteps.some((x: any) => /make it a real game/i.test(x.step))).toBe(false);
  });

  const flags = () => rows("SELECT k FROM kv WHERE k LIKE 'review/upgrade/%'").map((r: any) => r.k);
  const ownerMails = () => rows("SELECT * FROM outbox WHERE subject LIKE '%Review needed%'");

  test("a payment that can no longer be applied: one review flag and one owner e-mail, repeats add nothing", async () => {
    const a = await organizer("free6@acme.com"); await freeGame(a.key, "free0006");
    await upsize(a.key, "free0006", 250);
    raw.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES('free0006',?,'test') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms").run(T - 1000);
    for (let i = 0; i < 2; i++) expect(await j(await paid(a.who, "free0006", "250", "free0006"))).toMatchObject({ error: "game_refused" });
    expect(flags()).toEqual(["review/upgrade/free0006"]);
    expect(ownerMails().length).toBe(1);
    expect(ownerMails()[0].to_addr).toBe("hello@corporatetambola.com");
  });

  test("an applied payment raises no flag", async () => {
    const a = await organizer("free7@acme.com"); await freeGame(a.key, "free0007");
    await upsize(a.key, "free0007", 100);
    expect((await paid(a.who, "free0007", "100", "free0007")).status).toBe(200);
    expect(flags()).toEqual([]);
    expect(ownerMails().length).toBe(0);
  });

  test("a game ended early (before its scheduled end) takes no upgrade payment from that moment", async () => {
    const a = await organizer("free8@acme.com"); await freeGame(a.key, "free0008");
    await upsize(a.key, "free0008", 100);
    raw.prepare("UPDATE engagement SET start_round=? WHERE id='free0008'").run(roundOf(T) - 50);
    raw.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES('free0008',?,'phones') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms, end_src=excluded.end_src").run(T + 3_600_000);
    expect(await j(await payable(a.who, "free0008"))).toMatchObject({ item: "100" });
    raw.prepare("UPDATE life SET end_ms=?, end_src='phones' WHERE eid='free0008'").run(T - 1000);
    expect(await j(await payable(a.who, "free0008"))).toMatchObject({ item: null, paid: false });
  });

  test("the screens are told when payments are off", async () => {
    expect((await j(await call("GET", "/api/payments/status"))).paymentsOff).toBe(false);
    (env as any).PAY_VIA_CONSOLE = "0";
    expect((await j(await call("GET", "/api/payments/status"))).paymentsOff).toBe(true);
  });
});
