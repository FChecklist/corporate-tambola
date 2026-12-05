// 1.17.4 fix round 3 (audit housie-1174-C, C4): the AI's map of what it can do must not say a Host or Co-host pays when payments go through the console.
// The wording is true for both states: with the console switch on only the Organizer pays, in the console; otherwise the old facts. Failed on 00ba211.
import { expect, test } from "bun:test";
import { FUNCTIONS, mapText } from "../src/ai-functions";

test("C4: the Pay entry says only the Organizer pays, in the console, when payments are made there", () => {
  const pay = FUNCTIONS.find((f) => f.id === "pay")!;
  expect(pay.what).toContain("When payments are made in the console (GET /api/payments/status on the site answers viaConsole: true), only the Organizer pays, in the console: a Host or a Co-host does not pay, and there is no pay link here.");
  expect(pay.what).toContain("Otherwise: only the organizer, a Host or a Co-host"); // the old facts stay for the other state
  expect(pay.say).toMatch(/pay in their own console/);
  expect(mapText("https://x/ai/k", "https://x")).toContain("only the Organizer pays, in the console");
});
