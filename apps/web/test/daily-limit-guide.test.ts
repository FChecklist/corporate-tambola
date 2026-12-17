// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 17 Dec 2026.
// Audit P05-A2 F1: the daily-limit 429 must show the customer the honest guide, not the generic "wait a few minutes" fallback.
// The server strings are read from apps/edge/src/worker.ts, so this test fails if either side changes alone.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { newWorld, openPage } from "./harness";

setDefaultTimeout(30_000);
const WORKER = readFileSync(join(import.meta.dir, "../../edge/src/worker.ts"), "utf8");
const serverText = (name: string) => {
  const m = new RegExp(`export const ${name} = "([^"]+)"`).exec(WORKER);
  if (!m) throw new Error(`${name} not found in worker.ts`);
  return m[1]!;
};
const DAY = serverText("DAY_LIMIT_MSG");

async function ctg() {
  const w = newWorld({ DATA_KEY: "k" });
  const p = await openPage(w.world, { url: "http://localhost/pricing.html", html: "pricing.html", scripts: ["guide.js"] });
  return p.win.CTG;
}

describe("the daily-limit answers reach the customer with the right words", () => {
  test("the server's daily-limit text (429) is matched and says the limit lasts until midnight UTC", async () => {
    const g = (await ctg()).explain({ status: 429, message: DAY });
    expect(g.matched).toBe(true);
    expect(g.title).not.toBe("Please give it a moment");
    expect(g.what).toContain("midnight UTC");
    expect(g.steps.join(" ")).toContain("midnight UTC");
  });
  test("the claim refusal (429, claim NOT recorded) says the claim was not saved, and shows the not-recorded line", async () => {
    const C = await ctg();
    for (const msg of [`${DAY} Your claim was NOT recorded.`, `${DAY} 2 claims were recorded; the rest were NOT recorded.`]) {
      const g = C.explain({ status: 429, message: msg });
      expect(g.matched).toBe(true);
      expect(g.title).toBe("This claim was not saved");
      expect(g.what).toContain("not stored");
    }
  });
  test("the vote and the over answers say they were not counted, and the customer sees that", async () => {
    const C = await ctg();
    for (const msg of [`${DAY} Your vote was NOT counted.`, `${DAY} Your report was NOT counted.`]) {
      const g = C.explain({ status: 429, message: msg });
      expect(g.matched).toBe(true); expect(g.title).toBe("This was not counted"); expect(g.what).toContain("not counted");
    }
  });
  test("the 503 busy claim answer is still a busy answer with the 'nothing is lost' wording", async () => {
    const g = (await ctg()).explain({ status: 503, message: "Busy day. Your claim is kept on your phone and will be sent again." });
    expect(g.matched).toBe(true);
    expect(g.title).toBe("It is very busy right now");
    expect(g.what).toContain("Nothing you did is lost");
  });
  test("the server texts used in the code are the ones the test reads (sanity)", () => {
    expect(DAY.startsWith("Daily limit reached from this network;")).toBe(true);
  });
});
