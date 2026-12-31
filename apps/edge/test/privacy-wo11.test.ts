// CORP_TAMBOLA Housie 1.17.21, work order WO-11 (2026-12-24): privacy and retention after the owner's answers A on D-02, D-09, D-15 and D-25.
// Each test fails on 1.17.19 (master cca8dd585c) and passes on 1.17.21 (built on 1.17.20, WO-10):
//   REG-S0315 (D-25)  a new game made without saying how people get in is an ID game (no mobile number asked);
//   REG-S0291 (D-25)  in an ID game the kept prize record holds the ID only, and the winner confirms without typing a name; the record stays after the 24-hour deletion;
//   AUD-HSE-01        the organizer's change of who receives a prize moves the winners record too (the report and game log read it);
//   AUD-HSE-02 / -06  the code comments no longer say "nobody can change a winner" or describe tick boxes;
//   REG-S0312 (D-09)  the report mail carries a link and no attachment, and the code no longer says the report is e-mailed as a PDF.
// Fixtures use only .test / .invalid style data and generated numbers.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join as pjoin } from "node:path";
import { HOUR, PLAT, T, W, call, callRaw, dev, eng, j, join, keyH, one, paidGame, q, reset, restore, uid } from "./param-harness";
import { openPii } from "../src/pii";
import { cfgOfRow, erasePersonal, fullDeleteAt, PURGE_AFTER_MS, reportApi, reportLink } from "../src/lifecycle";
import { saveGameLog } from "../src/gamelog";
import { emptyAgg } from "../src/report-layout";
import { sentReports } from "../src/mail";
import { NEW_GAME_VERIFY } from "../../../packages/beacon/src/config";

beforeEach(() => reset());
afterEach(restore);
const seatOf = (p: string) => Number(p.split("x")[0]);
const src = (rel: string) => readFileSync(pjoin(import.meta.dir, "..", "..", "..", rel), "utf8");

describe("REG-S0315 / D-25: ID only by default", () => {
  test("a game created through the API without `verify` is an ID game: the organizer's summary and the public page say id", async () => {
    expect(NEW_GAME_VERIFY).toBe("id");
    const id = uid("IDD");
    expect((await callRaw("POST", "/api/z", eng(id), PLAT)).status).toBe(200); // the real handler, no test wrapper
    const s = await j(await call("GET", `/api/z/${id}/summary`, undefined, PLAT));
    expect(s.verify).toBe("id");
    const stored = JSON.parse(one("SELECT config FROM engagement WHERE id=?", id).config || "{}");
    expect(stored.verify).toBe("id");
  });
  test("an organizer can still choose the mobile number explicitly, and an older game stored without `verify` keeps its meaning", async () => {
    const id = uid("IDM");
    expect((await callRaw("POST", "/api/z", eng(id, { verify: "mobile" }), PLAT)).status).toBe(200);
    expect((await j(await call("GET", `/api/z/${id}/summary`, undefined, PLAT))).verify).toBe("mobile");
    const old = uid("IDO"); // an older game: made with the default, then its stored settings put back to how a game stored before 1.17.21 looks (no `verify` at all)
    expect((await callRaw("POST", "/api/z", eng(old), PLAT)).status).toBe(200);
    const c = JSON.parse(one("SELECT config FROM engagement WHERE id=?", old).config || "{}"); delete c.verify;
    W.raw.prepare("UPDATE engagement SET config=? WHERE id=?").run(JSON.stringify(c), old);
    expect((await j(await call("GET", `/api/z/${old}/summary`, undefined, PLAT))).verify).toBe("mobile");
  });
});

describe("REG-S0291 / D-25: the kept winner record of an ID game holds the ID only", () => {
  test("a listed person with a name on the list wins: the prize record keeps the ID, no name, no number; confirming needs no name; the record outlives the 24-hour deletion", async () => {
    const g = await paidGame({ cap: 20, over: { whoCanJoin: "list" } });
    expect((await call("PATCH", `/api/z/${g.id}/settings`, { verify: "id" }, keyH(g.key))).status).toBe(200);
    expect((await call("POST", `/api/z/${g.id}/people`, { people: [{ empId: "E1", name: "Listed Person" }] }, keyH(g.key))).status).toBe(200);
    const jr = await call("POST", `/api/z/${g.id}/join`, { empId: "E1", device: dev(1) });
    expect(jr.status).toBe(200);
    const pid = (await j(jr)).pid as string; expect(pid).toBeTruthy();
    const v = await j(await call("POST", `/api/z/${g.id}/vote`, { pid, device: dev(1), results: [{ pattern: "early5", ordinal: 1, round: 1, idx: 7, pids: [pid] }] }, {}, T + 3 * 3_600_000)); // after that number has been called
    expect(v.accepted).toBe(1);
    const row = one("SELECT pii FROM prize WHERE eid=? AND seat=?", g.id, seatOf(pid));
    const kept = await openPii(W.env as any, row.pii);
    expect([kept?.name ?? "", kept?.phone ?? "", kept?.empId ?? ""]).toEqual(["", "", "E1"]);
    const c = await call("POST", `/api/z/${g.id}/confirm`, { pid, device: dev(1) }); // no name, no number
    expect(c.status).toBe(200);
    const after = await openPii(W.env as any, one("SELECT pii, confirmed_ms FROM prize WHERE eid=? AND seat=?", g.id, seatOf(pid)).pii);
    expect([after?.name ?? "", after?.phone ?? "", after?.empId ?? ""]).toEqual(["", "", "E1"]);
    const typed = await call("POST", `/api/z/${g.id}/confirm`, { pid, device: dev(1), name: "Typed Anyway" }); // a name sent anyway is not kept
    expect(typed.status).toBe(200);
    expect((await openPii(W.env as any, one("SELECT pii FROM prize WHERE eid=? AND seat=?", g.id, seatOf(pid)).pii))?.name ?? "").toBe("");
    await erasePersonal(W.env as any, g.id, T + 30 * HOUR, "auto"); // the 24-hour deletion of the participants
    expect(q("SELECT seat FROM prize WHERE eid=?", g.id).map((r) => r.seat)).toEqual([seatOf(pid)]);
    expect(q("SELECT seat FROM winner WHERE eid=?", g.id).map((r) => r.seat)).toEqual([seatOf(pid)]);
    expect(q("SELECT pid FROM participant WHERE eid=?", g.id)).toEqual([]);
  });
  test("D-15 table: participants go within 24 hours of the end; winners and the game record stay to the end of the 365th day", () => {
    expect(PURGE_AFTER_MS).toBeLessThanOrEqual(21 * HOUR); // + up to 3 hours of a late job stays inside 24
    const end = Date.UTC(2026, 11, 23, 10, 0, 0);
    expect(fullDeleteAt(end) - end).toBeGreaterThanOrEqual(365 * 24 * HOUR);
    expect(fullDeleteAt(end) - end).toBeLessThan(367 * 24 * HOUR);
  });
});

describe("AUD-HSE-01: an organizer's change of the prize moves the winners record", () => {
  test("override to another claimant: the winners record names the new ticket (number and time kept, source 'organizer'); override to nobody removes it", async () => {
    const g = await paidGame({ cap: 20 });
    const a = (await j(await join(g.id, 1))).pid as string, b = (await j(await join(g.id, 2))).pid as string;
    for (const p of [a, b]) W.raw.prepare("INSERT INTO claim(eid,pid,pattern,round,idx,at_ms) VALUES(?,?,?,?,?,?)").run(g.id, p, "early5", 1, 7, T);
    const pii = one("SELECT pii FROM participant WHERE eid=? AND pid=?", g.id, a).pii;
    W.raw.prepare("INSERT INTO prize(eid,round,pattern,ordinal,seat,pii,orig) VALUES(?,?,?,?,?,?,?)").run(g.id, 1, "early5", 1, seatOf(a), pii, pii);
    W.raw.prepare("INSERT INTO winner(eid,round,pattern,ordinal,seat,idx,at_ms,src) VALUES(?,?,?,?,?,?,?,?)").run(g.id, 1, "early5", 1, seatOf(a), 7, T + 1000, "phones");
    expect((await call("POST", `/api/z/${g.id}/override`, { round: 1, pattern: "early5", ordinal: 1, seat: seatOf(b) }, keyH(g.key))).status).toBe(200);
    expect(q("SELECT seat, idx, at_ms, src FROM winner WHERE eid=? AND pattern='early5'", g.id)).toEqual([{ seat: seatOf(b), idx: 7, at_ms: T + 1000, src: "organizer" }]);
    expect((await call("POST", `/api/z/${g.id}/override`, { round: 1, pattern: "early5", ordinal: 1, seat: null }, keyH(g.key))).status).toBe(200);
    expect(q("SELECT seat FROM winner WHERE eid=?", g.id)).toEqual([]);
  });
});

describe("AUD-HSE-02 / AUD-HSE-06 / REG-S0312: the code says what it does", () => {
  test("winners.ts no longer says the organizer has no way to change a winner, and names the override", () => {
    const w = src("apps/edge/src/winners.ts").split("\n").slice(0, 12).join("\n");
    expect(w).not.toMatch(/no way to\s*(\/\/)?\s*post, change or remove a winner/);
    expect(w).toMatch(/overridePrize/);
  });
  test("consent.ts and z.js no longer describe tick boxes the pages do not have", () => {
    const c = src("apps/edge/src/consent.ts"), z = src("apps/web/public/z.js");
    expect(c).not.toMatch(/A person ticks a box/);
    expect(c).not.toMatch(/the person DID tick/);
    expect(z).not.toMatch(/the button stays off until both boxes are ticked/);
  });
  test("the lifecycle no longer says the report is e-mailed as PDF (the mail itself is checked by behaviour below: link, no attachment)", () => {
    expect(src("apps/edge/src/lifecycle.ts")).not.toMatch(/e-mailed as PDF/);
  });
});

// ---------------------------------------------------------------------------------------------------- audit of PR 88 (MAJ-1, MED-1, MED-2, MED-4)
/** A game with two claimants of Early 5 (tickets a and b), the phones' result on ticket a (number 8, a fixed time), and the evidence of when each ticket checked in. */
async function twoClaimants() {
  const g = await paidGame({ cap: 20 });
  const a = (await j(await join(g.id, 1))).pid as string, b = (await j(await join(g.id, 2))).pid as string;
  for (const p of [a, b]) W.raw.prepare("INSERT INTO claim(eid,pid,pattern,round,idx,at_ms) VALUES(?,?,?,?,?,?)").run(g.id, p, "early5", 1, 7, T);
  const pii = one("SELECT pii FROM participant WHERE eid=? AND pid=?", g.id, a).pii;
  W.raw.prepare("INSERT INTO prize(eid,round,pattern,ordinal,seat,pii,orig) VALUES(?,?,?,?,?,?,?)").run(g.id, 1, "early5", 1, seatOf(a), pii, pii);
  W.raw.prepare("INSERT INTO winner(eid,round,pattern,ordinal,seat,idx,at_ms,src) VALUES(?,?,?,?,?,?,?,?)").run(g.id, 1, "early5", 1, seatOf(a), 7, T + 1000, "phones");
  W.raw.prepare("INSERT INTO kv(k,v) VALUES(?,?)").run(`wev/${g.id}/${seatOf(a)}`, JSON.stringify({ t: 111 }));
  W.raw.prepare("INSERT INTO kv(k,v) VALUES(?,?)").run(`present/${g.id}/${seatOf(b)}`, JSON.stringify({ t: 222 }));
  return { g, a, b };
}
const move = (g: { id: string; key: string }, seat: number | null) => call("POST", `/api/z/${g.id}/override`, { round: 1, pattern: "early5", ordinal: 1, seat }, keyH(g.key));
/** The game is over, its log is saved and its report is ready (what the scheduled pass leaves behind about 3 minutes after the end). */
async function endedWithSavedLog(id: string, endMs: number) {
  W.raw.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES(?,?,'phones') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms").run(id, endMs);
  const e = one("SELECT * FROM engagement WHERE id=?", id);
  const kvOf = { get: async (k: string) => (one("SELECT v FROM kv WHERE k=?", k) as any)?.v ?? null, put: async () => {} };
  await saveGameLog(W.env as any, kvOf as any, e, cfgOfRow(e), endMs + 180_000, { endMs, endReason: "All prizes were awarded after 8 numbers.", numbersCalled: 8, firstNumberMs: null });
  W.raw.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(`rpt/${id}`, JSON.stringify({ stage: "done", next: 0, total: 2, chunks: 0, sentParts: 1, started: endMs, tl: [], agg: emptyAgg(), inv: {} }));
}
const liveReport = async (id: string, now: number) => (await (await reportApi(W.env as any, id, new URL(await reportLink(W.env as any, id)), now)).json()) as any;

describe("audit MAJ-1: a prize moved after the game reaches the saved game log and the report", () => {
  test("the log is saved at the end naming ticket a; the organizer moves the prize to b: winners record, live report and GET /gamelog (saved) all name b, number 8 kept", async () => {
    const { g, a, b } = await twoClaimants();
    const END = T + 3 * HOUR;
    await endedWithSavedLog(g.id, END);
    const before = await j(await call("GET", `/api/z/${g.id}/gamelog`, undefined, keyH(g.key), END + 10 * 60_000));
    expect(before.saved).toBe(true); expect(before.prizes.map((p: any) => [p.ticket, p.callNo])).toEqual([[seatOf(a), 8]]);
    expect((await move(g, seatOf(b))).status).toBe(200);
    expect(q("SELECT seat, idx, src FROM winner WHERE eid=?", g.id)).toEqual([{ seat: seatOf(b), idx: 7, src: "organizer" }]);
    const rep = await liveReport(g.id, END + 20 * 60_000);
    const early = rep.base.prizes.find((p: any) => p.round === 1 && p.winners.length);
    expect(early.winners.map((w: any) => [w.seat, w.callNo])).toEqual([[seatOf(b), 8]]);
    const after = await j(await call("GET", `/api/z/${g.id}/gamelog`, undefined, keyH(g.key), END + 30 * 60_000));
    expect(after.saved).toBe(true);
    expect(after.prizes.map((p: any) => [p.ticket, p.callNo, p.atMs])).toEqual([[seatOf(b), 8, T + 1000]]);
    expect(after.endReason).toBe("All prizes were awarded after 8 numbers."); // only the prize lines were refreshed, the rest of the saved log is as it was
    expect((await move(g, null)).status).toBe(200);
    expect((await j(await call("GET", `/api/z/${g.id}/gamelog`, undefined, keyH(g.key), END + 40 * 60_000))).prizes).toEqual([]);
  });
});

describe("audit MED-1: one change is one unit of work", () => {
  test("a forced failure on the winners row changes nothing (prize rows, winners row, saved log); the retry keeps the number and the time", async () => {
    const { g, a, b } = await twoClaimants();
    await endedWithSavedLog(g.id, T + 3 * HOUR);
    const real = W.env.DB as any;
    const failing = (st: any): any => ({ ...st, bind: (...v: unknown[]) => failing(st.bind(...v)), run: async () => { throw new Error("D1_ERROR: forced for the test"); }, runSync: () => { throw new Error("D1_ERROR: forced for the test"); } });
    (W.env as any).DB = { prepare: (sql: string) => (/^INSERT INTO winner/.test(sql) ? failing(real.prepare(sql)) : real.prepare(sql)), batch: real.batch };
    let r: Response | null = null; try { r = await move(g, seatOf(b)); } catch { r = null; }
    (W.env as any).DB = real;
    expect(r === null || r.status >= 500).toBe(true); // the call answers an error
    expect(q("SELECT seat FROM prize WHERE eid=?", g.id).map((x) => x.seat)).toEqual([seatOf(a)]);
    expect(q("SELECT seat, idx, at_ms, src FROM winner WHERE eid=?", g.id)).toEqual([{ seat: seatOf(a), idx: 7, at_ms: T + 1000, src: "phones" }]);
    expect(JSON.parse(one("SELECT v FROM kv WHERE k=?", `glog/${g.id}`).v).prizes.map((p: any) => p.ticket)).toEqual([seatOf(a)]);
    expect(q("SELECT k FROM kv WHERE k LIKE ?", `override/${g.id}/%`)).toEqual([]);
    expect((await move(g, seatOf(b))).status).toBe(200); // the organizer presses again
    expect(q("SELECT seat, idx, at_ms, src FROM winner WHERE eid=?", g.id)).toEqual([{ seat: seatOf(b), idx: 7, at_ms: T + 1000, src: "organizer" }]);
  });
  test("two changes of the same prize at the same moment leave exactly one winners row", async () => {
    const { g, a, b } = await twoClaimants();
    const [r1, r2] = await Promise.all([move(g, seatOf(b)), move(g, seatOf(a))]);
    expect([r1.status, r2.status]).toEqual([200, 200]);
    expect(q("SELECT COUNT(*) AS n FROM winner WHERE eid=? AND pattern='early5'", g.id)[0].n).toBe(1);
    expect(q("SELECT COUNT(*) AS n FROM prize WHERE eid=? AND pattern='early5'", g.id)[0].n).toBe(1);
  });
  test("check-in evidence follows the prize: the old winner's goes, the new winner's is kept (audit MED-4 a, b)", async () => {
    const { g, a, b } = await twoClaimants();
    expect((await move(g, seatOf(b))).status).toBe(200);
    expect(one("SELECT v FROM kv WHERE k=?", `wev/${g.id}/${seatOf(a)}`)).toBeNull();
    expect(JSON.parse(one("SELECT v FROM kv WHERE k=?", `wev/${g.id}/${seatOf(b)}`).v)).toEqual({ t: 222 });
  });
});

describe("audit MED-2: in an ID game the organizer's report prints the ID, and the mail carries a link with no attachment", () => {
  test("the report names an ID-game winner by the ID (never an empty name), with no number; the report e-mail has the link and no attachment", async () => {
    const g = await paidGame({ cap: 20, over: { whoCanJoin: "list" } });
    expect((await call("PATCH", `/api/z/${g.id}/settings`, { verify: "id" }, keyH(g.key))).status).toBe(200);
    expect((await call("POST", `/api/z/${g.id}/people`, { people: [{ empId: "E1", name: "Listed Person" }] }, keyH(g.key))).status).toBe(200);
    const pid = (await j(await call("POST", `/api/z/${g.id}/join`, { empId: "E1", device: dev(1) }))).pid as string;
    expect((await j(await call("POST", `/api/z/${g.id}/vote`, { pid, device: dev(1), results: [{ pattern: "early5", ordinal: 1, round: 1, idx: 7, pids: [pid] }] }, {}, T + 3 * 3_600_000))).accepted).toBe(1); // after that number has been called
    const END = T + 3 * HOUR;
    sentReports.length = 0;
    W.raw.prepare("INSERT INTO life(eid,end_ms,end_src) VALUES(?,?,'phones') ON CONFLICT(eid) DO UPDATE SET end_ms=excluded.end_ms, end_src='phones'").run(g.id, END);
    const { lifecycleTick } = await import("../src/lifecycle");
    for (let i = 0; i < 20 && !sentReports.length; i++) await lifecycleTick(W.env as any, END + 5 * 60_000);
    expect(sentReports.length).toBeGreaterThan(0);
    for (const m of sentReports) { expect(m.attachments).toEqual([]); expect(m.text).toContain(`/report.html?e=${encodeURIComponent(g.id)}&k=`); }
    const rep = await liveReport(g.id, END + 10 * 60_000);
    const w = rep.base.prizes.flatMap((p: any) => p.winners)[0];
    expect([w.seat, w.name, w.phone]).toEqual([seatOf(pid), "E1", null]);
    expect(JSON.stringify(rep.base.prizes)).not.toContain("Listed Person");
  });
});

describe("audit MED-4 c, d: the phone page of an ID game asks a winner for nothing and sends nothing personal", () => {
  /** The winner-card code of z.js, run on its own with the few things it uses (no browser needed). */
  function cardOf(verify: string, sent: any[]) {
    const z = src("apps/web/public/z.js");
    const from = z.indexOf("  const CF = {"), to = z.indexOf("  function prizesCard()");
    expect(from).toBeGreaterThan(0); expect(to).toBeGreaterThan(from);
    const els: Record<string, any> = {};
    const document = { getElementById: (id: string) => els[id] ?? null };
    const make = new Function("DEMO", "PRIZES", "INFO", "esc", "store", "api", "EID", "paint", "RAW", "document", z.slice(from, to) + "\nreturn { CF, confirmCard, bindConfirm };");
    const api = async (m: string, path: string, body: unknown) => { sent.push({ m, path, body }); return { ok: true }; };
    const out = make(false, [{ p: 1 }], { verify }, (s: unknown) => String(s), { get: () => "d".repeat(32), set: () => {} }, api, "G-1", () => {}, /x^/, document);
    return { ...out, els };
  }
  test("ID game: the card has no name or number box; Confirm sends the ticket and device only", async () => {
    const sent: any[] = []; const c = cardOf("id", sent);
    c.CF.loaded = true; c.CF.name = "Listed Person"; c.CF.phone = "x";
    const html = c.confirmCard({ phase: "ended", pid: "1x0123456789ab" });
    expect(html).toMatch(/Confirm your prize details/); expect(html).not.toMatch(/cfnm|cfph|Your name|mobile number/);
    c.els.cfgo = { onclick: null }; c.bindConfirm({ pid: "1x0123456789ab" });
    await c.els.cfgo.onclick();
    expect(sent).toEqual([{ m: "POST", path: "/api/z/G-1/confirm", body: { pid: "1x0123456789ab", device: "d".repeat(32) } }]);
    c.CF.confirmed = true; expect(c.confirmCard({ phase: "ended" })).not.toMatch(/Listed Person|cfedit/);
  });
  test("a mobile-number game keeps both boxes and sends what the winner typed (unchanged)", async () => {
    const sent: any[] = []; const c = cardOf("mobile", sent);
    c.CF.loaded = true;
    expect(c.confirmCard({ phase: "ended" })).toMatch(/id="cfnm"[\s\S]*id="cfph"/);
    c.els.cfgo = { onclick: null }; c.CF.name = "N"; c.CF.phone = "P"; c.bindConfirm({ pid: "1x0123456789ab" });
    await c.els.cfgo.onclick();
    expect(sent[0].body).toEqual({ pid: "1x0123456789ab", device: "d".repeat(32), name: "N", phone: "P" });
  });
});
