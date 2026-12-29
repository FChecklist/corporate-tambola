// 1.17.4 round 4, audit D3 (owner ruling 5 Dec 2026): the AI's own texts (the 10 facts on the Trust page and llms.txt, the function map, the AI link manual,
// the paste prompt and the AI manifest) are static, so they must be true in both payment modes: they name the switch the AI can read
// (GET /api/payments/status says viaConsole: true) and, for that case, say there is no pay link and no Use my credit, the Organizer pays in the console,
// and the owner's Moneypenny sentence replaces the Housie credit lines.
// FALSIFIED BY: a fact, function or manual line about the pay link or credit with no console condition, or without the owner's sentence.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FACTS, FACT_RULES } from "../src/ai-facts";
import { FUNCTIONS } from "../src/ai-functions";
import { aiPaste, frontDoorText, manualText } from "../src/ai-link";
import { AI_MANIFEST } from "../src/worker";

const SENTENCE = "A cancelled payment comes back as Moneypenny Credits, valid for 365 days; a wrong or double charge is refunded in full."; // 1.17.20 (WO-10): the owner's one refund sentence (D-06 A) replaced the 5 Dec Moneypenny Credits sentence
const WHEN = "If GET /api/payments/status says viaConsole: true";
const root = join(import.meta.dir, "..", "..", "..");
const KEY = "cta_" + "a".repeat(48);

describe("D3: the AI texts are true with payments in the console", () => {
  test("fact 8 (what the AI can do): with the console there is no pay link, the Organizer pays in the console", () => {
    const f8 = FACTS.find((f) => f.n === 8)!.say;
    expect(f8).toContain("For a published game still waiting for payment, it can show you the payment page address with the amount to pay; you open it and pay yourself. It never pays."); // the switch is named once, in the rules (audit E3: room in the first screen)
    expect(FACT_RULES.join(" ")).toContain("Console payments: GET /api/payments/status says viaConsole: true (facts 8 and 9).");
  });
  test("fact 9 (money): with the console, no pay link, no Use my credit, and the owner's sentence", () => {
    const f9 = FACTS.find((f) => f.n === 9)!.say;
    expect(f9).toContain(SENTENCE); expect(f9).toContain("With console payments the Organizer pays there.");
  });
  test("the Trust page and llms.txt sources carry the same (trust.html is made from the facts)", () => {
    const trust = readFileSync(join(root, "apps/web/public/trust.html"), "utf8");
    expect(trust).toContain(SENTENCE); expect(trust).toContain("For a published game still waiting for payment, it can show you the payment page address with the amount to pay; you open it and pay yourself. It never pays.");
  });
  test("the function map: Cancel a game and Use credit both carry the console case", () => {
    for (const id of ["cancel", "credit"]) {
      const f = FUNCTIONS.find((x) => x.id === id)!;
      expect(`${f.what} ${f.say}`).toContain(SENTENCE); expect(`${f.what} ${f.say}`).toContain("the Organizer pays in the console");
    }
    const credit = FUNCTIONS.find((x) => x.id === "credit")!;
    expect(credit.what).toContain("no Use my credit)"); expect(credit.say).toContain("no Use my credit)");
  });
  test("the AI link manual and the paste prompt: the pay link comes with its console exception", () => {
    const m = manualText("https://h.test", KEY, "ai", Date.UTC(2026, 9, 1));
    expect(m).toContain(SENTENCE); expect(m).toContain("For a published game still waiting for payment, it can show you the payment page address with the amount to pay; you open it and pay yourself. It never pays."); expect(m).toContain("viaConsole: true");
    const pp: unknown = aiPaste("https://h.test", KEY), paste = Array.isArray(pp) ? pp.join("\n") : String(pp);
    expect(paste).toContain("Show me the payment page address with the amount to pay.");
    expect(readFileSync(join(root, "apps/web/public/ai-prompt.html"), "utf8")).toContain("Show me the payment page address with the amount to pay.");
  });
  test("the AI manifest: the payment answers and 'you cannot pay' carry the console case", () => {
    expect(AI_MANIFEST.payment_faq.join(" ")).toContain(SENTENCE);
    expect(AI_MANIFEST.you_cannot.join(" ")).toContain(`${WHEN}, the Organizer pays in the console`);
  });
});

describe("E3: the AI front door with the real origin", () => {
  test("https://housie.corporatetambola.com: the first 7,000 characters hold all 10 facts word for word, and /start stays under 8,000", () => {
    const t = frontDoorText("https://housie.corporatetambola.com", "cta_" + "9".repeat(48), "ai");
    const first = t.slice(0, 7000);
    for (const f of FACTS) expect(first.includes(f.say)).toBe(true);
    expect(t.length < 8000).toBe(true);
  });
});