// 1.17.4 fix round 1 (audit housie-1174-A F12): the AI link's occasion menu ends with "Others (you can name it)", as in the owner's list of 5 Dec 2026.
// The key ("other") and its saved code ("EVENT") stay, so links made before still work and the saved game is unchanged.
// FALSIFIED BY: the last menu line reading "Corporate event"; the key or the code changing.
import { expect, test } from "bun:test";
import { goScreen, OCCASION_MENU, OCCASIONS } from "../src/ai-go";

test("the occasion menu lists the six online occasions, then Others (you can name it)", async () => {
  const ctx = { base: "https://x.test/ai/k", origin: "https://x.test", now: Date.UTC(2026, 9, 1, 10), api: async () => ({ status: 200, json: {} }) };
  const s = await goScreen(ctx, "occ", new URLSearchParams({ d: "2026-10-02", t: "1800" }));
  expect(s.choices.map((c) => c.label)).toEqual(["Employee online meet", "Employee and their family online party", "Vendor online meet", "Customer online party", "Office online party", "New Year online party", "Others (you can name it)"]);
  expect(s.choices[6]!.url).toContain("o=other");
  expect(OCCASION_MENU[6]).toBe("other"); expect(OCCASIONS.other!.code).toBe("EVENT");
});
