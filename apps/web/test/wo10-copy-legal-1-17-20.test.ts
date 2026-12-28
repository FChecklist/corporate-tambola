// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.20, change CHG-CORP-20261223-WO10, work order WO-10. Date 23 Dec 2026.
// Purpose: the owner's fixed wording (answers A of 23 Dec 2026) is what the pages, mails and AI texts say:
//  - D-06: ONE refund sentence, word for word, everywhere the refund rule is stated (REG-S0499, REG-S1357, REG-S1369, REG-S1740, P1-REFUND-ONE);
//  - D-05: "Free up to 10 people" is the only free offer; rehearsals only after payment (REG-S1000);
//  - D-07: the 3 December price table, cups of 100, 250 and 500, "See all sizes" (REG-S0205, REG-S1142);
//  - D-12: "game link" (not "guest link"), softer lines (REG-S0444);
//  - D-19: the court seat "New Delhi, India" only in the legal document, and the betting line kept (REG-S1336, REG-S1335);
//  - owner answers A to the two 1.17.19 follow-ups: the Co-host role gate sentence, and the never-shown staff-only tick texts removed.
// FALSIFIED BY: an old refund sentence ("valid for 365 days", "Unused credit lapses", "Moneypenny Credits, valid", "within 365 days of payment")
// coming back on a page, mail or AI text; a changed price; the seat named outside the Terms; "guest link" shown to a person.
// This file fails on cca8dd58 (master with Housie 1.17.19) and passes after.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { MONEYPENNY_CREDIT_LINE, REFUND_LINE } from "../../edge/src/console-words";
import { NO_REFUND_LINE } from "../../edge/src/credit";
import { COHOST_ROLE_FIRST } from "../../edge/src/worker";
import { FACTS } from "../../edge/src/ai-facts";
import { FUNCTIONS } from "../../edge/src/ai-functions";
import { INVOICE_TERMS } from "../../../packages/billing/src/index";
import { PACKS } from "../../../packages/shared/src/pricing";

const ROOT = join(import.meta.dir, "../../..");
const cache = new Map<string, string>(); // every file is read once: the scans below walk the whole site
const read = (p: string) => { let s = cache.get(p); if (s === undefined) { s = readFileSync(join(ROOT, p), "utf8"); cache.set(p, s); } return s; };
const SLOW = 60_000; // the site-wide scans read a few hundred files: room for a slow test machine
const PUB = "apps/web/public";
// the owner's sentence (D-06 answer A), exact
const R = "A cancelled payment comes back as Moneypenny Credits, valid for 365 days; a wrong or double charge is refunded in full.";
// the refund wording it replaces: none of these may come back in anything a person reads
const OLD = [
  "Unused credit lapses at the end of day 365", "Unused credits end at the end of the 365th day",
  "within 365 days of payment", "stays as credit for your next game", "Moneypenny Credits for your next game",
];
// served text: every page and script of the site, the server's messages and mails (releases.json is the history of what changed, so it keeps the old words)
const servedFiles = (): string[] => {
  const walk = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${d}/${e.name}`)) : /\.(html|js|txt)$/.test(e.name) ? [`${d}/${e.name}`] : []);
  const edge = readdirSync(join(ROOT, "apps/edge/src")).filter((f) => f.endsWith(".ts")).map((f) => `apps/edge/src/${f}`);
  return [...walk(PUB), ...edge, "packages/billing/src/index.ts"];
};

describe("D-06: one refund sentence everywhere", () => {
  test("the one constant is the owner's sentence, and the mails and console words use it", () => {
    expect(REFUND_LINE).toBe(R);
    expect(MONEYPENNY_CREDIT_LINE).toBe(R); // with console payments: the same sentence
    expect(NO_REFUND_LINE).toContain("stays with the game as credit"); // 28 Dec 2026: mails about credit the game itself holds say so truthfully
  });
  test("every page and script that states the refund rule says it word for word", () => {
    for (const f of ["terms.html", "index.html", "organizer-guide.html", "brochure.html", "trust.html", "site.js", "zc.js", "pack/zc-flow.js"]) {
      expect([f, read(`${PUB}/${f}`).includes(R)]).toEqual([f, true]);
    }
    expect(read(`${PUB}/zc.js`)).toContain(`const CON_CREDIT = "${R}";`);
    expect(read(`${PUB}/zc.js`)).toContain('["Is there a refund?", REFUND]');
  });
  test("Terms 2.3 starts with the sentence; 2.4 keeps the full refund of a wrong or double charge", () => {
    const t = read(`${PUB}/terms.html`);
    expect(t).toContain(`<h3>2.3 Credit instead of a refund</h3><p>${R}</p>`);
    expect(t).toContain("is taken twice or at a wrong amount, the extra or the whole amount is refunded in full.");
  });
  test("the AI texts, the invoice page 2 and the Trust page carry it", () => {
    expect(FACTS.find((f) => f.n === 9)!.say).toContain(R);
    expect(FUNCTIONS.find((f) => f.id === "cancel")!.what).toContain(R);
    expect(INVOICE_TERMS.join(" ")).toContain("A cancelled or unused amount stays with the game as credit for 365 days; a wrong or double charge is refunded in full."); // invoices come only from the old checkout, where the game holds the credit
  });
  test("no old refund wording is left in anything a person reads", () => {
    const hits: string[] = [];
    for (const f of servedFiles()) { const s = read(f); for (const o of OLD) if (s.includes(o)) hits.push(`${f}: ${o}`); }
    expect(hits).toEqual([]);
  }, SLOW);
});

describe("D-05: Free up to 10 people, rehearsals only after payment", () => {
  test("no other free offer is named; the Terms say Free up to 10 people", () => {
    const hits: string[] = [];
    for (const f of servedFiles()) { const s = read(f); for (const o of [/Try it first/i, /up to 20 people/i, /free trial/i]) if (o.test(s)) hits.push(`${f}: ${o}`); }
    expect(hits).toEqual([]);
    expect(read(`${PUB}/terms.html`)).toContain("<p>Free up to 10 people: a demo game is for up to 10 people");
    expect(read(`${PUB}/index.html`)).toContain(">Free up to 10 people</a>");
  }, SLOW);
  test("a rehearsal of a game that is not paid is refused (402, not-paid)", () => {
    expect(read("apps/edge/src/rehearsal.ts")).toContain('if (!list.paid) return json({ error: NOT_PAID_MSG, code: "not-paid" }, 402);');
  });
});

describe("D-07: the 3 December price table", () => {
  test("the one price source holds the table", () => {
    expect(PACKS.map((p) => [...p])).toEqual([[100, 2399, 34], [250, 3499, 51], [500, 4699, 67], [750, 5899, 84], [1000, 7099, 101], [2500, 11799, 169], [5000, 17699, 253], [10000, 29499, 421]]);
  });
  test("the pricing page: three cups (100, 250 Most chosen, 500), then See all sizes up to 10,000", () => {
    const t = read(`${PUB}/pricing.html`).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(t).toContain("Small Up to 100 ₹2,399 US$ 34 Medium (Most chosen) Up to 250 ₹3,499 US$ 51 Large Up to 500 ₹4,699 US$ 67 See all sizes");
    expect(t).toContain("Up to 10,000 ₹29,499 US$ 421");
  });
});

describe("D-12 words: game link, softer lines", () => {
  test("no 'guest link' in anything a person reads", () => {
    const hits = servedFiles().filter((f) => /\bguest link/i.test(read(f)));
    expect(hits).toEqual([]);
    expect(read(`${PUB}/zc.js`)).toContain("Game link (the common link");
  }, SLOW);
  test("the two blunt lines are rewritten", () => {
    const z = read(`${PUB}/zc.js`);
    expect(z).toContain("Your browser did not open the new tab."); expect(z).not.toContain("blocked the new tab");
    expect(z).toContain("when only invited people should play"); expect(z).not.toContain("you must be sure");
  });
});

describe("D-19: the court seat only in the legal document; the betting line kept", () => {
  test("Terms 1.5 names New Delhi, India; no other served file names Delhi", () => {
    const t = read(`${PUB}/terms.html`);
    expect(t).toContain("a sole arbitrator seated in New Delhi, India,"); expect(t).toContain("The courts in New Delhi, India have exclusive jurisdiction.");
    expect(servedFiles().filter((f) => f !== `${PUB}/terms.html` && /Delhi/.test(read(f)))).toEqual([]);
    expect(t).toContain("links no game to betting, pooling of money or side bets");
  }, SLOW);
});

describe("follow-ups of 1.17.19 (owner answers A)", () => {
  test("the Co-host role gate: the new sentence on both server lines, never 'tick'", () => {
    expect(COHOST_ROLE_FIRST).toBe("Please open your Co-host link and press Continue to take the role first.");
    const w = read("apps/edge/src/worker.ts");
    expect(w.match(/error: COHOST_ROLE_FIRST, code: "consent-required", kind: "K5"/g)?.length).toBe(2);
    expect(w).not.toContain("Please tick the box to continue.");
  });
  test("the never-shown staff-only tick texts are gone from zc.js and from the guard's allow-list", () => {
    const z = read(`${PUB}/zc.js`), g = read("apps/web/test/no-tickbox-confirmations.test.ts");
    for (const s of ["Tick this for a staff-only game", "leave it unticked", "Leave the box unticked"]) { expect(z).not.toContain(s); expect(g).not.toContain(`phrase: "${s}`); }
  });
});
