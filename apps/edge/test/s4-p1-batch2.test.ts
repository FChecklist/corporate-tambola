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
