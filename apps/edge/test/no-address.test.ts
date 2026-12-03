// Owner order 1 Nov 2026: no street, city or state anywhere in shipped files. Only "India" (the courts in India, a sole proprietorship in India).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";

const ROOT = join(import.meta.dir, "..", "..", "..");
const dirs = ["apps/web/public", "apps/web/public/pack", "apps/edge/src", "apps/edge/migrations", "apps/server/src", "packages/billing/src", "tools/legal", "tools/onepager", "config"];
const ext = /\.(html|js|txt|ts|json|sql|md|mjs)$/;
const files = dirs.filter((d) => existsSync(join(ROOT, d))).flatMap((d) => readdirSync(join(ROOT, d), { withFileTypes: true }).filter((e) => e.isFile() && ext.test(e.name)).map((e) => join(d, e.name)));
files.push("apps/edge/wrangler.toml", "docs/AI_PROMPT.md", "docs/AI_WORK_PROMPT_ORGANIZER.md");
// The words are built from pieces on purpose, so the plain words never sit in the repository (a repo-wide search for them finds nothing).
const w = (...p: string[]) => p.join("");
const SP = "\\s+"; const WB = "\\b";
const BAD = new RegExp([w("Ghazi", "abad"), w("Shi", "pra"), w("Krish", "na") + SP + w("Vi", "sta"), w("Indira", "puram"), w("B-1", "105"), WB + w("2010", "14") + WB, w("Uttar") + SP + w("Pra", "desh"), w("Sec", "tor") + SP + "14" + WB, w("Guru", "gram"), w("Gur", "gaon"), w("Gautam") + SP + w("Bud", "dh"), w("Vasun", "dhara"), WB + w("No", "ida") + WB, WB + w("Del", "hi") + WB].join("|"), "i");
// Owner ruling 3 Dec 2026: the ONE city allowed is New Delhi, India, in the dispute clause of the terms (arbitration seat and courts), and nowhere else.
// These two exact sentences are cut out of the two terms files only; the same words in any other file, or any other wording in the terms, still fail.
const SEAT = w("New ", "Del", "hi") + ", India";
const ALLOWED_CLAUSE: Record<string, string[]> = {
  "apps/web/public/terms.html": ["sole arbitrator seated in " + SEAT + ", in English", "The courts in " + SEAT + " have exclusive jurisdiction."],
  "tools/legal/terms.frag.html": ["seated in " + SEAT + ", in English", "the courts in " + SEAT + " have exclusive jurisdiction."],
};
export const scanAddress = (file: string, text: string): string | null => { let t = text; for (const a of ALLOWED_CLAUSE[file.split("\\").join("/")] ?? []) t = t.split(a).join(" "); return t.match(BAD)?.[0] ?? null; };

describe("no address, city or state in shipped files", () => {
  test("the scan covers the shipped files", () => { expect(files.length).toBeGreaterThan(60); });
  for (const f of files) test(f, () => { const s = readFileSync(join(ROOT, f), "utf8"); expect(scanAddress(f, s)).toBeNull(); });
  test("the dispute clause of the terms is present with the seat New Delhi, India (arbitration and courts)", () => {
    for (const f of Object.keys(ALLOWED_CLAUSE)) { const s = readFileSync(join(ROOT, f), "utf8"); for (const a of ALLOWED_CLAUSE[f]!) expect([f, s.includes(a)]).toEqual([f, true]); }
  });
  test("the allowance is exactly that clause: the same city anywhere else fails, in the terms too", () => {
    expect(scanAddress("apps/web/public/index.html", "Our courts in " + SEAT + " decide")).not.toBeNull();
    expect(scanAddress("apps/web/public/terms.html", "Write to our office in " + SEAT + ".")).not.toBeNull();
    expect(scanAddress("apps/web/public/terms.html", "The courts in " + w("Del", "hi") + " have exclusive jurisdiction.")).not.toBeNull();
    expect(scanAddress("apps/web/public/terms.html", ALLOWED_CLAUSE["apps/web/public/terms.html"]![1]!)).toBeNull();
  });
  for (const f of ["apps/web/public/brochure.pdf", "apps/web/public/organizer-manual.pdf"]) test(f + " (text in its streams)", () => {
    const b = readFileSync(join(ROOT, f)); let text = b.toString("latin1");
    for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) { try { text += inflateSync(Buffer.from(m[1]!, "latin1")).toString("latin1"); } catch { /* not a deflate stream */ } }
    expect(text.match(BAD)?.[0] ?? null).toBeNull();
  });
});
