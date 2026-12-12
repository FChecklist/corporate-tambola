// Housie D1 (P05, 12 Dec 2026): the device check that binds claims, bogeys, votes and the "game over" report to the ticket's own phone.
//   - a game made after the check-in rule: the write needs the right device; without it, or with another phone's device, it is refused
//   - a game made before the rule whose seat kept a device: the same rule
//   - a game made before the rule whose seat kept no device: allowed as before (games already running are not touched)
import { describe, expect, test } from "bun:test";
import { CHECKIN_FROM_MS, ticketDeviceOk } from "../src/checkin";

const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");
const EID = "game-d1", PID = "5x0123456789ab";
const MINE = "0123456789abcdef0123456789abcdef", OTHER = "fedcba9876543210fedcba9876543210";
const storedDev = async (device: string) => (await sha(`dev|${EID}|${device}`)).slice(0, 32);
// a stand-in database: the seat row the helper looks up (null = no such seat)
const envWith = (seat: { dev: string | null } | null) => ({ DB: { prepare: () => ({ bind: () => ({ first: async () => seat }) }) } }) as any;
const NEW_GAME = { created_ms: CHECKIN_FROM_MS + 1000 }, OLD_GAME = { created_ms: CHECKIN_FROM_MS - 1000 };

describe("Housie D1: the phone's device on pid-only writes", () => {
  test("game after the check-in rule: the ticket's own device passes", async () => {
    expect(await ticketDeviceOk(envWith({ dev: await storedDev(MINE) }), NEW_GAME, EID, PID, MINE)).toBe(true);
  });
  test("game after the check-in rule: without a device it is refused", async () => {
    expect(await ticketDeviceOk(envWith({ dev: await storedDev(MINE) }), NEW_GAME, EID, PID, undefined)).toBe(false);
  });
  test("game after the check-in rule: another phone's device is refused", async () => {
    expect(await ticketDeviceOk(envWith({ dev: await storedDev(MINE) }), NEW_GAME, EID, PID, OTHER)).toBe(false);
  });
  test("game after the check-in rule: a seat that does not exist is refused", async () => {
    expect(await ticketDeviceOk(envWith(null), NEW_GAME, EID, PID, MINE)).toBe(false);
  });
  test("older game, seat kept a device: without it refused, own device passes, other refused", async () => {
    const env = envWith({ dev: await storedDev(MINE) });
    expect(await ticketDeviceOk(env, OLD_GAME, EID, PID, undefined)).toBe(false);
    expect(await ticketDeviceOk(env, OLD_GAME, EID, PID, MINE)).toBe(true);
    expect(await ticketDeviceOk(env, OLD_GAME, EID, PID, OTHER)).toBe(false);
  });
  test("older game, seat kept no device: allowed as before", async () => {
    expect(await ticketDeviceOk(envWith({ dev: null }), OLD_GAME, EID, PID, undefined)).toBe(true);
  });
});
