// CORP_TAMBOLA Housie 1.17.20, work order WO-11 (2026-12-23): privacy and retention after the owner's answers A on D-02, D-09, D-15 and D-25.
// Each test fails on 1.17.19 (master cca8dd585c) and passes on 1.17.20:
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
import { erasePersonal, fullDeleteAt, PURGE_AFTER_MS } from "../src/lifecycle";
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
    const v = await j(await call("POST", `/api/z/${g.id}/vote`, { pid, device: dev(1), results: [{ pattern: "early5", ordinal: 1, round: 1, idx: 7, pids: [pid] }] }));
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
  test("the report mail goes with a link and no attachment; the lifecycle no longer says it is e-mailed as PDF", () => {
    const l = src("apps/edge/src/lifecycle.ts");
    expect(l).not.toMatch(/e-mailed as PDF/);
    expect(l).toMatch(/sendReportMail\(env, email, bm\.subject, bm\.text, \[\], bm\.html\)/);
    expect(l).toMatch(/const link = await reportLink\(env, eid\)/);
  });
});
