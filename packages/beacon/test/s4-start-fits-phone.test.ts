// REG-S0239: a phone that is already open on a waiting Start-button game learns, from the control file it polls, that the game now starts by itself at a new time.
import { expect, test } from "bun:test";
import { PhoneRuntime } from "../src/phone-runtime";

test("applyLive takes a manual game to automatic with the new start", () => {
  const rt = new PhoneRuntime("LIVE-1", { api: async () => ({}), store: { get: () => null, set: () => {} }, mono: () => 0, beacon: {} } as any) as any;
  rt.cfg = { ...rt.cfg, startMode: "manual", breaks: [], rounds: 1 };
  rt.scheduledRound = 1000; rt.startRound = 1040; rt.callSeconds = 12;
  rt.applyLive({ startRound: 5000, callSeconds: 12, callMode: "auto", startMode: "auto", afterPrizes: "end" });
  expect([rt.scheduledRound, rt.startRound, rt.cfg.startMode]).toEqual([5000, 5040, undefined]);
});
