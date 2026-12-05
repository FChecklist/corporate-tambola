// 1.17.7 fix round (audit B step 4): the organizer's prize-currency dropdowns showed "$ USD". The visible label must be "US$"; the option value stays "USD".
// The test renders each dropdown's option label exactly as the page code builds it, and scans every customer-visible HTML text node in apps/web/public.
// FALSIFIED BY (tried, then restored): the zc-flow.js label put back to `c[1].trim() + " " + c[0]` -> red.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const PUB = join(import.meta.dir, "..", "public");
const src = (f: string) => readFileSync(join(PUB, f), "utf8");
/** Pull the option-label expression `}, <expr>));` of the currency option `el("option", { value: c[0], ...` and evaluate it for one currency row. */
function labelFor(file: string, row: string[]): string {
  const s = src(file);
  const i = s.indexOf('el("option", { value: c[0]');
  expect(i).toBeGreaterThan(-1);
  const m = s.slice(i).match(/\}\s*\)\s*\}\s*,\s*([^;]*?)\)\)/);
  expect(m).not.toBeNull();
  const expr = (m as RegExpMatchArray)[1] as string;
  return new Function("c", "return (" + expr + ");")(row) as string;
}

describe("no visible USD (1.17.7 fix)", () => {
  test("pack/zc-flow.js prize currency: USD shows US$, others unchanged", () => {
    expect(labelFor("pack/zc-flow.js", ["USD", "$", "en-US"])).toBe("US$");
    expect(labelFor("pack/zc-flow.js", ["INR", "₹", "en-IN"])).toBe("₹ INR");
  });
  test("zc-flow-prizes.js budget currency: USD shows US$, others unchanged", () => {
    expect(labelFor("zc-flow-prizes.js", ["USD", "$"])).toBe("US$");
    expect(labelFor("zc-flow-prizes.js", ["EUR", "€"])).toBe("€ EUR");
  });
  test("no HTML page in public shows the letters USD as text", () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : []; });
    const bad: string[] = [];
    for (const f of walk(PUB)) {
      const text = readFileSync(f, "utf8").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]*>/g, " ");
      if (/\bUSD\b/.test(text)) bad.push(f);
    }
    expect(bad).toEqual([]);
  });
});
