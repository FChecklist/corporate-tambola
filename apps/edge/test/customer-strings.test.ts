// Customer-facing text in scripts and in worker code follows the owner's wording rules (1.17.0, fix round after the audit of PR 49).
// The HTML pages are checked by their own tests; this is the ONE test for the text that is drawn by scripts (public/*.js, public/pack/*.js) or built by the worker and the packages
// (e-mail bodies, error texts, link and AI helper texts). It reads every string literal that has a space in it (text, not an identifier), skips comments and SQL, and fails with the file and line.
// Banned in customer text: we / our / us (kind third person or "you" instead), erase / erased / erasure (say deleted or auto-deleted), engagement (say game),
// players (say participants), "100,000", "Rs" followed by a number, and any free wording other than "Free up to 10 people".
// Not customer text and so not read: comments, identifiers, file names, route names, HTML attributes that nobody sees (id, class, value, href, data-*), and JSON action examples such as {action: erase}.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..", "..", "..");

type Lit = { text: string; line: number; tpl: number; cont: boolean };
/** Every string literal (', ", and the text pieces of `) of JS/TS source with the line it starts on; comments and regex literals are skipped. */
export function literals(src: string): Lit[] {
  const out: Lit[] = []; let i = 0, line = 1; const n = src.length; let prev = "";
  let braceDepth = 0; const tplStack: { id: number; depth: number }[] = []; let tplCount = 0;
  const nl = (c: string) => { if (c === "\n") line++; };
  function readTemplate(id: number, cont: boolean): void {
    const start = i; const startLine = line;
    while (i < n) {
      const c = src[i]!;
      if (c === "\\") { nl(src[i + 1] ?? ""); i += 2; continue; }
      if (c === "`") { out.push({ text: src.slice(start, i), line: startLine, tpl: id, cont }); i++; prev = "`"; return; }
      if (c === "$" && src[i + 1] === "{") { out.push({ text: src.slice(start, i), line: startLine, tpl: id, cont }); i += 2; tplStack.push({ id, depth: braceDepth }); braceDepth = 0; prev = "{"; return; }
      nl(c); i++;
    }
  }
  while (i < n) {
    const c = src[i]!;
    if (c === "\n") { line++; i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { i += 2; while (i < n && !(src[i] === "*" && src[i + 1] === "/")) { nl(src[i]!); i++; } i += 2; continue; }
    if (c === '"' || c === "'") {
      const q = c; i++; const start = i; const startLine = line;
      while (i < n && src[i] !== q && src[i] !== "\n") { if (src[i] === "\\") i += 2; else i++; }
      out.push({ text: src.slice(start, i), line: startLine, tpl: -1, cont: false }); i++; prev = q; continue;
    }
    if (c === "`") { i++; readTemplate(tplCount++, false); continue; }
    if (c === "{") { braceDepth++; prev = c; i++; continue; }
    if (c === "}") {
      if (braceDepth === 0 && tplStack.length) { const t = tplStack.pop()!; braceDepth = t.depth; i++; readTemplate(t.id, true); continue; }
      braceDepth--; prev = c; i++; continue;
    }
    if (c === "/") {
      if (/[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || prev === "" || prev === "return") { // a regex literal: not text
        i++; let inCls = false;
        while (i < n && src[i] !== "\n") { const d = src[i]!; if (d === "\\") { i += 2; continue; } if (d === "[") inCls = true; else if (d === "]") inCls = false; else if (d === "/" && !inCls) break; i++; }
        i++; while (i < n && /[a-z]/.test(src[i]!)) i++; prev = "/r"; continue;
      }
      prev = c; i++; continue;
    }
    if (/\s/.test(c)) { i++; continue; }
    if (/[A-Za-z_$]/.test(c)) { let w = ""; while (i < n && /[A-Za-z0-9_$]/.test(src[i]!)) { w += src[i]; i++; } prev = ["return", "typeof", "case", "in", "of"].includes(w) ? "return" : "a"; continue; }
    prev = c; i++;
  }
  return out;
}

const SQL = /\b(FROM|INTO|UPDATE|JOIN|TABLE|WHERE|SELECT|DELETE|PRAGMA|CREATE|ALTER)\b/;
/** The one sentence the owner approved with "We" in it (billing data kept for audit and tax); it is the only one in these files. */
const APPROVED = ["We keep billing data for audit and tax reasons."];
/** Text a person can read: tags are cut down to the values people see (aria-label, title, placeholder, alt); JSON action examples for the AI helper are machine text. */
export function visible(text: string): string {
  let t = text;
  for (const a of APPROVED) t = t.split(a).join(" ");
  t = t.replace(/\{\s*action:[^}]*\}/g, " ").replace(/\bdo=erase\b/g, " ");
  return t.replace(/<[^<>]*>?/g, (tag) => [...tag.matchAll(/\b(?:aria-label|title|placeholder|alt)=("[^"]*"|'[^']*')/g)].map((m) => m[1]!.slice(1, -1)).join(" ") + " ");
}

export const RULES: [string, RegExp][] = [
  ["we/our/us", /\b(?:We|we|Our|our|Ours|ours|Us|us)\b|\b[Ww]e['’](?:ll|ve|re|d)\b/],
  ["erase", /\b[Ee]ras(?:e|ed|es|ing|ure|ures)\b/],
  ["engagement", /\b[Ee]ngag(?:e|ed|es|ing|ement|ements)\b/],
  ["players", /\b[Pp]layers?\b/],
  ["100,000", /100,000/],
  ["Rs and a number", /\bRs\.?\s?\d/],
  ["Rs before a built number", /\bRs\.?\s$/], // "Rs " + n and `Rs ${n}`: the amount is put together by code, so no digit is visible in the literal (audit of PR 49)
  ["free wording", /\b[Ff]ree (?:demo|game|draft|AI|text|place|again|trial|of charge)|\bStart free\b|\b(?:are|is) free\b|\bfor free\b|\bAbsolutely free\b|\bfree to (?:build|publish)\b|\bat no cost\b|\((?:free)[,)]|, free,|\bpublish(?:ing)?(?: it| my game)?(?:,| \() ?free\b|\b(?:it|game|them|publish) free\b|\bfree (?:plan|boosters|\d)|\bFree, included/],
];

export type Hit = { line: number; rule: string; near: string };
/** Banned words in the customer text of one source file. */
/** A one-word label that is itself a banned word, such as "Players" or "Engagement": the main scan skips single words (identifiers), but these exact capitalised labels are never identifiers. */
const SINGLE = /^(?:Players?|Engagements?|Erase[ds]?|Erasing|Erasure)$/;
export function scan(src: string): Hit[] {
  const hits: Hit[] = [];
  src = src.replace(/(["'])\s*\+\s*\1/g, ""); // "W" + "e could not" is read as one string: a banned word cannot hide by being cut in two
  for (const l of literals(src)) {
    const one = l.text.trim();
    if (SINGLE.test(one)) { hits.push({ line: l.line, rule: /^Play/.test(one) ? "players" : /^Engag/.test(one) ? "engagement" : "erase", near: one }); continue; }
    if (!/\s/.test(l.text) || SQL.test(l.text)) continue;
    const t = visible(l.text);
    for (const [rule, re] of RULES) { const m = re.exec(t); if (m) hits.push({ line: l.line, rule, near: t.slice(Math.max(0, m.index - 25), m.index + 35).replace(/\s+/g, " ").trim() }); }
  }
  return hits;
}

// (apps/edge/src/console-bridge is a byte-for-byte copy of the console, pinned by hash in console-bridge.test.ts: not scanned here)
const dirs = ["apps/web/public", "apps/web/public/pack", "apps/web/public/lang", "apps/edge/src", "packages/beacon/src", "packages/billing/src", "packages/shared/src", "packages/engine/src"];
const files: string[] = [];
for (const d of dirs) {
  let names: string[] = []; try { names = readdirSync(join(ROOT, d)); } catch { continue; }
  for (const n of names) { const p = join(ROOT, d, n); if (/\.(?:js|ts)$/.test(n) && !/\.test\./.test(n) && statSync(p).isFile()) files.push(p); }
}

files.push(join(ROOT, "apps/edge/src/consent-text.json")); // the JSON the worker serves as text: its strings are customer text too
describe("customer text built by scripts and by the worker follows the wording rules", () => {
  test("the scanned files exist", () => { expect(files.length).toBeGreaterThan(100); });
  test("the scan reads real text and finds real banned words (it is not blind)", () => {
    expect(scan('const a = "We could not load it.";\nconst b = "This is fine";').map((h) => [h.line, h.rule])).toEqual([[1, "we/our/us"]]);
    expect(scan("const a = `Your <b>${n}</b> players ${x} erased it`;").map((h) => h.rule).sort()).toEqual(["erase", "players"]);
    expect(scan('x("Players join up to 100,000 here"); y("Pay Rs 500 now");').map((h) => h.rule).sort()).toEqual(["100,000", "Rs and a number", "players"]);
    expect(scan('x("A free demo for you"); y("Free up to 10 people"); z("an engagement");').map((h) => h.rule)).toEqual(["free wording", "engagement"]);
    // not text: comments, SQL, ids and values nobody reads, the approved billing sentence, a plain identifier
    expect(scan('// We erase it\n/* our players */ const a = 1; const k = "erase"; const q = "DELETE FROM x WHERE we = 1"; const h = \'<button id="erase" class="our">Delete</button>\'; const b = "We keep billing data for audit and tax reasons."; const c = "{action: erase, note}";')).toEqual([]);
    expect(scan('const s = "<input aria-label=\'Your players\'>";').map((h) => h.rule)).toEqual(["players"]);
    // the gaps the audit of PR 49 planted (each was NOT caught before): a one-word label, a word cut in two, an amount put together by code, a template amount
    expect(scan('t(["Players", String(n)]);').map((h) => h.rule)).toEqual(["players"]);
    expect(scan('t({label: "Engagement"});').map((h) => h.rule)).toEqual(["engagement"]);
    expect(scan('x("W" + "e could not load it");').map((h) => h.rule)).toEqual(["we/our/us"]);
    expect(scan('x("Pay Rs " + n); y(`Pay Rs ${1 + 1} now`);').map((h) => h.rule)).toEqual(["Rs before a built number", "Rs before a built number"]);
    expect(scan('const players = 1; const engagement = {}; const k = "players";').map((h) => h.rule)).toEqual([]);
  });
  for (const f of files) {
    const rel = relative(ROOT, f).replace(/\\/g, "/");
    test(rel, () => {
      const hits = scan(readFileSync(f, "utf8")).map((h) => `${rel}:${h.line} [${h.rule}] ...${h.near}...`);
      expect(hits).toEqual([]);
    });
  }
  // the legal fragments the (disabled) page generator reads: text in HTML, plus the generator's own string lists
  const fragDir = join(ROOT, "tools", "legal");
  const frags = readdirSync(fragDir).filter((n) => n.endsWith(".frag.html")).map((n) => join(fragDir, n));
  test("the legal fragments exist", () => { expect(frags.length).toBeGreaterThanOrEqual(4); });
  for (const f of [...frags, join(ROOT, "tools", "make-legal-pages.mjs")]) {
    const rel = relative(ROOT, f).replace(/\\/g, "/");
    test(rel, () => {
      const src = readFileSync(f, "utf8");
      const hits = f.endsWith(".html")
        ? src.split("\n").flatMap((ln, i) => { const t = visible(ln); return RULES.map(([rule, re]) => [rule, re.exec(t)] as const).filter(([, m]) => m).map(([rule, m]) => `${rel}:${i + 1} [${rule}] ...${t.slice(Math.max(0, m!.index - 25), m!.index + 35)}...`); })
        : scan(src).map((h) => `${rel}:${h.line} [${h.rule}] ...${h.near}...`);
      expect(hits).toEqual([]);
    });
  }
});
