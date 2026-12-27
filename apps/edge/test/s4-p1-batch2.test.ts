// Phase 1 batch 2: REG-S1320 (move a ticket to a new phone), REG-S1437 (no Unlucky in a new game), REG-S0639/S1303 are covered beside their routes.
import { beforeEach, describe, expect, setDefaultTimeout, test } from "bun:test";
setDefaultTimeout(60_000);
import { deviceOf, withDevice } from "./device";
import { type Env } from "../src/worker";
import { handle } from "./with-terms";
import { makeD1 } from "./d1-sqlite";
import { claimRuleText } from "../../../packages/beacon/src/config";

const T = Date.UTC(2026, 9, 1, 10, 0, 0);
const START = Math.floor((T / 1000 - 1692803367) / 3) + 1 + 2400;
let env: Env; let raw: ReturnType<typeof makeD1>["raw"];
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...headers }, body: withDevice(method, path, body) }), env, T);
const j = async (r: Response) => (await r.json()) as any;
const P = { "x-organizer": "plat" };
const PHONE = "9810000001";
beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, DATA_KEY: "a-test-only-key", ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "http://localhost", PHONE_SALT: "salt" } as unknown as Env; });
const make = async (id: string, extra: Record<string, unknown> = {}) => expect((await call("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap: 100, ...extra }, P)).status).toBe(200);

describe("REG-S1320: the same ticket on a second phone", () => {
  test("is refused with the ask-the-Organizer words; after Move to this phone (mobile or ticket number) the new phone gets it", async () => {
    for (const [id, who] of [["MV-1", { phone: PHONE }], ["MV-2", { seat: 1 }]] as const) {
      await make(id);
      expect((await call("POST", `/api/z/${id}/join`, { phone: PHONE, name: "Asha" })).status).toBe(200);
      const second = { phone: PHONE, name: "Asha", device: deviceOf("9999999999") };
      const r = await call("POST", `/api/z/${id}/join`, second);
      expect(r.status).toBe(423); expect((await j(r)).error).toMatch(/already open on another phone.*ask the Organizer to confirm.*Move to this phone/);
      expect((await call("POST", `/api/z/${id}/unbind`, who, P)).status).toBe(200);
      expect((await call("POST", `/api/z/${id}/join`, second)).status).toBe(200);
    }
  });
  test("an empty request and an unknown ID say so plainly", async () => {
    await make("MV-3");
    const none = await call("POST", "/api/z/MV-3/unbind", {}, P); expect(none.status).toBe(400); expect((await j(none)).error).toMatch(/their ID, their mobile number/);
    expect((await call("POST", "/api/z/MV-3/unbind", { empId: "E-404" }, P)).status).toBe(404);
    expect((await call("POST", "/api/z/MV-3/unbind", { empId: "404", phone: "404" }, P)).status).toBe(404); // a short number is read as an ID, not refused as a bad mobile number
  });
});

describe("REG-S1437: Unlucky", () => {
  test("is refused for a new game and cannot be added later", async () => {
    const r = await call("POST", "/api/z", { id: "UL-1", startRound: START, callSeconds: 9, cap: 100, rewards: [{ pattern: "unlucky" }] }, P);
    expect(r.status).toBe(400); expect((await j(r)).code).toBe("unlucky-gone");
    await make("UL-2");
    expect((await call("PATCH", "/api/z/UL-2/settings", { rewards: [{ pattern: "full" }, { pattern: "unlucky" }] }, P)).status).toBe(400);
    expect((await call("PATCH", "/api/z/UL-2/settings", { rewards: [{ pattern: "early5", ordinal: 1 }, { pattern: "early5", ordinal: 2 }] }, P)).status).toBe(200);
  });
  test("a game that already has it keeps it through later saves", async () => {
    await make("UL-3");
    raw.prepare("UPDATE engagement SET config=json_set(config,'$.rewards',json(?)) WHERE id='UL-3'").run(JSON.stringify([{ pattern: "full", scope: "ticket", ordinal: 1, text: "" }, { pattern: "unlucky", scope: "ticket", ordinal: 1, text: "" }]));
    const r = await call("PATCH", "/api/z/UL-3/settings", { rewards: [{ pattern: "full", text: "Hamper" }, { pattern: "unlucky" }] }, P);
    expect(r.status).toBe(200);
  });
  test("the rule line names Unlucky only for a game that has it", () => {
    expect(claimRuleText("next")).toContain("Unlucky"); expect(claimRuleText("next", 1, true)).not.toContain("Unlucky");
  });
});

describe("REG-S1437: Early Five is a Ticket 1 prize in a two-ticket game; a copy carries no Unlucky", () => {
  const LATER = Date.UTC(2026, 11, 1, 10, 0, 0), LSTART = Math.floor((LATER / 1000 - 1692803367) / 3) + 1 + 2400; // after the per-ticket prizes began
  const at = (method: string, path: string, body?: unknown) => handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", ...P }, body: withDevice(method, path, body) }), env, LATER);
  const rewards = (id: string) => (JSON.parse((raw.query("SELECT config FROM engagement WHERE id=?").get(id) as any).config).rewards as any[]).filter((l) => l.pattern === "early5").map((l) => `${l.scope}#${l.ordinal}`);
  test("on create (console defaults), on a settings save (AI), and going from one ticket to two and back", async () => {
    expect((await at("POST", "/api/z", { id: "EF-1", startRound: LSTART, callSeconds: 9, cap: 100, tickets: 2 })).status).toBe(200);
    expect(rewards("EF-1")).toEqual(["ticket_1#1"]);
    expect((await at("PATCH", "/api/z/EF-1/settings", { rewards: [{ pattern: "early5", ordinal: 1 }, { pattern: "early5", scope: "ticket_2", ordinal: 1 }, { pattern: "full" }] })).status).toBe(200);
    expect(rewards("EF-1")).toEqual(["ticket_1#1", "ticket_1#2"]);
    expect((await at("PATCH", "/api/z/EF-1/settings", { tickets: 1 })).status).toBe(200);
    expect(rewards("EF-1")).toEqual(["ticket#1", "ticket#2"]);
    expect((await at("PATCH", "/api/z/EF-1/settings", { tickets: 2 })).status).toBe(200);
    expect(rewards("EF-1")).toEqual(["ticket_1#1", "ticket_1#2"]);
  });
  test("a copy of an old game drops Unlucky and moves Early Five to Ticket 1; it says when no Co-host was there to copy", async () => {
    expect((await at("POST", "/api/z", { id: "EF-2", startRound: LSTART, callSeconds: 9, cap: 100, tickets: 2 })).status).toBe(200);
    raw.prepare("UPDATE engagement SET config=json_set(config,'$.rewards',json(?)) WHERE id='EF-2'").run(JSON.stringify([{ pattern: "early5", scope: "ticket", ordinal: 1, text: "" }, { pattern: "unlucky", scope: "ticket", ordinal: 1, text: "" }]));
    const b = await j(await at("POST", "/api/z/EF-2/clone", {}));
    expect(b.ok).toBe(true); expect(rewards(b.id)).toEqual(["ticket_1#1"]);
    expect((raw.query("SELECT config FROM engagement WHERE id=?").get(b.id) as any).config).not.toContain("unlucky");
    expect(b.cohostLinks).toBeUndefined(); expect(b.copied).not.toContain("Co-hosts (with new links)");
  });
});
