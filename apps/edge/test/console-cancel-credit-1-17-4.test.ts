// 1.17.4 round 4 (owner ruling 5 Dec 2026; console 0.4.7, branch console-cancel-credit): with PAY_VIA_CONSOLE=1, a game paid through the console that is cancelled before its start
// gets its money back from the console as Moneypenny Credits. Housie then keeps no credit of its own, says the owner's sentence in the cancel preview and mail, and refuses to move
// (reopen) that cancelled game, because its money has already gone back to Moneypenny. With the flag off (the roll-back switch) the move stays refused (audit E1); only the words change back, and a game paid through Housie's own checkout moves as before.
// FALSIFIED BY: a Housie credit row made from a console payment; the old "stays as credit ... move this game" mail for a console-paid game; a reopen that succeeds for it; a summary that offers the Move box.
import { afterEach, describe, expect, test } from "bun:test";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
// @ts-ignore the contract kit is plain JavaScript copied from the console repo
import { makeCtx, buildAssertion } from "./console-contract/kit.mjs";

const T = Date.UTC(2026, 9, 1, 10, 0, 0), GEN = 1692803367;
const roundOf = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const SENTENCE = "A cancelled payment comes back as Moneypenny Credits, valid for 365 days; a wrong or double charge is refunded in full."; // 1.17.20 (WO-10): the owner's one refund sentence (D-06 A) replaced the 5 Dec Moneypenny Credits sentence
const NO_MOVE = "This game's payment came back as Moneypenny Credits. Please create a new game and use the credits.";
let env: Env, ctx: any, n = 0, raw: any;
const origin = "https://tambola.test";
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

async function boot() {
  ctx = await makeCtx();
  const d = makeD1(); raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", DAILY_WRITE_BUDGET: "10000000", PHONE_SALT: "salt", DATA_KEY: "k", PUBLIC_ORIGIN: origin, CONSOLE_ORIGIN: "https://console.test", CONSOLE_PUBKEYS: "k1:" + ctx.publicB64u, PAY_VIA_CONSOLE: "1" } as unknown as Env;
}
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, T);
const j = async (r: Response) => (await r.json()) as any;
async function person(email: string) { const name = "p" + ++n; ctx.people[name] = { email, sub: await sha("email|" + email) }; return name; }
const asr = async (spec: any) => (await buildAssertion(ctx, spec, origin, T)).token;
const paid = async (who: string, eid: string, item: string, orderRef: string) => call("POST", "/api/console/paid", { assertion: await asr({ act: "paid", person: who, eid }), eid, item, orderRef });
const rows = (sql: string, ...a: any[]) => raw.prepare(sql).all(...a);

/** a published game of 50 people, paid through the console (Moneypenny order GAME-...), then cancelled before its start */
async function consolePaidThenCancelled(id: string) {
  await boot();
  const email = id + "@acme.com";
  const s = await j(await call("POST", "/api/start", { email }, { "cf-connecting-ip": "10.2.0." + ++n }));
  const key = s.token as string, who = await person(email);
  expect((await call("POST", "/api/z", { id, startRound: roundOf(T) + 1200, callSeconds: 12, cap: 50 }, { "x-organizer": key })).status).toBe(200);
  await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, { "x-organizer": key });
  expect((await paid(who, id, "100", "GAME-tambola-" + id)).status).toBe(200);
  const pre = await j(await call("GET", `/api/z/${id}/cancel-preview`, undefined, { "x-organizer": key }));
  const c = await call("POST", `/api/z/${id}/cancel`, { confirmations: 3 }, { "x-organizer": key });
  expect(c.status).toBe(200);
  return { key, pre, cancel: await j(c) };
}
const mails = (like: string) => { try { return rows("SELECT subject, body FROM outbox WHERE subject LIKE ? ORDER BY id", like) as { subject: string; body: string }[]; } catch { return []; } };

describe("flag on: a console-paid game cancelled before its start", () => {
  test("no Housie credit is made; the preview and the cancel answer carry the owner's sentence; the mail says it and offers no move", async () => {
    const { pre, cancel } = await consolePaidThenCancelled("ccred001");
    expect(pre).toMatchObject({ canCancel: true, paid: true, consoleCredit: true, creditLine: SENTENCE });
    expect(rows("SELECT id FROM credit").length).toBe(0);
    expect(cancel).toMatchObject({ ok: true, cancelled: true, consoleCredit: true, creditLine: SENTENCE });
    expect(cancel.rescheduleUntilMs).toBeUndefined();
    const m = mails("%Game cancelled:%");
    expect(m.length > 0).toBe(true);
    for (const x of m) { expect(x.body).toContain("Your game is cancelled. " + SENTENCE); expect(x.body).not.toMatch(/stays as credit|move this game|no credit/i); }
  });
  test("reopen (move to a new date) is refused with the Moneypenny message, and nothing changes", async () => {
    const { key } = await consolePaidThenCancelled("ccred002");
    const r = await call("POST", "/api/z/ccred002/reopen", { startRound: roundOf(T) + 5000 }, { "x-organizer": key });
    expect(r.status).toBe(409);
    expect(await j(r)).toMatchObject({ error: NO_MOVE, code: "console-credit" });
    expect(rows("SELECT cancelled_ms FROM engagement WHERE id='ccred002'")[0].cancelled_ms).toBe(T);
  });
  test("the summary the page reads says it cannot be moved, and why (so the page shows no date box)", async () => {
    const { key } = await consolePaidThenCancelled("ccred003");
    const s = await j(await call("GET", "/api/z/ccred003/summary", undefined, { "x-organizer": key }));
    expect(s).toMatchObject({ cancelled: true, canReschedule: false, consoleCredit: true, rescheduleReason: NO_MOVE });
  });
});

describe("flag off afterwards (the roll-back switch): the move stays refused, only the words change back (audit E1)", () => {
  test("the same console-paid cancelled game with PAY_VIA_CONSOLE off still cannot be moved: 409, nothing changes; the preview says why but gives no Moneypenny sentence", async () => {
    const { key } = await consolePaidThenCancelled("ccred004");
    delete (env as any).PAY_VIA_CONSOLE;
    const pre = await j(await call("GET", "/api/z/ccred004/cancel-preview", undefined, { "x-organizer": key }));
    expect(pre).toMatchObject({ cancelled: true, canReschedule: false, consoleCredit: true, rescheduleReason: NO_MOVE });
    expect(pre.creditLine).toBeUndefined();
    const r = await call("POST", "/api/z/ccred004/reopen", { startRound: roundOf(T) + 5000 }, { "x-organizer": key });
    expect(r.status).toBe(409);
    expect(await j(r)).toMatchObject({ error: NO_MOVE, code: "console-credit" });
    expect(rows("SELECT cancelled_ms FROM engagement WHERE id='ccred004'")[0].cancelled_ms).toBe(T);
    (env as any).PAY_VIA_CONSOLE = "0"; // the documented roll-back value, not just unset
    expect((await call("POST", "/api/z/ccred004/reopen", { startRound: roundOf(T) + 5000 }, { "x-organizer": key })).status).toBe(409);
  });
  test("flag 0, a game paid through Housie's own checkout (pay_...) and cancelled still moves as before (200)", async () => {
    await boot(); (env as any).PAY_VIA_CONSOLE = "0";
    const email = "own@acme.com";
    const s = await j(await call("POST", "/api/start", { email }, { "cf-connecting-ip": "10.3.0." + ++n }));
    const key = s.token as string, id = "ccred005";
    expect((await call("POST", "/api/z", { id, startRound: roundOf(T) + 1200, callSeconds: 12, cap: 50 }, { "x-organizer": key })).status).toBe(200);
    await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, { "x-organizer": key });
    raw.prepare("UPDATE engagement SET pack=100 WHERE id=?").run(id);
    raw.prepare("INSERT INTO payment(id,org,email,pack,currency,amount,tax,status,created_ms,paid_ms,meta,eid) VALUES('pay_own1',(SELECT org FROM engagement WHERE id=?),?,100,'INR',1,0,'paid',?,?,'{}',?)").run(id, email, T, T, id);
    expect((await call("POST", `/api/z/${id}/cancel`, { confirmations: 3 }, { "x-organizer": key })).status).toBe(200);
    const pre = await j(await call("GET", `/api/z/${id}/cancel-preview`, undefined, { "x-organizer": key }));
    expect(pre.consoleCredit).toBeUndefined(); expect(pre.canReschedule).toBe(true);
    expect((await call("POST", `/api/z/${id}/reopen`, { startRound: roundOf(T) + 5000 }, { "x-organizer": key })).status).toBe(200);
  });
});