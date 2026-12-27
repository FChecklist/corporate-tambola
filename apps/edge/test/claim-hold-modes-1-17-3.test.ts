// 1.17.3 (owner order 4 Dec 2026: "switch on claim pause and test false claims" and "deploy claim pause once both audits pass").
// The first 1.17.3 commit did NOT switch it on: the big screen, the number board, the organizer console and the game log ignored the holds and showed other numbers than the phones after a hold. That is fixed
// (all five readers below pass the stored holds; apps/web/test/gameday-pages.test.ts proves, one test per screen, that each shows the phones' numbers after a hold) and CLAIM_HOLD = "1" is now set in pages/wrangler.toml.
// This file (1) pins the flag at "1" and keeps the guard that it may only be "1" while all five readers count the holds, and (2) checks the hold itself is safe: four modes (auto / manual start x software / Host calls),
// a game above 2,000 people, the 60 s limit, finite call times, and tickets that send false claims on purpose.
// FALSIFIED BY: CLAIM_HOLD missing or not "1"; a screen that ignores the holds while the flag is on; a hold that applies in host-call mode or in a big game; a hold longer than 60 s; a call time that stays infinite; a hold write that can fail a claim.
import { beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { join } from "node:path";
import { withDevice } from "./device";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
import { HOUSE_ORDER } from "../../../packages/beacon/src/config";
import { ControlTracker, SAFETY_STANDARD, callRound, cleanHolds, claimHoldNow, resolveControl, nextMessage, publicKeyFromSecret, readPublished, signControlWithSecret, type KV } from "../../../packages/beacon/src/control";
import { callTimeMs } from "../src/lifecycle";
import { CLAIM_HOLD_STORY, CLAIM_HOLD_BANNER } from "../../../packages/beacon/src/story";

const MAX_HOLD_ROUNDS = 20; // 60 seconds at 3 seconds a round: written here as a plain number, so a change of the real limit in control.ts is noticed
const ROOT = join(import.meta.dir, "..", "..", "..");
const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const START = roundAt(T) + 2400, AT = T + 2 * 3_600_000, ORG = "11".repeat(32);
let env: Env; let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: withDevice(method, path, body) }), env, now);
const j = async (r: Response) => (await r.json()) as any;
const P = { "x-organizer": "plat" };
const kv = (): KV => ({ get: async (k) => (raw.query("SELECT v FROM kv WHERE k=?").get(k) as any)?.v ?? null, put: async () => {} });
beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, DATA_KEY: "a-test-only-key", ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt", CLAIM_HOLD: "1" } as any; });

const press = async (id: string, action: "go" | "next", now: number) => {
  const m = signControlWithSecret(ORG, nextMessage((await readPublished(kv(), id))!, roundAt(now), { action }));
  const r = await call("POST", `/api/z/${id}/control`, { message: m }, {}, now); expect([id, action, r.status]).toEqual([id, action, 200]);
};
/** A running game: players joined, Start pressed (manual) and four Next pressed (host calls). Returns the players and the time the game is running from. */
async function running(id: string, startMode: "auto" | "manual", callMode: "auto" | "host", cap = 100, players = 3) {
  const old = startMode === "manual" && cap > 2000; // REG-S0239: a Start button above 2,000 exists only in games made before the rule
  expect((await call("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap, startMode: old ? "auto" : startMode, callMode }, P)).status).toBe(200);
  if (old) raw.prepare("UPDATE engagement SET config=json_set(config,'$.startMode','manual') WHERE id=?").run(id);
  raw.prepare("UPDATE engagement SET pack=? WHERE id=?").run(cap, id);
  const keyed = startMode === "manual" || callMode === "host" || cap <= 2000; // a game of up to 2,000 people may have a control file; a bigger one has it only with manual Start
  if (keyed) expect((await call("PUT", `/api/z/${id}/control/key`, { publicKey: publicKeyFromSecret(ORG) }, P)).status).toBe(200);
  const pids: string[] = []; for (let i = 1; i <= players; i++) pids.push((await j(await call("POST", `/api/z/${id}/join`, { phone: "981000000" + i, name: "P" + i }))).pid);
  let t = AT + 10_000;
  if (startMode === "manual") { await press(id, "go", t); t += 6 * 60_000; }
  if (callMode === "host") for (let i = 0; i < 4; i++) { await press(id, "next", t); t += 15_000; }
  return { pids, t };
}
const eng = (id: string) => raw.query("SELECT * FROM engagement WHERE id=?").get(id) as any;
const times = async (id: string, from: number, n: number) => { const out: (number | null)[] = []; for (let k = from; k < from + n; k++) out.push(await callTimeMs(env as any, eng(id), 1, k)); return out; };
const claim = (id: string, pid: string, pattern: string, idx: number, now: number) => call("POST", `/api/z/${id}/claims`, { pid, claims: [{ pattern, idx }] }, {}, now);
const control = async (id: string, now: number) => j(await call("GET", `/api/z/${id}/control`, undefined, {}, now));
const holdRows = (id: string) => (raw.query("SELECT COUNT(*) AS c FROM kv WHERE k=?").get(`chold/${id}`) as any).c as number;

describe("the flag in pages/wrangler.toml: on, and only while every screen reads the holds", () => {
  const toml = () => readFileSync(join(ROOT, "pages", "wrangler.toml"), "utf8"), vars = () => { const t = toml(), from = t.indexOf("[vars]"); return t.slice(from, t.indexOf("[[", from)); }; // the [vars] table only
  const src = (f: string) => readFileSync(join(ROOT, f), "utf8");
  // each reader of the call schedule that is not a phone, and the patterns that prove it counts the holds
  const READERS: [string, RegExp[]][] = [
    ["apps/web/public/big.js", [/S\.holds = ZG\.cleanHolds\(S\.cf && S\.cf\.holds\)/, /resolveControl\(S\.ccfg, S\.cf\.messages, S\.holds\)/]],
    ["apps/web/public/board.js", [/S\.holds = ZG\.cleanHolds\(S\.cf && S\.cf\.holds\)/, /resolveControl\(S\.ccfg, S\.cf\.messages, S\.holds\)/]],
    ["apps/web/public/gamelog.js", [/resolveControl\([^;]*cf\.messages, ZG\.cleanHolds\(sc\.holds\)\)/]],
    ["apps/web/public/zc.js", [/holds = ZG\.cleanHolds\(cf\.holds\)/, /resolveControl\(ccfg, cf\.messages, holds\)/]],
    ["apps/edge/src/gamelog.ts", [/const holds = f \? await storedHolds\(env, eid\)/, /resolveControl\(controlCfg\(f, hostGameOf\(cfg, e\.start_round\)\), f\.messages, holds\)/, /\.\.\.\(holds\.length \? \{ holds \} : \{\}\)/]],
  ];
  test("CLAIM_HOLD is set to exactly \"1\" in [vars], once (owner order 4 Dec 2026: \"switch on claim pause and test false claims\" and \"deploy claim pause once both audits pass\"): not missing, never \"0\" or another word", () => {
    expect(vars().match(/^CLAIM_HOLD\s*=.*$/gm)).toEqual(['CLAIM_HOLD = "1"']);
  });
  test("CLAIM_HOLD = \"1\" is only allowed because every screen that works out the call times counts the holds (the big screen, the number board, the organizer console, the game log page and the server's game log)", () => {
    for (const [f, res] of READERS) for (const re of res) expect([f, String(re), re.test(src(f))]).toEqual([f, String(re), true]);
  });
  test("the guard itself can fail: the five readers named above exist and each one calls resolveControl (so the patterns above look at the right place)", () => {
    for (const [f] of READERS) expect([f, /resolveControl\(/.test(src(f))]).toEqual([f, true]);
  });
  test("the hold limit in the code is 20 rounds = 60 seconds (the owner's \"at most 60 s\")", async () => {
    expect((await import("../../../packages/beacon/src/control")).MAX_HOLD_ROUNDS).toBe(MAX_HOLD_ROUNDS);
  });
  test("the code reads exactly the string \"1\" (so the file's value is what turns it on)", () => {
    expect(readFileSync(join(ROOT, "apps", "edge", "src", "claimhold.ts"), "utf8")).toContain('env?.CLAIM_HOLD === "1"');
  });
});

for (const [startMode, callMode] of [["auto", "auto"], ["manual", "auto"], ["auto", "host"], ["manual", "host"]] as const) {
  describe(`claim hold ON, start ${startMode} / calls ${callMode}`, () => {
    test(callMode === "auto" ? "a claim holds the numbers for everyone, the hold is at most 60 s, and the game goes on (finite call times)" : "host calls: a claim is recorded and checked as before, but no number is held (the Host presses the numbers)", async () => {
      const id = `HM-${startMode[0]}${callMode[0]}`.toUpperCase();
      const { pids, t } = await running(id, startMode, callMode);
      const before = await times(id, 0, 40);
      const now = callMode === "host" ? t : AT + 40_000 + (startMode === "manual" ? 6 * 60_000 : 0);
      const at = (await times(id, 0, 6)).filter((x): x is number => x !== null);
      const when = Math.min(now, at[2] ?? now);
      const r = await claim(id, pids[0]!, "top", 1, when - 500);
      expect([r.status, (await j(r)).stored]).toEqual([200, 1]); // the claim is stored in every mode
      const body = await control(id, when);
      if (callMode === "host") { // never a hold in host-call mode: the numbers are the Host's presses
        expect(await times(id, 0, 40)).toEqual(before);
        // a phone of a host-call game that is handed a hold anyway works out NO stop from it (the same code the phones and the server run)
        const fake = [{ start: roundAt(when) + 10, end: roundAt(when) + 30 }];
        const tr = new ControlTracker({ pubKey: body.pubKey, maxPauseRounds: body.maxPauseRounds, leadRounds: body.leadRounds, fullGap: true, callMode: "host", ...(startMode === "manual" ? { startMode: "manual" } : {}) } as any, id, SAFETY_STANDARD, roundAt(when));
        expect(await tr.ingest(roundAt(when), { ...body, holds: fake })).toBe(true); expect(tr.holds).toEqual(fake); expect(((tr as any).resolved.intervals as unknown[]).length).toBe(0);
        const auto = new ControlTracker({ pubKey: body.pubKey, maxPauseRounds: body.maxPauseRounds, leadRounds: body.leadRounds, fullGap: true, callMode: "auto" } as any, id, SAFETY_STANDARD, roundAt(when)); // (the same hold in an auto game does stop)
        expect(await auto.ingest(roundAt(when), { ...body, holds: fake })).toBe(true); expect(((auto as any).resolved.intervals as unknown[]).length).toBe(1);
        return;
      }
      expect(body.holds).toHaveLength(1);
      const h = body.holds[0]; expect(h.end - h.start).toBeLessThanOrEqual(MAX_HOLD_ROUNDS); expect(h.start).toBeGreaterThan(roundAt(when)); // starts after the safe lead
      const during = await times(id, 0, 40);
      expect(during.every((x) => x !== null)).toBe(true); // never an infinite schedule
      expect(during.some((x, k) => x !== before[k])).toBe(true); // numbers after the hold start come later
      const first = before.findIndex((x) => x !== null && roundAt(x) >= h.start); expect(during[first]!).toBeGreaterThanOrEqual(before[first]!);
      for (let k = 0; k < 40; k++) { if (before[k]! < during[0]!) continue; }
      // 3 minutes later with nobody deciding: the hold has let go by itself, still at most 60 s long
      const later = await control(id, when + 180_000), lh = later.holds[0];
      expect(lh.end - lh.start).toBeLessThanOrEqual(MAX_HOLD_ROUNDS); expect(lh.end).toBeLessThanOrEqual(h.start + MAX_HOLD_ROUNDS);
      const after = await times(id, 0, 40); expect(after.every((x) => x !== null)).toBe(true);
      // the stop is exactly the hold: no number is announced inside [start, end)
      for (const x of after) { const rr = roundAt(x!); expect(rr >= lh.start && rr < lh.end).toBe(false); }
    });
  });
}

describe("claim hold ON, a game above 2,000 people", () => {
  test("auto start: there is no control file, so no hold is ever written", async () => {
    const id = "HM-BIGA"; const { pids } = await running(id, "auto", "auto", 3000, 2);
    expect((await claim(id, pids[0]!, "top", 1, AT + 5_000)).status).toBe(200);
    expect(holdRows(id)).toBe(0); expect((await control(id, AT + 6_000)).holds).toBeUndefined();
  });
  test("manual start (the Start-only profile): a claim writes no hold and moves no number", async () => {
    const id = "HM-BIGM"; const { pids } = await running(id, "manual", "auto", 3000, 2);
    const f = (await readPublished(kv(), id))!; expect((f as any).startOnly).toBe(true);
    const before = await times(id, 0, 30);
    const tt = before[2]! - 1000; expect((await claim(id, pids[0]!, "top", 1, tt)).status).toBe(200);
    expect(holdRows(id)).toBe(0); expect((await control(id, tt + 1000)).holds).toBeUndefined(); expect(await times(id, 0, 30)).toEqual(before);
  });
});

describe("claim hold ON: a hold can never break a claim", () => {
  test("if the database refuses to write the hold, the claim is still stored and answered 200, and the claim signal still moves", async () => {
    const id = "HM-DBERR"; const { pids } = await running(id, "auto", "auto", 100, 1);
    const real = env.DB as any; const cv0 = (raw.query("SELECT v FROM kv WHERE k=?").get("cv/" + id) as any)?.v ?? "0";
    (env as any).DB = { ...real, prepare: (q: string) => { const st = real.prepare(q); return { ...st, bind: (...v: unknown[]) => { if (/INSERT INTO kv/.test(q) && String(v[0]).startsWith("chold/")) return { run: async () => { throw new Error("D1 unavailable"); } }; return st.bind(...v); } }; } };
    const r = await claim(id, pids[0]!, "top", 40, AT + 30_000); expect(r.status).toBe(200); expect((await j(r)).stored).toBe(1);
    expect((raw.query("SELECT COUNT(*) AS c FROM claim WHERE eid=?").get(id) as any).c).toBe(1);
    expect((raw.query("SELECT v FROM kv WHERE k=?").get("cv/" + id) as any)?.v).not.toBe(cv0);
    expect(holdRows(id)).toBe(0); (env as any).DB = real;
  });
});

describe("claim hold ON, tickets that send false claims on purpose", () => {
  // The store keeps ONE claim per ticket per house per round (primary key eid, pid, pattern, round): a second claim of the same house is not stored and opens no hold.
  const HOUSES = HOUSE_ORDER.filter((k) => (k as string) !== "unlucky" && (k as string) !== "lucky");
  const sendAll = async (id: string, pids: string[], from: number, gapMs: number, decideAfterMs: number | null) => {
    let now = from, stored = 0, tried = 0;
    for (const pid of pids) for (const pattern of HOUSES) {
      tried++; const r = await claim(id, pid, pattern, 30, now); const b = await j(r); if (b.stored) stored++;
      if (decideAfterMs !== null && b.stored) raw.prepare("INSERT INTO bogey(eid,pid,pattern,round,at_ms) VALUES(?,?,?,?,?)").run(id, pid, pattern, 1, now + decideAfterMs); // an honest phone refuses it and posts the Bogey
      await control(id, now); now += gapMs;
    }
    return { now, stored, tried };
  };
  test("a ticket cannot store a second claim for the same house: it opens no new hold (the first claim stays; at most one more is kept)", async () => {
    const id = "HM-ONE"; const { pids } = await running(id, "auto", "auto", 100, 1); const now = AT + 30_000;
    expect((await j(await claim(id, pids[0]!, "top", 40, now))).stored).toBe(1);
    const h1 = JSON.stringify((await control(id, now + 1000)).holds);
    // D-22: the first claim is never replaced; at most CLAIM_EXTRAS (1) other call is kept beside it, so twenty more store exactly one, and then nothing
    const got: number[] = []; for (let k = 0; k < 20; k++) got.push((await j(await claim(id, pids[0]!, "top", 41 + k, now + 2000 + k * 1000))).stored);
    expect(got).toEqual([1, ...Array(19).fill(0)]);
    expect(JSON.stringify((await control(id, now + 25_000)).holds)).toBe(h1);
  });
  test("worst case, nobody ever decides (every phone asleep): each hold is at most 60 s, every call time stays finite, and the game goes on between holds (the share held is printed)", async () => {
    const id = "HM-ABUSE"; const { pids } = await running(id, "auto", "auto", 100, 3);
    const quiet = await times(id, 0, 90), t0 = AT + 30_000;
    const { now, stored, tried } = await sendAll(id, pids, t0, 9_000, null); expect(stored).toBeGreaterThan(5); // 3 tickets x every house, one claim every 9 s
    const end = now + 120_000, f = (await control(id, end)).holds as { start: number; end: number }[];
    let held = 0; for (const h of f) { expect(h.end - h.start).toBeLessThanOrEqual(MAX_HOLD_ROUNDS); held += h.end - h.start; }
    const span = roundAt(end) - roundAt(t0), share = held / span;
    const lateBy = (await times(id, 0, 90)).map((x, k) => (x! - quiet[k]!) / 1000); console.log(`ABUSE worst case: ${stored} of ${tried} false claims stored, ${f.length} holds, ${held} of ${span} rounds held (${(share * 100).toFixed(0)}%); number 30 is ${lateBy[30]} s late, number 60 is ${lateBy[60]} s late, number 89 is ${lateBy[89]} s late`);
    for (let k = 1; k < f.length; k++) expect(f[k]!.start).toBeGreaterThan(f[k - 1]!.end); // the game runs between two holds (they never join into one long stop)
    const after = await times(id, 0, 90); expect(after.every((x) => x !== null)).toBe(true); expect(after.some((x, k) => x !== quiet[k])).toBe(true);
  });
  test("normal case, the phones refuse each false claim within 6 seconds: the holds are short (a hold ends when its claim is decided)", async () => {
    const id = "HM-ABUSE2"; const { pids } = await running(id, "auto", "auto", 100, 3), quiet = await times(id, 0, 90);
    const t0 = AT + 30_000, { now, stored } = await sendAll(id, pids, t0, 9_000, 6_000); expect(stored).toBeGreaterThan(5);
    const end = now + 120_000, f = (await control(id, end)).holds as { start: number; end: number }[];
    let held = 0; for (const h of f) held += h.end - h.start; const span = roundAt(end) - roundAt(t0), share = held / span;
    const lateBy = (await times(id, 0, 90)).map((x, k) => (x! - quiet[k]!) / 1000); console.log(`ABUSE decided in 6 s: ${stored} false claims, ${f.length} holds, ${held} of ${span} rounds held (${(share * 100).toFixed(1)}%); number 30 is ${lateBy[30]} s late, number 60 is ${lateBy[60]} s late, number 89 is ${lateBy[89]} s late`);
    // 1.17.12: the bound was 0.1 when the server kept only the last 20 holds, which hid most holds from this share.
    // With every hold kept, the measured share is 0.27 (PR 62). 0.35 leaves a little room above that measurement; a bound of 0.1 would now fail on correct behaviour.
    expect(share).toBeLessThan(0.35);
  });
});

// 1.17.3: the pages (big screen, board, console, game log page) call these four from the shipped apps/web/public/zgame.js. That file is a built bundle and is OLDER than the source in one other place
// (the "More games" list), so it was patched by hand with these four exports instead of being rebuilt (see CHANGELOG 1.17.3). This test keeps the patch honest: the shipped bundle must answer exactly like the source.
describe("the shipped zgame.js has the holds helpers the screens call, and they answer like the source", () => {
  const load = () => {
    const ctx: any = vm.createContext({ console, crypto, performance, setTimeout, clearTimeout, TextEncoder, TextDecoder, URL, URLSearchParams });
    ctx.globalThis = ctx; vm.runInContext(readFileSync(join(ROOT, "apps", "web", "public", "zgame.js"), "utf8"), ctx);
    return ctx.ZG;
  };
  const cfg = (callMode: "auto" | "host") => ({ pubKey: "00".repeat(32), maxPauseRounds: 600, leadRounds: 13, callMode });
  test("cleanHolds, claimHoldNow and the wording", () => {
    const ZG = load();
    expect(typeof ZG.cleanHolds).toBe("function"); expect(typeof ZG.claimHoldNow).toBe("function");
    const dirty = [{ start: 5, end: 9 }, { start: 5, end: 99 }, { start: -1, end: 4 }, { start: 3.5, end: 8 }, null, "x", { start: 20, end: 41 }];
    expect(JSON.parse(JSON.stringify(ZG.cleanHolds(dirty)))).toEqual(cleanHolds(dirty));
    expect(JSON.parse(JSON.stringify(ZG.cleanHolds(undefined)))).toEqual([]);
    const holds = [{ start: 100, end: 120 }];
    for (const mode of ["auto", "host"] as const) for (const round of [null, 99, 100, 119, 120]) {
      expect([mode, round, ZG.claimHoldNow(cfg(mode), [], holds, round)]).toEqual([mode, round, claimHoldNow(cfg(mode), [], holds, round)]);
    }
    expect(ZG.claimHoldNow(cfg("auto"), [], holds, 110)).toBe(true); expect(ZG.claimHoldNow(cfg("host"), [], holds, 110)).toBe(false); expect(ZG.claimHoldNow(cfg("auto"), [], [], 110)).toBe(false);
    expect(JSON.parse(JSON.stringify(ZG.CLAIM_HOLD_STORY))).toEqual(CLAIM_HOLD_STORY); expect(JSON.parse(JSON.stringify(ZG.CLAIM_HOLD_BANNER))).toEqual(CLAIM_HOLD_BANNER);
  });
  test("the bundle's resolveControl moves call times with the holds exactly like the source (the screens' numbers come from it)", () => {
    const ZG = load(), holds = [{ start: 100, end: 120 }], c = cfg("auto");
    expect(JSON.parse(JSON.stringify(ZG.resolveControl(c, [], holds).intervals))).toEqual(resolveControl(c, [], holds).intervals);
    expect(JSON.parse(JSON.stringify(ZG.resolveControl(cfg("host"), [], holds).intervals))).toEqual([]);
  });
});
