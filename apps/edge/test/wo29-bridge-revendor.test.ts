// CORP_TAMBOLA Housie 1.17.22, work order WO-29 (2026-12-24), change CHG-CORP-20261224-WO29: the console bridge build 3 is copied in from the console repo
// (FChecklist/corporate-console at 756266133e89579d8205c2fe3b2750c1a960e0ba, console PRs 40, 41 and 43; decision D-23, owner answer A). This file tests Housie's side of it:
//   1. the copied files are the console's build 3, byte for byte (the hashes the console's tools/vendor-bridge.mjs wrote);
//   2. Housie's sendRoleInvite throws ONLY when no mail left: a mail the provider took and whose log write then fails does not throw, so the bridge keeps the invitation
//      and its allowances; a mail that did not leave and could not be logged does throw, so the bridge takes the invitation back (503) and gives the allowances back;
//   3. the game's own delete step (lifecycle.ts deleteEngagementRows, used at 365 days and by the TEST clean-up) calls eraseRoles: the Host and Co-host rows of that game,
//      its hand-off links and its invitation counter go with the game, and a Host key of that game stops;
//   4. payFlag reads the game's one PAY_VIA_CONSOLE reader (pay-flag.ts).
// FAILS ON 1.17.21 (master 3512bf8398): bridge build 2 has no console_invite_count and no 503 give-back, and the delete step left the role rows behind.
// Every address here is a .invalid fixture from the contract kit; no real mail is sent (fetch is replaced in each test).
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
import { consoleAdapter } from "../src/console-adapter";
import { eraseEverything, purgeTestEngagement } from "../src/lifecycle";
import { BRIDGE_SCHEMA_NUMBER } from "../src/console-bridge/bridge";
// @ts-ignore the contract kit is plain JavaScript copied from the console repo
import { makeCtx, buildAssertion } from "./console-contract/kit.mjs";

const T = Date.UTC(2026, 9, 1, 10, 0, 0), GEN = 1692803367;
const roundOf = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const ORIGIN = "https://housie.test";
const realFetch = globalThis.fetch;
let env: Env, raw: any, ctx: any;
let sent: string[] = [];

beforeEach(async () => {
  ctx = await makeCtx();
  const d = makeD1(); raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", DAILY_WRITE_BUDGET: "10000000", PHONE_SALT: "salt", DATA_KEY: "k", PUBLIC_ORIGIN: ORIGIN, CONSOLE_ORIGIN: "https://console.test", CONSOLE_PUBKEYS: "k1:" + ctx.publicB64u, MAIL_RETRY_MS: "0" } as any;
  sent = [];
});
afterEach(() => { globalThis.fetch = realFetch; });

/** the mail provider as the test wants it: "takes" answers 200 (the mail left), "refuses" answers 500 every time (nothing left). No other address is ever called. */
function provider(mode: "takes" | "refuses") {
  (env as any).RESEND_API_KEY = "re_test_dummy_wo29";
  globalThis.fetch = (async (url: any, init?: any) => {
    const u = String(url);
    if (!u.startsWith("https://api.resend.com/")) throw new Error("unexpected address in a test: " + u);
    if (mode === "refuses") return new Response(JSON.stringify({ name: "internal_server_error" }), { status: 500 });
    sent.push(...(JSON.parse(String(init?.body ?? "{}")).to ?? []));
    return new Response(JSON.stringify({ id: "msg_wo29" }), { status: 200 });
  }) as any;
}
/** the mail log cannot be written: the outbox and the mail-event tables are gone */
const breakTheMailLog = () => { raw.run("DROP TABLE outbox"); raw.run("DROP TABLE mail_event"); };

const j = async (r: Response) => (await r.json()) as any;
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  handle(new Request(ORIGIN + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), env, T);
const get = (path: string, key: string) => handle(new Request(ORIGIN + path, { headers: { "x-organizer": key } }), env, T);
const asr = async (spec: any) => (await buildAssertion(ctx, spec, ORIGIN, T)).token;
const count = (sql: string, ...a: unknown[]) => Number((raw.query(sql).get(...a) as any)?.c ?? 0);

/** alice's console key (her account is made by the console with her proven mailbox) and her draft games */
async function alice(...games: string[]) {
  const s = await j(await post("/api/console/session", { create: true, assertion: await asr({ act: "session", person: "alice", withEm: true }) }));
  const key = s.organizer.key as string;
  for (const id of games) expect((await post("/api/z", { id, startRound: roundOf(T) + 1200, callSeconds: 12, cap: 10 }, { "x-organizer": key })).status).toBe(200);
  return key;
}
const invite = async (key: string, eid: string, who: "bob" | "carol", role: "host" | "cohost" = "host") =>
  post("/api/console/role", { op: "invite", eid, role, email: ctx.people[who].email }, { "x-organizer": key, "x-console-step": await asr({ act: "stepup", sa: "role-add", eid, person: "alice" }) });

describe("WO-29: the copied bridge is the console's build 3", () => {
  test("bridge.ts and schema.ts carry the hashes the console's vendor script wrote at 756266133e; the build number is 3", () => {
    const manifest = JSON.parse(readFileSync(join(import.meta.dir, "../src/console-bridge/MANIFEST.json"), "utf8")).files;
    expect(manifest["bridge.ts"]).toBe("7f45709135f198cc75249e54dd7cff5c9d5013204057fcd98762a562d717d0b1");
    expect(manifest["schema.ts"]).toBe("4dc6a6b499fe8b74d858c4de443e143946df926409275025aa76ea5b61446978");
    expect(BRIDGE_SCHEMA_NUMBER).toBe(3);
    expect(count("SELECT COUNT(*) c FROM sqlite_master WHERE type='table' AND name='console_invite_count'")).toBe(1);
  });
});

describe("WO-29 check 1: Housie's sendRoleInvite throws only when no mail left", () => {
  test("sends, then fails to log: does not throw (the adapter alone)", async () => {
    provider("takes"); breakTheMailLog();
    const to = ctx.people.bob.email;
    await consoleAdapter(T).sendRoleInvite(env, { to, eid: "WOA-0001", role: "host", gameName: "Year-end Housie" });
    expect(sent).toEqual([to]);
  });

  test("sends, then fails to log, through the bridge: 200, the invitation stays and its allowances stay used", async () => {
    const key = await alice("WOB-0001");
    provider("takes"); breakTheMailLog();
    const r = await invite(key, "WOB-0001", "bob");
    expect(r.status).toBe(200);
    expect(sent).toEqual([ctx.people.bob.email]);
    expect(count("SELECT COUNT(*) c FROM game_role WHERE eid='WOB-0001' AND state='invited'")).toBe(1);
    expect(count("SELECT n c FROM console_invite_count WHERE k='g/WOB-0001'")).toBe(1);
  });

  test("not sent and not logged: the adapter throws, the bridge answers 503 with no detail, removes the invitation and gives every allowance back", async () => {
    const key = await alice("WOC-0001");
    provider("refuses"); breakTheMailLog();
    await expect(consoleAdapter(T).sendRoleInvite(env, { to: ctx.people.carol.email, eid: "WOC-0001", role: "host", gameName: "Year-end Housie" })).rejects.toBeDefined();
    const r = await invite(key, "WOC-0001", "bob");
    expect(r.status).toBe(503);
    const b = await j(r);
    expect(b.error).toBe("unavailable");
    expect(JSON.stringify(b)).not.toMatch(/outbox|no such table|stack/i);
    expect(sent).toEqual([]);
    expect(count("SELECT COUNT(*) c FROM game_role WHERE eid='WOC-0001'")).toBe(0);
    expect(count("SELECT COUNT(*) c FROM console_invite_count")).toBe(0);
  });
});

describe("WO-29 check 2: the game's own delete step calls eraseRoles", () => {
  test("365-day delete: the game's Host and Co-host rows, its hand-off link and its counter go, the Host key stops; another game of the same organizer keeps its row", async () => {
    const key = await alice("WOD-0001", "WOD-0002");
    const a = await j(await invite(key, "WOD-0001", "bob"));
    expect((await invite(key, "WOD-0001", "carol", "cohost")).status).toBe(200);
    expect((await invite(key, "WOD-0002", "bob")).status).toBe(200);
    const accept = await j(await post("/api/console/role", { op: "accept", eid: "WOD-0001", roleId: a.roleId, assertion: await asr({ act: "role", eid: "WOD-0001", person: "bob" }) }));
    const hostKey = accept.scoped.key as string;
    expect((await get("/api/z/WOD-0001/summary", hostKey)).status).toBe(200);
    expect((await post("/api/console/handoff", { eid: "WOD-0001", target: "organizer" }, { "x-organizer": key })).status).toBe(200);
    expect(count("SELECT COUNT(*) c FROM game_role WHERE eid='WOD-0001'")).toBe(2);
    expect(count("SELECT COUNT(*) c FROM console_handoff WHERE eid='WOD-0001'")).toBe(1);
    expect(count("SELECT n c FROM console_invite_count WHERE k='g/WOD-0001'")).toBe(2);

    await eraseEverything(env, "WOD-0001", T);

    expect(count("SELECT COUNT(*) c FROM engagement WHERE id='WOD-0001'")).toBe(0);
    expect(count("SELECT COUNT(*) c FROM game_role WHERE eid='WOD-0001'")).toBe(0);
    expect(count("SELECT COUNT(*) c FROM console_handoff WHERE eid='WOD-0001'")).toBe(0);
    expect(count("SELECT COUNT(*) c FROM console_invite_count WHERE k='g/WOD-0001'")).toBe(0);
    expect([401, 403, 404]).toContain((await get("/api/z/WOD-0001/summary", hostKey)).status);
    expect([401, 403]).toContain((await get("/api/whoami", hostKey)).status);
    expect(count("SELECT COUNT(*) c FROM game_role WHERE eid='WOD-0002'")).toBe(1);
    expect(count("SELECT n c FROM console_invite_count WHERE k='g/WOD-0002'")).toBe(1);
  });

  test("the TEST clean-up uses the same delete step: the game's role rows go with it", async () => {
    const key = await alice("WOE-0001");
    expect((await invite(key, "WOE-0001", "bob")).status).toBe(200);
    expect(count("SELECT COUNT(*) c FROM game_role WHERE eid='WOE-0001'")).toBe(1);
    await purgeTestEngagement(env, "WOE-0001", T);
    expect(count("SELECT COUNT(*) c FROM game_role WHERE eid='WOE-0001'")).toBe(0);
    expect(count("SELECT COUNT(*) c FROM console_invite_count WHERE k='g/WOE-0001'")).toBe(0);
  });
});

describe("WO-29: payFlag reads the game's one PAY_VIA_CONSOLE reader", () => {
  test("open (\"1\") exactly when pay-flag.ts says the console takes the payment; the site's \"0\" and an unset value stay closed", () => {
    const flag = consoleAdapter(T).payFlag!;
    expect(flag({ PAY_VIA_CONSOLE: "1" } as any)).toBe("1");
    expect(flag({ PAY_VIA_CONSOLE: "true" } as any)).toBe("1");
    expect(flag({ PAY_VIA_CONSOLE: "0" } as any)).toBeUndefined();
    expect(flag({} as any)).toBeUndefined();
  });
});
