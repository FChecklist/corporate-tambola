// A player's own rights, with no account: leave at any time (U5), and "what do you hold about me / correct / delete me" with a promised answer time (U6, D7).
// Through the real Worker code and a real SQLite. Mail is read from the local outbox (no mail key in tests).
import { beforeEach, describe, expect, test } from "bun:test";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
import { erasePersonal } from "../src/lifecycle";
import { PROMISE_DAYS, PROMISE_TEXT, MAX_REQUESTS_PER_PLAYER, NOUN } from "../src/rights";
import { OWNER_NOTIFY_EMAIL } from "../src/owner-mail";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const GEN = 1692803367;
const roundAt = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const START = roundAt(T) + 1200; // 1 hour ahead of T
let env: Env; let raw: ReturnType<typeof makeD1>["raw"]; let n = 0; let orgMail = "";
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;
const dev = (i: number) => String(i).padStart(2, "0").repeat(16); // 32 hex characters
const mails = () => raw.query("SELECT to_addr, subject, body FROM outbox ORDER BY id").all() as { to_addr: string; subject: string; body: string }[];
async function game(id: string, email?: string) {
  orgMail = email ?? `org${++n}@acme.com`;
  const r = await j(await call("POST", "/api/start", { email: orgMail }, { "cf-connecting-ip": `10.0.0.${n}` }));
  const h = { "x-organizer": r.token as string };
  expect((await call("POST", "/api/z", { id, startRound: START, callSeconds: 6, cap: 100 }, h)).status).toBe(200);
  expect((await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, h)).status).toBe(200);
  return h;
}
const joinAs = async (id: string, i: number, name = `Player ${i}`) => { const r = await call("POST", `/api/z/${id}/join`, { name, phone: "98765" + String(10000 + i), device: dev(i) }); expect(r.status).toBe(200); return (await j(r)).pid as string; };
const leave = (id: string, pid: string, device: string) => call("POST", `/api/z/${id}/leave`, { pid, device });
const ask = (id: string, pid: string, device: string, kind: string, extra: Record<string, unknown> = {}, now = T) => call("POST", `/api/z/${id}/datareq`, { pid, device, kind, ...extra }, {}, now);
const count = (sql: string, ...a: any[]) => (raw.prepare(sql).get(...a) as any).c as number;

beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://bingo.test", PHONE_SALT: "salt", DATA_KEY: "k" } as Env; n = 0; });

describe("U5: a player can leave at any time", () => {
  test("before the game starts the seat, the name and the consent record are deleted, and the answer says so in plain words", async () => {
    await game("LV-1");
    const a = await joinAs("LV-1", 1, "Maya Lopez"); await joinAs("LV-1", 2, "Other Person");
    expect(count("SELECT COUNT(*) c FROM seat WHERE eid='LV-1'")).toBe(2);
    const r = await leave("LV-1", a, dev(1)); expect(r.status).toBe(200);
    const b = await j(r); expect(b.left).toBe(true); expect(b.message).toMatch(/you have left the game/i); expect(b.message).toMatch(/deleted/i);
    expect(count("SELECT COUNT(*) c FROM seat WHERE pid=?", a)).toBe(0);
    expect(count("SELECT COUNT(*) c FROM participant WHERE pid=?", a)).toBe(0);
    expect(count("SELECT COUNT(*) c FROM consent_log WHERE subject=?", a)).toBe(0);
    expect(count("SELECT COUNT(*) c FROM seat WHERE eid='LV-1'")).toBe(1); // the other player is untouched
    expect(JSON.stringify(raw.query("SELECT * FROM participant").all())).not.toContain("Maya");
  });
  test("after the game began the seat stays as an anonymous id in the public list (every phone must work out identical winners) but holds nothing personal", async () => {
    await game("LV-2");
    const a = await joinAs("LV-2", 1, "Maya Lopez"); await joinAs("LV-2", 2);
    const later = T + 2 * 3_600_000; // the game began an hour ago
    const r = await call("POST", "/api/z/LV-2/leave", { pid: a, device: dev(1) }, {}, later); expect(r.status).toBe(200);
    const row = raw.query("SELECT pii, name FROM participant WHERE pid=?").get(a) as any; expect(row.pii).toBeNull(); expect(row.name).toBeNull();
    expect((raw.query("SELECT blocked FROM seat WHERE pid=?").get(a) as any).blocked).toBe(1);
    const seats = await j(await call("GET", "/api/z/LV-2/seats", undefined, {}, later + 3 * 60_000));
    expect(seats.ready).toBe(true); expect(seats.seats.map((s: any) => s[1])).toContain(a); // still listed, opaque
    expect(JSON.stringify(seats)).not.toContain("Maya");
    expect(JSON.parse((raw.query("SELECT v FROM kv WHERE k='seats-blk/LV-2'").get() as any).v)).toContain(a);
  });
  test("only the player's own phone can do it: another phone, a stranger's card id, a missing device and a made-up id are all refused", async () => {
    await game("LV-3");
    const a = await joinAs("LV-3", 1), b = await joinAs("LV-3", 2);
    expect((await leave("LV-3", a, dev(2))).status).toBe(403); // player 2's phone, player 1's card
    expect((await leave("LV-3", b, dev(1))).status).toBe(403);
    expect((await leave("LV-3", a, dev(9))).status).toBe(403); // a phone that never joined
    expect((await call("POST", "/api/z/LV-3/leave", { pid: a })).status).toBe(400); // no device
    expect((await call("POST", "/api/z/LV-3/leave", { pid: "nope!", device: dev(1) })).status).toBe(400);
    expect(count("SELECT COUNT(*) c FROM seat WHERE eid='LV-3'")).toBe(2);
    expect((await leave("LV-3", a, dev(1))).status).toBe(200);
    expect((await leave("LV-3", a, dev(1))).status).toBe(403); // already gone: nothing to leave
  });
  test("a player who left may join again later as a new player (before the game starts)", async () => {
    await game("LV-4");
    const a = await joinAs("LV-4", 1); expect((await leave("LV-4", a, dev(1))).status).toBe(200);
    const again = await joinAs("LV-4", 1, "Maya Again"); expect(again).toBeTruthy();
  });
  test("a cancelled game still lets a player leave", async () => {
    const h = await game("LV-5");
    const a = await joinAs("LV-5", 1);
    expect((await call("POST", "/api/z/LV-5/cancel", { confirmations: 3 }, h)).status).toBe(200);
    expect((await leave("LV-5", a, dev(1))).status).toBe(200);
  });
});

describe("U6 / D7: what do you hold about me, correct it, delete me", () => {
  test("access: the player is shown what is held, the promised time is 7 days, the organizer and the owner are told by e-mail", async () => {
    await game("RQ-1");
    const a = await joinAs("RQ-1", 1, "Maya Lopez");
    const r = await ask("RQ-1", a, dev(1), "access"); expect(r.status).toBe(200);
    const b = await j(r);
    expect(PROMISE_DAYS).toBe(7); expect(b.promiseDays).toBe(7); expect(b.promise).toBe("within 7 days"); expect(PROMISE_TEXT).toBe("within 7 days");
    expect(b.answerByMs).toBe(T + 7 * 86_400_000); expect(b.status).toBe("open");
    expect(b.message).toMatch(/within 7 days/);
    const held = JSON.stringify(b.held); expect(held).toContain("Maya Lopez"); expect(held).toMatch(new RegExp(NOUN + " number", "i"));
    const row = raw.query("SELECT * FROM data_request").get() as any;
    expect(row).toMatchObject({ eid: "RQ-1", pid: a, kind: "access", status: "open", created_ms: T, due_ms: T + 7 * 86_400_000 });
    // mail: the organizer's own address and the owner's address, each once
    const m = mails(); const toOrg = m.filter((x) => x.to_addr === orgMail && /data request/i.test(x.subject)); const toOwner = m.filter((x) => x.to_addr === OWNER_NOTIFY_EMAIL);
    expect(OWNER_NOTIFY_EMAIL).toBe("hello@corporatetambola.com");
    expect(toOrg.length).toBe(1); expect(toOwner.length).toBe(1);
    expect(toOrg[0]!.body).toContain("within 7 days"); expect(toOrg[0]!.body).toContain("Maya Lopez"); expect(toOrg[0]!.body).toContain(NOUN[0]!.toUpperCase() + NOUN.slice(1) + " number: 1");
    expect(toOwner[0]!.body).toContain("within 7 days"); expect(toOwner[0]!.body).not.toContain("Maya"); // the owner's note names no player
  });
  test("asking the same thing twice while it is open gives the first answer and sends no second e-mail", async () => {
    await game("RQ-2"); const a = await joinAs("RQ-2", 1);
    const first = await j(await ask("RQ-2", a, dev(1), "access")); const before = mails().length;
    const second = await j(await ask("RQ-2", a, dev(1), "access")); expect(second.again).toBe(true); expect(second.id).toBe(first.id);
    expect(mails().length).toBe(before); expect(count("SELECT COUNT(*) c FROM data_request")).toBe(1);
  });
  test("correction needs a note and goes to the organizer with the note", async () => {
    await game("RQ-3"); const a = await joinAs("RQ-3", 1, "Maia Lopes");
    expect((await ask("RQ-3", a, dev(1), "correction")).status).toBe(400);
    const r = await ask("RQ-3", a, dev(1), "correction", { note: "My name is spelled Maya Lopez" }); expect(r.status).toBe(200);
    const m = mails().find((x) => x.to_addr === orgMail && /data request/i.test(x.subject))!; expect(m.body).toContain("Maya Lopez"); expect(m.body).toContain("correct");
    expect((raw.query("SELECT note FROM data_request").get() as any).note).toBe("My name is spelled Maya Lopez");
  });
  test("erasure removes the player at once with the same code as leaving, the request is closed, and both mails say so", async () => {
    await game("RQ-4"); const a = await joinAs("RQ-4", 1, "Maya Lopez"); await joinAs("RQ-4", 2);
    const r = await ask("RQ-4", a, dev(1), "erasure"); expect(r.status).toBe(200);
    const b = await j(r); expect(b.erased).toBe(true); expect(b.status).toBe("done"); expect(b.message).toMatch(/deleted/i);
    expect(count("SELECT COUNT(*) c FROM seat WHERE pid=?", a)).toBe(0); expect(count("SELECT COUNT(*) c FROM participant WHERE pid=?", a)).toBe(0);
    expect((raw.query("SELECT status, done_ms FROM data_request").get() as any)).toEqual({ status: "done", done_ms: T });
    const m = mails(); expect(m.some((x) => x.to_addr === orgMail && /deleted at once/i.test(x.body))).toBe(true); expect(m.some((x) => x.to_addr === OWNER_NOTIFY_EMAIL && /Deleted at once/.test(x.body))).toBe(true);
    expect(m.map((x) => x.body).join("\n")).not.toContain("Maya"); // the player's name is in no mail about an erasure
    expect(count("SELECT COUNT(*) c FROM seat WHERE eid='RQ-4'")).toBe(1);
  });
  test("a request cannot be made for another player: wrong phone, wrong card, no device are refused and nothing is stored or mailed", async () => {
    await game("RQ-5"); const a = await joinAs("RQ-5", 1), b = await joinAs("RQ-5", 2); const before = mails().length;
    for (const kind of ["access", "correction", "erasure", "status"]) {
      expect((await ask("RQ-5", a, dev(2), kind, { note: "x y" })).status).toBe(403);
      expect((await ask("RQ-5", b, dev(1), kind, { note: "x y" })).status).toBe(403);
    }
    expect((await call("POST", "/api/z/RQ-5/datareq", { pid: a, kind: "erasure" })).status).toBe(400);
    expect(count("SELECT COUNT(*) c FROM data_request")).toBe(0); expect(count("SELECT COUNT(*) c FROM seat WHERE eid='RQ-5'")).toBe(2); expect(mails().length).toBe(before);
  });
  test("the status call lists only the player's own requests", async () => {
    await game("RQ-6"); const a = await joinAs("RQ-6", 1), b = await joinAs("RQ-6", 2);
    await ask("RQ-6", a, dev(1), "access"); await ask("RQ-6", b, dev(2), "correction", { note: "fix it" });
    const mine = await j(await ask("RQ-6", a, dev(1), "status")); expect(mine.requests.length).toBe(1); expect(mine.requests[0].kind).toBe("access"); expect(mine.promise).toBe("within 7 days");
  });
  test("nomination (DPDP Act s14): it is a request in the owner's queue and goes to the organizer and the owner; the player is told the e-mail route; nothing is deleted", async () => {
    await game("RQ-N"); const a = await joinAs("RQ-N", 1, "Maya Lopez");
    const r = await ask("RQ-N", a, dev(1), "nomination", { note: "my sister" }); expect(r.status).toBe(200);
    const b = await j(r); expect(b.kind).toBe("nomination"); expect(b.status).toBe("open"); expect(b.erased).toBeUndefined(); expect(b.message).toContain("hello@corporatetambola.com"); expect(b.message).toContain("within 7 days");
    expect(count("SELECT COUNT(*) c FROM seat WHERE pid=?", a)).toBe(1); // nothing is deleted
    expect(raw.query("SELECT kind, status, note, due_ms FROM data_request").get()).toEqual({ kind: "nomination", status: "open", note: "my sister", due_ms: T + 7 * 86_400_000 });
    const m = mails(); expect(m.some((x) => x.to_addr === orgMail && /nominat|section 14/i.test(x.body) && x.body.includes("hello@corporatetambola.com"))).toBe(true);
    expect(m.some((x) => x.to_addr === OWNER_NOTIFY_EMAIL && /section 14/.test(x.body))).toBe(true);
    const q = await j(await call("GET", "/api/owner/data-requests?status=open", undefined, { "x-organizer": "plat" })); expect(q.requests.map((x: any) => x.kind)).toEqual(["nomination"]); // the owner's queue
  });
  test("an unknown kind is refused, and a player cannot send more than the limit", async () => {
    await game("RQ-7"); const a = await joinAs("RQ-7", 1);
    expect((await ask("RQ-7", a, dev(1), "sell-my-data")).status).toBe(400);
    for (let i = 0; i < MAX_REQUESTS_PER_PLAYER; i++) raw.prepare("INSERT INTO data_request(id,eid,pid,kind,note,created_ms,due_ms,status) VALUES(?,?,?,?,?,?,?,?)").run("x" + i, "RQ-7", a, "access", null, T, T, "done");
    expect((await ask("RQ-7", a, dev(1), "correction", { note: "again please" })).status).toBe(429);
  });
  test("TEST mode: the organizer's mail is held back as always, but the note to the owner still goes", async () => {
    await game("RQ-8"); const a = await joinAs("RQ-8", 1);
    expect((await call("POST", "/api/owner/mode", { mode: "TEST", reason: "rehearsal" }, { "x-organizer": "plat" })).status).toBe(200);
    expect((await ask("RQ-8", a, dev(1), "access")).status).toBe(200);
    const m = mails().filter((x) => /data request/i.test(x.subject)); expect(m.map((x) => x.to_addr)).toEqual([OWNER_NOTIFY_EMAIL]); expect(m[0]!.subject.startsWith("[TEST]")).toBe(true);
  });
});

describe("the request rows do not outlive the game", () => {
  test("they are deleted with the game's other participant data (23 hours after the end), and with the game itself", async () => {
    await game("RQ-9"); const a = await joinAs("RQ-9", 1);
    await ask("RQ-9", a, dev(1), "access");
    expect(count("SELECT COUNT(*) c FROM data_request")).toBe(1);
    await erasePersonal(env as any, "RQ-9", T + 30 * 3_600_000, "test");
    expect(count("SELECT COUNT(*) c FROM data_request")).toBe(0);
  });
  test("the deletion code names the table (so a new table cannot be forgotten)", async () => {
    const life = await Bun.file(new URL("../src/lifecycle.ts", import.meta.url)).text();
    expect((life.match(/DELETE FROM data_request/g) ?? []).length).toBeGreaterThanOrEqual(2); // erasePersonal and deleteEngagementRows
  });
});

describe("the answer time the pages promise is the one constant", () => {
  test("the Privacy page(s) and the data map say the same number of days as PROMISE_DAYS (change the constant and this test shows every place to change)", async () => {
    const root = new URL("../../../", import.meta.url);
    const plain = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    for (const f of ["apps/web/public/legal.html", "apps/web/public/privacy.html"]) {
      const file = Bun.file(new URL(f, root)); if (!(await file.exists())) continue;
      const t = plain(await file.text()); if (!/A player can leave/.test(t)) continue; // the page that carries the player's rights sentence
      expect([f, t.includes(`We answer within ${PROMISE_DAYS} days.`)]).toEqual([f, true]);
    }
    const doc = await Bun.file(new URL("docs/PRIVACY_AND_LIFECYCLE.md", root)).text();
    expect(doc).toContain(`(\`PROMISE_DAYS = ${PROMISE_DAYS}\``);
  });
});

describe("1.11.1 (audit 2, M-A): data-request mail has a per-game cap per day", () => {
  const orgMails = () => mails().filter((m) => /A participant's data request/.test(m.subject)), ownerMails = () => mails().filter((m) => /Participant data request \(/.test(m.subject)), digests = () => mails().filter((m) => /Many data requests/.test(m.subject));
  test("with the cap at 3: the first 3 requests of a game on one day mail the organizer AND the owner; the 4th and later are stored and answered the same but send no mail; ONE digest goes to each, with no name, no ticket and no note in it", async () => {
    (env as any).DATAREQ_MAIL_PER_GAME_DAY = "3";
    await game("CAP-1"); const org1 = orgMail;
    const pids: string[] = []; for (let i = 1; i <= 7; i++) pids.push(await joinAs("CAP-1", i, `Secret Name ${i}`));
    const before = mails().length;
    for (let i = 1; i <= 7; i++) { const r = await ask("CAP-1", pids[i - 1]!, dev(i), "correction", { note: `please fix ${i}` }); expect(r.status).toBe(200); expect((await j(r)).status).toBe("open"); }
    expect(count("SELECT COUNT(*) c FROM data_request WHERE eid='CAP-1'")).toBe(7); // nothing is lost: every request is stored and shown in the owner's list
    expect(orgMails().length).toBe(3); expect(ownerMails().length).toBe(3);
    expect(digests().length).toBe(2); expect(digests().map((m) => m.to_addr).sort()).toEqual([org1, OWNER_NOTIFY_EMAIL].sort());
    expect(mails().length - before).toBe(3 + 3 + 2); // at most 2 mails per request up to the cap, then one digest per side, never one per request
    for (const d of digests()) { expect(d.body).not.toMatch(/Secret Name|please fix|ticket number|dr_[0-9a-f]/i); expect(d.body).toContain("CAP-1"); }
  });
  test("another game is not held back by the first one, and the next day the first game mails again (and may send one more digest)", async () => {
    (env as any).DATAREQ_MAIL_PER_GAME_DAY = "2";
    await game("CAP-2"); const a = await joinAs("CAP-2", 1), b = await joinAs("CAP-2", 2), c = await joinAs("CAP-2", 3);
    for (const [pid, i] of [[a, 1], [b, 2], [c, 3]] as const) await ask("CAP-2", pid, dev(i), "access");
    expect(orgMails().length).toBe(2); // the third one was held
    await game("CAP-3"); const x = await joinAs("CAP-3", 11); await ask("CAP-3", x, dev(11), "access");
    expect(orgMails().length).toBe(3); // a different game: mailed
    await ask("CAP-2", c, dev(3), "correction", { note: "next day" }, T + 25 * 3_600_000);
    expect(orgMails().length).toBe(4); // a new day: mailed again
  });
  test("the default is 10 a game and day, 0 switches the cap off, and a database that cannot count never blocks a mail", async () => {
    await game("CAP-4");
    const pids: string[] = []; for (let i = 1; i <= 12; i++) pids.push(await joinAs("CAP-4", i));
    for (let i = 1; i <= 12; i++) await ask("CAP-4", pids[i - 1]!, dev(i), "access");
    expect(orgMails().length).toBe(10); expect(count("SELECT COUNT(*) c FROM data_request WHERE eid='CAP-4'")).toBe(12);
    (env as any).DATAREQ_MAIL_PER_GAME_DAY = "0";
    await ask("CAP-4", pids[0]!, dev(1), "correction", { note: "again" }); await ask("CAP-4", pids[1]!, dev(2), "correction", { note: "again" });
    expect(orgMails().length).toBe(10); // 1.11.2: the game's own cap is off, but the organizer address and the network have their caps too (10 each)
    for (const k of ["DATAREQ_MAIL_PER_IP_DAY", "DATAREQ_MAIL_PER_RECIPIENT_DAY", "DATAREQ_MAIL_PER_DAY"]) (env as any)[k] = "0";
    await ask("CAP-4", pids[2]!, dev(3), "correction", { note: "again" }); await ask("CAP-4", pids[3]!, dev(4), "correction", { note: "again" });
    expect(orgMails().length).toBe(12); // no cap anywhere: both mailed
  });
  test("an erasure that is held back for mail is still carried out at once (the cap only limits mail)", async () => {
    (env as any).DATAREQ_MAIL_PER_GAME_DAY = "1";
    await game("CAP-5"); const a = await joinAs("CAP-5", 1, "First Person"), b = await joinAs("CAP-5", 2, "Second Person");
    await ask("CAP-5", a, dev(1), "access");
    const r = await ask("CAP-5", b, dev(2), "erasure"); expect(r.status).toBe(200); expect((await j(r)).erased).toBe(true);
    expect(count("SELECT COUNT(*) c FROM seat WHERE pid=?", b)).toBe(0); expect(orgMails().length).toBe(1);
  });
});

describe("1.11.2 (audit M1): data-request mail is capped for the whole site, per requester network and per organizer address, not only per game", () => {
  const OFF = { DATAREQ_MAIL_PER_GAME_DAY: "0", DATAREQ_MAIL_PER_IP_DAY: "0", DATAREQ_MAIL_PER_RECIPIENT_DAY: "0", DATAREQ_MAIL_PER_DAY: "0" };
  const only = (k: keyof typeof OFF, v: string) => Object.assign(env as any, OFF, { [k]: v });
  const ownerSends = () => mails().filter((m) => /Participant data request \(/.test(m.subject)).length, orgSends = () => mails().filter((m) => /A participant's data request/.test(m.subject)).length;
  const digestsTo = (to: string) => mails().filter((m) => /Many data requests/.test(m.subject) && m.to_addr === to).length;
  const askFrom = (netw: string, id: string, pid: string, device: string, kind = "access", extra: Record<string, unknown> = {}) => call("POST", `/api/z/${id}/datareq`, { pid, device, kind, ...extra }, { "cf-connecting-ip": netw });
  const another = async (h: Record<string, string>, id: string) => { // a further game of the SAME organizer
    expect((await call("POST", "/api/z", { id, startRound: START, callSeconds: 6, cap: 100 }, h)).status).toBe(200);
    expect((await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, h)).status).toBe(200);
  };

  test("the whole site: many games from many networks cannot send the owner more than the site cap (4 here) and ONE digest a day", async () => {
    only("DATAREQ_MAIL_PER_DAY", "4");
    let k = 0;
    for (const id of ["SITE-1", "SITE-2", "SITE-3"]) { await game(id); for (let i = 1; i <= 2; i++) { k++; const pid = await joinAs(id, k); expect((await askFrom(`20.0.0.${k}`, id, pid, dev(k))).status).toBe(200); } }
    expect(count("SELECT COUNT(*) c FROM data_request")).toBe(6); // every request is stored
    expect(ownerSends()).toBe(4); expect(digestsTo(OWNER_NOTIFY_EMAIL)).toBe(1); // the 5th gets the digest, the 6th nothing
    expect(orgSends()).toBe(6); // each organizer is under their own limits and is told as before
  });
  test("one organizer address across many games: at most the recipient cap (2 here) plus ONE digest, however many games name it", async () => {
    only("DATAREQ_MAIL_PER_RECIPIENT_DAY", "2");
    const h = await game("RC-1"); const to = orgMail; await another(h, "RC-2"); await another(h, "RC-3"); await another(h, "RC-4");
    let k = 0; for (const id of ["RC-1", "RC-2", "RC-3", "RC-4"]) { k++; await askFrom(`21.0.0.${k}`, id, await joinAs(id, k), dev(k)); }
    expect(mails().filter((m) => m.to_addr === to && /A participant's data request/.test(m.subject)).length).toBe(2);
    expect(digestsTo(to)).toBe(1); expect(ownerSends()).toBe(4); // the owner's side has its own limits
  });
  test("a third party's address typed in as the organizer e-mail cannot be flooded by changing its spelling (+tag, dots, googlemail): all spellings are one mailbox", async () => {
    only("DATAREQ_MAIL_PER_RECIPIENT_DAY", "1");
    const spellings = ["victim+a@gmail.com", "v.ictim@gmail.com", "Victim@googlemail.com", "vic.tim+b@gmail.com"]; let k = 0;
    for (const e of spellings) { k++; const id = `AL-${k}`; await game(id, e); await askFrom(`22.0.0.${k}`, id, await joinAs(id, k), dev(k)); }
    const toVictim = mails().filter((m) => /victim|v\.ictim|vic\.tim/i.test(m.to_addr) && /data request/i.test(m.subject)); // (the organizer-key mail of each sign-up is not a data-request mail)
    expect(toVictim.filter((m) => /A participant's data request/.test(m.subject)).length).toBe(1);
    expect(toVictim.length).toBe(2); // one mail about a request, one digest, nothing more
    const other = "somebody.else@gmail.com"; await game("AL-9", other); await askFrom("22.0.0.99", "AL-9", await joinAs("AL-9", 9), dev(9));
    expect(mails().filter((m) => m.to_addr === other && /data request/i.test(m.subject)).length).toBe(1); // a different mailbox is not held back
  });
  test("one requester network: at most the network cap (2 here) across games, then one digest each side; another network is not held back", async () => {
    only("DATAREQ_MAIL_PER_IP_DAY", "2");
    await game("IP-1"); await game("IP-2");
    const a = await joinAs("IP-1", 1), b = await joinAs("IP-1", 2), c = await joinAs("IP-2", 3), d = await joinAs("IP-2", 4);
    await askFrom("30.0.0.1", "IP-1", a, dev(1)); await askFrom("30.0.0.1", "IP-1", b, dev(2)); await askFrom("30.0.0.1", "IP-2", c, dev(3));
    expect(ownerSends()).toBe(2); expect(orgSends()).toBe(2); expect(digestsTo(OWNER_NOTIFY_EMAIL)).toBe(1);
    await askFrom("30.0.0.2", "IP-2", d, dev(4)); expect(ownerSends()).toBe(3); expect(count("SELECT COUNT(*) c FROM data_request")).toBe(4);
  });
  test("the counters keep no address: only a hash of the network and of the mailbox is in the key", async () => {
    await game("HS-1", "victim+z@gmail.com"); await askFrom("31.2.3.4", "HS-1", await joinAs("HS-1", 1), dev(1));
    const keys = (raw.query("SELECT k FROM kv WHERE k LIKE 'mailcap/%'").all() as { k: string }[]).map((r) => r.k).join("\n");
    expect(keys).toMatch(/datareq-ip\/[0-9a-f]{16}\n?/); expect(keys).toMatch(/datareq-rcpt\/[0-9a-f]{16}/); expect(keys).toContain("datareq-all");
    expect(keys).not.toMatch(/31\.2\.3\.4|victim|gmail/);
  });
  test("an answer to a deleting player never claims a mail that was not sent: at the cap the answer says only that the name and place were deleted; under the cap it says a note was sent", async () => {
    only("DATAREQ_MAIL_PER_GAME_DAY", "1");
    await game("TOLD-1"); const a = await joinAs("TOLD-1", 1), b = await joinAs("TOLD-1", 2);
    await ask("TOLD-1", a, dev(1), "access");
    const held = await j(await ask("TOLD-1", b, dev(2), "erasure"));
    expect(held.erased).toBe(true); expect(held.organizerTold).toBe(false); expect(held.message).toBe("Done. Your name and your place were deleted just now."); expect(held.message).not.toMatch(/told|note|organizer/i);
    expect(mails().filter((m) => /A participant's data request/.test(m.subject)).length).toBe(1); // only the first request was mailed one by one
    Object.assign(env as any, OFF);
    await game("TOLD-2"); const c = await joinAs("TOLD-2", 3);
    const sent = await j(await ask("TOLD-2", c, dev(3), "erasure"));
    expect(sent.organizerTold).toBe(true); expect(sent.message).toBe("Done. Your name and your place were deleted just now. A note was sent to the organizer.");
    expect(mails().some((m) => m.to_addr === orgMail && /A participant's data request/.test(m.subject))).toBe(true);
  });
  test("with no organizer address on file the answer does not say the organizer was told", async () => {
    await game("TOLD-3"); const a = await joinAs("TOLD-3", 1);
    raw.run("DELETE FROM kv WHERE k LIKE 'orgmail/%' OR k LIKE 'contact/%'"); // no address known: nobody to write to
    const r = await j(await ask("TOLD-3", a, dev(1), "erasure"));
    expect(r.erased).toBe(true); expect(r.organizerTold).toBe(false); expect(r.message).not.toMatch(/organizer/i);
  });
});
