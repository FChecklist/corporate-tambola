// 1.15.0 "Housie - India": the selling pages, meta tags and llms.txt are aimed at companies in India, show rupee amounts only from the real price list,
// and keep the US dollar column on the pricing page because checkout bills buyers outside India in US dollars (pay.ts, payfirst.ts currencyForCountry).
// FALSIFIED BY (each reverted): "in India" removed from the title, a wrong rupee amount in the home page note, the dollar column removed from pricing while checkout still bills dollars.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PACKS } from "../../../packages/shared/src/pricing";
import { currencyForCountry } from "../../edge/src/payfirst";
import { llmsTxt } from "../../edge/src/trust-page";

const read = (f: string) => readFileSync(join(import.meta.dir, "../public", f), "utf8");
// the owner's three cups of 23 Nov (Small 2,872 / Medium 4,872 / Large 7,882) are what the pages show (G-10, 2 Dec); the checkout price list (PACKS) is unchanged until the owner switches payment on
const CUPS: [string, number, number][] = [["Small", 100, 2872], ["Medium", 500, 4872], ["Large", 1000, 7882]];
const inr = new Set([...PACKS.map((p) => p[1]), ...CUPS.map((c) => c[2])].map((n) => n.toLocaleString("en-IN")));
const metaOf = (h: string, key: string) => [...h.matchAll(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`, "g"))].map((m) => m[1]!);

test("home page: title, description, og and twitter text and the structured data say the game is for companies in India", () => {
  const h = read("index.html");
  expect(/<title>([^<]*)<\/title>/.exec(h)![1]).toBe("Corporate Housie (Tambola) | Online Housie game for companies in India");
  for (const k of ["og:title", "twitter:title"]) expect(metaOf(h, k)).toEqual(["Corporate Housie (Tambola) | Online Housie game for companies in India"]);
  for (const k of ["description", "og:description", "twitter:description"]) { const [d] = metaOf(h, k); expect(d, k).toMatch(/HR team/); expect(d, k).toMatch(/office party/); expect(d, k).toMatch(/company event/); expect(d, k).not.toMatch(/annual day|Diwali/); expect(d, k).toContain("₹2,872"); }
  expect(h).toContain('"priceCurrency":"INR"'); expect(h).toMatch(/"description":"Run a live Tambola \(Housie\) on your employees' own phones/);
});

test("home page: the India line names the occasions only as examples, and every rupee amount in the head and the note is a real price", () => {
  const h = read("index.html");
  const note = /Made for companies in India[^<]*/.exec(h)![0];
  expect(note).toMatch(/office parties and company events/); expect(note).not.toMatch(/annual day|Diwali/);
  expect(note).toMatch(/buyers outside India are billed in US dollars/);
  const head = h.slice(0, h.indexOf("</head>"));
  for (const m of (head + note).matchAll(/₹([0-9][0-9,]+)/g)) expect(inr.has(m[1]!), m[1]).toBe(true);
  expect(h).toContain("Choose 1, 2 or 3 tickets each."); expect(h).not.toContain("Choose 1 ticket or 2 tickets each.");
  // no claim about customers, numbers of companies or past events
  expect(h).not.toMatch(/trusted by|loved by|\b[0-9][0-9,]*\+? (companies|customers|clients)\b|used at/i);
});

test("pricing page: the owner's three cups in rupees, and a line that buyers outside India are billed in US dollars; no old 8-pack", () => {
  expect(currencyForCountry("IN")).toBe("INR"); expect(currencyForCountry("GB")).toBe("USD"); // the payment code decides the money by the country chosen
  const h = read("pricing.html");
  expect(metaOf(h, "description")[0]).toMatch(/companies in India/); expect(metaOf(h, "description")[0]).toMatch(/billed in US dollars/);
  const rows = [...h.matchAll(/<tr><td>(Small|Medium|Large)(?: <b>\(Most chosen\)<\/b>)?<\/td><td>Up to ([0-9,]+)<\/td><td>₹([0-9,]+)<\/td><\/tr>/g)].map((m) => [m[1]!, Number(m[2]!.replace(/,/g, "")), Number(m[3]!.replace(/,/g, ""))]);
  expect(rows).toEqual(CUPS.map((c) => [c[0], c[1], c[2]])); // the owner's three cups, no old 8-pack
  expect(h).toContain("(Most chosen)"); expect(h).toContain("Buyers outside India are billed in US dollars"); expect(h).not.toMatch(/₹2,399|US\$ ?34\b|Rs ?0/);
});

test("llms.txt is what the generator writes, says it is made for companies in India, and quotes only real rupee amounts", () => {
  const t = read("llms.txt"); expect(t).toBe(llmsTxt());
  expect(t).toMatch(/Made for companies in India: an HR team, an office party or a company event are examples/);
  expect(t).toMatch(/from ₹2,872 for up to 100 participants/); expect(t).toMatch(/buyers outside India are billed in US dollars/);
  for (const m of t.matchAll(/₹([0-9][0-9,]+)/g)) expect(inr.has(m[1]!), m[1]).toBe(true);
});
