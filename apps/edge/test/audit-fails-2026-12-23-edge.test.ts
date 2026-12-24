// Audit of 23 Dec 2026, server side (builder TE): the rows marked FAIL that this branch fixes, one test block per row.
//   REG-S1347: the end-of-game report e-mail goes to the Organizer AND every Host of the account, all in the same step, each address once, never to a Co-host.
//   REG-S0202: the only free offer line the AI is given is "Free up to 10 people", and it opens the console (the same address as llms.txt and the visitor pages), never /demo.html.
import { beforeEach, describe, expect, test } from "bun:test";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
import { sealText } from "../src/pii";
import { FREE_LINE, FREE_URL, FUNCTIONS, mapText } from "../src/ai-functions";
import { frontDoorText } from "../src/ai-link";
import { MORE_GAMES } from "../../../packages/beacon/src/more-games";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const roundOf = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
let env: Env; let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, DATA_KEY: "a-test-only-key", ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" } as any; });

describe("REG-S1347: the end-of-game report goes to the Organizer and the Hosts, never a Co-host", () => {
  test("one report mail to the Organizer and one to each live Host (each address once); a revoked Host and a Co-host get nothing", async () => {
    const { lifecycleTick, endBoundMs } = await import("../src/lifecycle");
    const { sentReports } = await import("../src/mail");
    sentReports.length = 0;
    expect((await call("POST", "/api/z", { id: "RH-1", startRound: roundOf(T - 2 * 3_600_000), callSeconds: 6, cap: 100 }, { "x-organizer": "plat" })).status).toBe(200);
    for (let i = 1; i <= 3; i++) await call("POST", "/api/z/RH-1/join", { phone: "9876" + String(500000 + i), name: "Guest " + i, device: String(i).padStart(32, "0") }, {}, T - 3 * 3_600_000);
    raw.prepare("UPDATE engagement SET org='acme-org' WHERE id='RH-1'").run();
    raw.prepare("INSERT INTO kv(k,v) VALUES(?,?)").run("contact/RH-1", JSON.stringify({ email: "boss@acme.com", phone: "9811122233" }));
    const key = (hash: string, kind: string, revoked: number, email: string) => sealText(env as any, email).then((s) => raw.prepare("INSERT INTO organizer_key(hash,org,kind,revoked,created_ms,email_sealed) VALUES(?,?,?,?,?,?)").run(hash, "acme-org", kind, revoked, T, s));
    await key("host-a", "host", 0, "host.one@acme.com");
    await key("host-b", "host", 0, "Host.Two@acme.com");
    await key("host-c", "host", 0, "boss@acme.com"); // the Organizer is also a Host: still one mail to that address
    await key("host-d", "host", 1, "gone@acme.com"); // revoked: no longer a Host
    await key("cohost-a", "cohost", 0, "cohost@acme.com"); // a Co-host never gets the report
    const end = await endBoundMs(env as any, raw.query("SELECT * FROM engagement WHERE id='RH-1'").get());
    let guard = 0; while (!sentReports.length && guard++ < 20) await lifecycleTick(env as any, end + 5 * 60_000);
    const to = sentReports.map((m) => m.to).sort();
    expect(to).toEqual(["boss@acme.com", "host.one@acme.com", "host.two@acme.com"]);
    const subjects = new Set(sentReports.map((m) => m.subject)); expect(subjects.size).toBe(1); // the same report, all at once
    for (const m of sentReports) expect(m.text).toMatch(/report\.html\?e=/);
    await lifecycleTick(env as any, end + 10 * 60_000);
    expect(sentReports.length).toBe(3); // sent once: a later tick does not send it again
  });
  test("a game with no Host still sends exactly one report, to the Organizer", async () => {
    const { lifecycleTick, endBoundMs } = await import("../src/lifecycle");
    const { sentReports } = await import("../src/mail");
    sentReports.length = 0;
    expect((await call("POST", "/api/z", { id: "RH-2", startRound: roundOf(T - 2 * 3_600_000), callSeconds: 6, cap: 100 }, { "x-organizer": "plat" })).status).toBe(200);
    await call("POST", "/api/z/RH-2/join", { phone: "9876500001", name: "Guest", device: "1".padStart(32, "0") }, {}, T - 3 * 3_600_000);
    raw.prepare("INSERT INTO kv(k,v) VALUES(?,?)").run("contact/RH-2", JSON.stringify({ email: "boss@acme.com", phone: "9811122233" }));
    const end = await endBoundMs(env as any, raw.query("SELECT * FROM engagement WHERE id='RH-2'").get());
    let guard = 0; while (!sentReports.length && guard++ < 20) await lifecycleTick(env as any, end + 5 * 60_000);
    expect(sentReports.map((m) => m.to)).toEqual(["boss@acme.com"]);
  });
});

describe("REG-S0202: the one free offer line opens the console", () => {
  const housie = MORE_GAMES.find((g) => g.id === "housie")!.url;
  test("the line is exactly 'Free up to 10 people' and its address is the console's, the same one the games list uses", () => {
    expect(FREE_LINE).toBe("Free up to 10 people");
    expect(FREE_URL).toBe(housie);
    expect(FREE_URL).toMatch(/^https:\/\/console\.corporatetambola\.com\//);
    const demo = FUNCTIONS.find((f) => f.id === "demo")!;
    expect(demo.name).toBe(FREE_LINE); expect(demo.console).toBe(housie);
  });
  test("no AI text (the map, the front door) sends the organizer to /demo.html", () => {
    const map = mapText("https://tambola.test/ai/k", "https://tambola.test");
    expect(map).toContain(`- ${FREE_LINE} [`); expect(map).toContain(`Organizer's page: ${housie}`); expect(map).not.toContain("/demo.html");
    const door = frontDoorText("https://tambola.test", "k", "ai");
    expect(door).toContain(`${FREE_LINE} (opens the console; the organizer tries it there): ${housie}`); expect(door).not.toContain("/demo.html");
  });
});
