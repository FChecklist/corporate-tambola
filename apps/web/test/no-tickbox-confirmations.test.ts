// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.19, change CHG-CORP-20261223-TICKBOX-2 (follows 1.17.18, CHG-CORP-20261223-TICKBOX). Date 23 Dec 2026.
// Purpose: the guard for the owner rule "No tick boxes or agree buttons anywhere; only a Terms link" (tracker rows REG-S0299, REG-S0482).
// Owner decision A of 23 Dec 2026: the rule covers the CONFIRMATION boxes of the Housie console and join flows. Each one became a plain line,
// and where the person must acknowledge before going on, ONE button labelled "Continue". Nothing the server accepts or records changed.
//
// What this file scans: every .js and .html file the game site ships from apps/web/public (vendor/ excluded: a third-party PDF reader).
// Comments are dropped first, so a design note never counts as page text. In plain words, it checks:
//   1. TICK BOXES. Every tick-box control (type="checkbox" quoted or not, type: "checkbox", .type = "checkbox", setAttribute("type", "checkbox"),
//      role="checkbox" or role="switch") must be one of the 15 listed CHOICES. The allow-list is per CONTROL, not per line: the marker must sit
//      inside that control's own tag or object, each control must carry exactly one marker, and each marker must name exactly one control. Any
//      other use of the word "checkbox" (for example a type set through a variable) fails unless it only READS a type (a comparison or a selector).
//   2. AGREE WORDING. "I agree / I understand / I confirm / I accept / I acknowledge / I have read", "you agree", "agree to", "Understood", and a
//      button or label that starts with Accept, Agree or Allow (any letter case) appear only inside the exact allowed sentences listed below.
//   3. TICK WORDING. No text shown to a person says "tick", "ticked", "unticked" or "tick box", except the exact listed sentences that describe a
//      listed CHOICE box (or are proven never drawn). "Ticket" is a different word and is not matched. The help guide's m: keys are the server's
//      own error texts (matched word for word) and are skipped.
//   4. BEHAVIOUR. The console's Start, End game and Delete everyone run in the simulated browser (happy-dom): the plain line is there, there is no
//      tick box, and nothing is sent to the server until the person presses the one confirming button.
// FALSIFIED BY: putting back any confirmation tick box (also on a long line next to an allowed one), an "Understood:" or "I understand" line, an
// "Accept ..." button, a "Tick the boxes" instruction, or an End game / Delete everyone that sends before its own button is pressed.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { newWorld, openPage, type Page } from "./harness";

setDefaultTimeout(30_000);
const PUB = join(import.meta.dir, "../public");
const pub = (f: string) => readFileSync(join(PUB, f), "utf8").replace(/\r\n/g, "\n");

/** Every shipped .js / .html file under apps/web/public, sub-folders included (pack/, lang/), except the vendor PDF reader. */
const productFiles = (): string[] => {
  const out: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(join(PUB, d))) { const p = d ? `${d}/${n}` : n; if (p === "vendor") continue; statSync(join(PUB, p)).isDirectory() ? walk(p) : /\.(js|mjs|html)$/.test(n) && out.push(p); } };
  walk(""); return out.sort();
};

/** The source with comments blanked out (positions kept). A block comment or a line comment counts only when it starts the line or follows a space or ; { } ( ) , so "https://" and "image/*" are left alone. */
const stripComments = (src: string) => src
  .replace(/(^|[\s;{}(),])\/\*[\s\S]*?\*\//g, (m, pre: string) => pre + m.slice(pre.length).replace(/[^\n]/g, " "))
  .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, (m, pre: string) => pre + " ".repeat(m.length - pre.length))
  .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "));
const code = (f: string) => stripComments(pub(f));
const lineAt = (src: string, at: number) => src.slice(0, at).split("\n").length;

/** The texts in a script: the contents of its "..." '...' and `...` strings (the ${...} parts of a template are code, and their own strings are
 *  read too). A small reader, enough for these hand-written files: it knows regular expressions so a quote inside /.../ is not a string. */
type Str = { text: string; at: number };
const REGEX_BEFORE = new Set("(,=:[!&|?{};+-*%<>~^".split(""));
function stringsOf(src: string, base = 0): Str[] {
  const out: Str[] = [], stack: { k: "code" | "tpl"; depth: number }[] = [{ k: "code", depth: 0 }];
  let i = 0, buf = "", bufAt = 0;
  while (i < src.length) {
    const top = stack[stack.length - 1]!, c = src[i]!;
    if (top.k === "tpl") {
      if (c === "\\") { buf += src.slice(i, i + 2); i += 2; continue; }
      if (c === "`") { out.push({ text: buf, at: base + bufAt }); buf = ""; stack.pop(); i++; continue; }
      if (c === "$" && src[i + 1] === "{") { out.push({ text: buf, at: base + bufAt }); buf = ""; stack.push({ k: "code", depth: 0 }); i += 2; continue; }
      buf += c; i++; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1, s = "";
      while (j < src.length && src[j] !== c && src[j] !== "\n") { if (src[j] === "\\") { s += src.slice(j, j + 2); j += 2; } else { s += src[j]; j++; } }
      out.push({ text: s, at: base + i + 1 }); i = j + 1; continue;
    }
    if (c === "`") { stack.push({ k: "tpl", depth: 0 }); buf = ""; bufAt = i + 1; i++; continue; }
    if (c === "{") { top.depth++; i++; continue; }
    if (c === "}") { if (top.depth === 0 && stack.length > 1) { stack.pop(); bufAt = i + 1; i++; continue; } top.depth--; i++; continue; }
    if (c === "/") {
      let p = i - 1; while (p >= 0 && /\s/.test(src[p]!)) p--;
      const pc = p >= 0 ? src[p]! : "", word = /[\w$]/.test(pc) ? (src.slice(0, p + 1).match(/[\w$]+$/) || [""])[0] : "";
      if (p < 0 || REGEX_BEFORE.has(pc) || ["return", "typeof", "case", "in", "of", "void"].includes(word)) {
        let j = i + 1, cls = false;
        while (j < src.length && src[j] !== "\n") { const d = src[j]!; if (d === "\\") { j += 2; continue; } if (d === "[") cls = true; else if (d === "]") cls = false; else if (d === "/" && !cls) break; j++; }
        i = j + 1; continue;
      }
    }
    i++;
  }
  return out;
}
/** What a file can show a person: for a script, its strings; for a page, its text and attributes outside <style>, plus the strings of its scripts.
 *  class, id, for, name and data-* values are blanked (they are names for the code, never read by a person). guide.js: the m: [...] keys are the
 *  server's error texts, matched word for word, and are skipped. */
const ATTR = /\b(class|id|for|name|data-[\w-]+)=\\?["'][^"'\\]*\\?["']/g;
function shownTexts(f: string): { src: string; strs: Str[] } {
  let src = code(f);
  if (f === "guide.js") src = src.replace(/\{ m: \[[^\]]*\]/g, (m) => m.replace(/[^\n]/g, " "));
  let strs: Str[];
  if (f.endsWith(".html")) {
    const scripts: Str[] = [];
    let page = src.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/g, (m, inner: string, off: number) => { scripts.push(...stringsOf(inner, off + m.indexOf(inner))); return m.replace(/[^\n]/g, " "); });
    page = page.replace(/<style\b[\s\S]*?<\/style>/g, (m) => m.replace(/[^\n]/g, " "));
    strs = [{ text: page, at: 0 }, ...scripts];
  } else strs = stringsOf(src);
  return { src, strs: strs.map((s) => ({ at: s.at, text: s.text.replace(ATTR, (m) => " ".repeat(m.length)) })) };
}
/** Each match of `re` in the shown texts of `files` that is NOT inside an occurrence of one of the allowed phrases of that same file. */
function unallowed(files: string[], re: RegExp, allow: { file: string; phrase: string }[], used: Set<string>): string[] {
  const bad: string[] = [];
  for (const f of files) {
    const { src, strs } = shownTexts(f), mine = allow.filter((a) => a.file === f);
    for (const s of strs) for (const m of s.text.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
      const at = m.index!, ok = mine.find((a) => { for (let k = s.text.indexOf(a.phrase); k >= 0; k = s.text.indexOf(a.phrase, k + 1)) if (k <= at && at + m[0].length <= k + a.phrase.length) return true; return false; });
      if (ok) used.add(ok.file + " " + ok.phrase); else bad.push(`${f}:${lineAt(src, s.at + at)}: ${s.text.slice(Math.max(0, at - 60), at + 70).replace(/\s+/g, " ").trim()}`);
    }
  }
  return bad;
}

// ---------------------------------------------------------------------------------------------------------------------------- 1. tick boxes
// The tick boxes that stay are CHOICES, not confirmations (owner answer A: keep them). Each entry: the file and a marker that sits INSIDE the
// control's own tag or object (never only on the same line), so a second box written next to an allowed one is still caught.
const CHOICE_BOXES: [file: string, marker: string, what: string][] = [
  ["console.js", 'data-c="sel"', "pick people on the list (bulk actions)"],
  ["console.js", 'data-c="wselAll"', "pick everyone in the waiting room"],
  ["console.js", 'data-c="wsel"', "pick one person in the waiting room"],
  ["console.js", 'data-c="rvTick"', "which groups to reuse from an old game"],
  ["zc.js", 'data-hc="${k}" ${h.on', "which prizes the game has (setup step 3)"],
  ["zc.js", 'id="qk-h-${k}" data-hc=', "which prizes the game has (quick setup)"],
  ["zc.js", "data-rehpick=", "which guests join a rehearsal"],
  ["zc.js", 'id="clonepeople"', "bring the people list into a copied game"],
  ["zc.js", "data-given=", "Prize given (the Organizer marks a hand-over)"],
  ["zc.js", 'id="shield"', "hide guest names and numbers from an AI helper"],
  ["zc-flow-tambola.js", '"data-bumper-n"', "how many Super Bumper House prizes"],
  ["pack/zc-flow.js", '"zf-tick-" + key', "which prizes the game has (console pack)"],
  ["pack/zc-flow.js", 'id: "zf-shared"', "the game link was shared (a to-do list item)"],
  ["pack/zc-flow.js", "handOver(p, e.target.checked)", "Prize handed over"],
  ["pack/runbar.js", "game.givePrize(p.id, cb.checked)", "Prize given (run bar)"],
];
// The ways a page can make a tick box. The unquoted form is not matched inside a CSS selector ("input[type=checkbox]"), which only reads.
const CONTROL = /(?<![\[\w-])type\s*=\s*\\?["']?checkbox\b\\?["']?|\btype\s*:\s*["']checkbox["']|\.type\s*=\s*["']checkbox["']|setAttribute\(\s*["']type["']\s*,\s*["']checkbox["']\s*\)|\brole\s*[=:]\s*\\?["'](checkbox|switch)\\?["']|setAttribute\(\s*["']role["']\s*,\s*["'](checkbox|switch)["']\s*\)/g;
// Uses of the word that only READ what a control is (they cannot draw a box): a comparison, a CSS selector, and the console's "is the person typing?" list.
const READS_ONLY = [/[!=]==?\s*["']checkbox["']/g, /\[type=["']?checkbox["']?\]/g, /!\["checkbox", "radio", "button", "file"\]\.includes\(a\.type\)/g];

/** The source of ONE control around a CONTROL match: the <input ...> tag, the { ... } object, or for `x.type = "checkbox"` the statements up to its change handler. */
function controlSpan(src: string, at: number, len: number): [number, number] {
  const m = src.slice(at, at + len);
  if (/^\.type/.test(m)) { // x.type = "checkbox": from "x = ...createElement" to the end of x.addEventListener(...)
    const v = (src.slice(0, at).match(/([\w$]+)$/) || ["", ""])[1]!;
    const start = Math.max(0, src.lastIndexOf(`${v} = `, at)), h = src.indexOf(`${v}.addEventListener(`, at);
    if (h < 0 || h - at > 400) return [start, src.indexOf(";", at) + 1];
    let d = 0, j = src.indexOf("(", h);
    for (; j < src.length; j++) { if (src[j] === "(") d++; else if (src[j] === ")" && --d === 0) break; }
    return [start, j + 1];
  }
  if (/^type\s*:/.test(m) || /^role\s*:/.test(m)) { // an object literal { type: "checkbox", ... }
    let d = 0, s = at; for (; s >= 0; s--) { if (src[s] === "}") d++; else if (src[s] === "{" && d-- === 0) break; }
    d = 0; let e = s; for (; e < src.length; e++) { if (src[e] === "{") d++; else if (src[e] === "}" && --d === 0) break; }
    return [s, e + 1];
  }
  if (/^setAttribute/.test(m)) return [Math.max(0, src.lastIndexOf("\n", at)), src.indexOf("\n", at)];
  // an HTML tag: from its "<" to its ">" (a ${...} inside the tag may hold ">" and "=>", so it is skipped as a whole)
  const s = src.lastIndexOf("<", at);
  let d = 0, e = at;
  for (; e < src.length; e++) { if (src[e] === "$" && src[e + 1] === "{") { d++; e++; } else if (src[e] === "}" && d > 0) d--; else if (src[e] === ">" && d === 0) break; }
  return [s, e + 1];
}
type Control = { file: string; line: number; span: string; markers: string[] };
function controls(files: string[], read: (f: string) => string = code): { found: Control[]; stray: string[] } {
  const found: Control[] = [], stray: string[] = [];
  for (const f of files) {
    const src = read(f), covered: [number, number][] = [];
    for (const m of src.matchAll(CONTROL)) {
      const [s, e] = controlSpan(src, m.index!, m[0].length), span = src.slice(s, e);
      covered.push([s, e]);
      found.push({ file: f, line: lineAt(src, m.index!), span, markers: CHOICE_BOXES.filter(([cf, mk]) => cf === f && span.includes(mk)).map(([, mk]) => mk) });
    }
    for (const re of READS_ONLY) for (const m of src.matchAll(re)) covered.push([m.index!, m.index! + m[0].length]);
    for (const m of src.matchAll(/checkbox|\bswitch\b(?=\\?["'])/gi)) {
      if (m[0].toLowerCase() === "switch" && !/role\s*[=:]\s*\\?["']$|["']role["']\s*,\s*["']$/.test(src.slice(Math.max(0, m.index! - 12), m.index!))) continue; // "switch" is only a box as a role
      if (!covered.some(([s, e]) => s <= m.index! && m.index! < e)) stray.push(`${f}:${lineAt(src, m.index!)}: ${src.slice(Math.max(0, m.index! - 70), m.index! + 50).replace(/\s+/g, " ").trim()}`);
    }
  }
  return { found, stray };
}

// ---------------------------------------------------------------------------------------------------------------------------- 2. agree wording
// PAYMENT: the payment consent (K3) is the only sentence on screen that says "I agree"; it is not changed (owner rule).
// RECORDED: the other consent sentences are the server's proof text (apps/edge/src/consent-text.json); they are never drawn on screen (test
//   below) and changing them would change what is recorded, so they stay (owner answer A, 23 Dec 2026).
// NOTICE: the one Terms line ("By continuing, you agree to the Terms ...") is the owner's own rule ("only a Terms link").
// HELP DESK: the Help Desk permission page's "By tapping Allow you agree" line and its Allow button stay (owner answer A, 23 Dec 2026).
// The last two parts catch a button labelled Accept / Agree / Allow (any case), also when the label follows a ${...} inside the tag, and a
// text that starts with one of those words with a capital (a label built in code, for example el("button", { text: "Accept" })).
const AGREE = /\bI (agree|understand|confirm|accept|acknowledge)\b|\bI have read\b|\byou agree\b|\bagree to\b|\bunderstood\b|(?<=<button\b[^>]*>\s*|^>\s*)(accept|agree|allow)\b/gi;
const AGREE_LABEL = /^\s*(Accept|Agree|Allow)\b/g;
const PAYMENT_CONSENT = [{ file: "consent.js", phrase: "I agree to the Terms and the Refund Policy. I understand there is no refund except as the Terms say; my payment stays as credit." }];
const RECORDED_NOT_SHOWN = [
  { file: "consent.js", phrase: "I have read and agree to the Terms & Conditions, the Privacy Policy and the Refund Policy." },
  { file: "consent.js", phrase: "I confirm: participants pay nothing to play." },
  { file: "consent.js", phrase: "I have read and agree to the Terms & Conditions and the Privacy Policy." },
  { file: "consent.js", phrase: "I agree that my name and mobile number are used for this game only" },
];
const NOTICE = [
  { file: "consent.js", phrase: "By continuing, you agree to the Terms and Conditions, Privacy and Data, and Game rules." },
  { file: "consent.js", phrase: "By continuing, you agree to the <a href=" },
  { file: "console.js", phrase: 'By continuing, you agree to the <a href="/terms.html">Terms</a>.' },
];
const HELP_DESK_KEPT = [
  { file: "helpdesk-accept.js", phrase: "By tapping Allow you agree to the five points above." },
  { file: "helpdesk-accept.js", phrase: "Allow</button>" },
];

// ---------------------------------------------------------------------------------------------------------------------------- 3. tick wording
// "tick" as a word (tick, ticks, ticked, ticking, untick, unticked), never "ticket" and never a CSS name such as "zf-tick".
const TICK_WORD = /(?<![-\w.$])(un)?tick(s|ed|ing)?(?![-\w(])/gi;
// Each allowed sentence says what it is about: a listed CHOICE box (by its marker), the multi-choice guest buttons, marking numbers on a ticket
// (the game itself), or text that is proven never drawn (the old "Only your employees" box; its setting now comes from "Who is this game for?").
type TickOk = { file: string; phrase: string; about: string };
const TICK_OK: TickOk[] = [
  { file: "console.js", phrase: "Tick people, then choose what to do with them.", about: 'box:data-c="sel"' },
  { file: "console.js", phrase: "Raise your limit or untick a group.", about: 'box:data-c="rvTick"' },
  { file: "zc.js", phrase: "Tick the prizes. Pick what each one is.", about: 'box:data-hc="${k}" ${h.on' },
  { file: "zc.js", phrase: "Tick the prizes. Each one says how to win.", about: 'box:data-hc="${k}" ${h.on' },
  { file: "zc.js", phrase: "Tick the prizes you will give. Pick what each one is.", about: 'box:data-hc="${k}" ${h.on' },
  { file: "zc.js", phrase: "Tick at least one prize.", about: 'box:data-hc="${k}" ${h.on' },
  { file: "zc.js", phrase: "Tick the guests you want in this rehearsal.", about: "box:data-rehpick=" },
  { file: "zc.js", phrase: 'Tick \\"Prize given\\" when you hand the prize over', about: "box:data-given=" },
  { file: "zc.js", phrase: "Tick a prize when you hand it over.", about: "box:data-given=" },
  { file: "zc.js", phrase: "Tick removed.", about: "box:data-given=" },
  { file: "zc.js", phrase: "tick <b>Your AI works in your web browser</b>", about: 'box:id="shield"' },
  { file: "zc.js", phrase: 'Tick at least one kind of guest, or change "Who is this game', about: "chips:cats" },
  { file: "zc.js", phrase: "Tick this for a staff-only game", about: "not-drawn:emp" },
  { file: "zc.js", phrase: "leave it unticked.", about: "not-drawn:emp" },
  { file: "zc.js", phrase: "Leave the box unticked.", about: "not-drawn:emp" },
  { file: "guide.js", phrase: "Tick at least one kind of guest.", about: "chips:cats" },
  { file: "guide.js", phrase: "Tick a prize, for example Full House.", about: 'box:data-hc="${k}" ${h.on' },
  { file: "pack/zc-flow.js", phrase: "Tick at least one prize.", about: 'box:"zf-tick-" + key' },
  { file: "pack/zc-flow.js", phrase: "Tick the prizes you want to give.", about: 'box:"zf-tick-" + key' },
  { file: "organizer-guide.html", phrase: "Tick &ldquo;Prize given&rdquo; in your console.", about: "box:data-given=" },
  { file: "ai-prompt.html", phrase: "tick prizes as given", about: "box:data-given=" },
  { file: "reportgen.js", phrase: "you tick your ticket and claim your prize", about: "ticket" },
  { file: "zgame.js", phrase: "you tick your ticket and claim your prize", about: "ticket" },
];

describe("REG-S0299: no confirmation tick boxes and no agree buttons in the game site (owner decision A, 23 Dec 2026)", () => {
  const files = productFiles();
  test("the scan sees the whole site (the pages, the console, the join page, the pack)", () => {
    expect(files.length).toBeGreaterThan(80);
    for (const f of ["console.js", "zc.js", "z.js", "guide.js", "board.js", "site.js", "consent.js", "helpdesk-accept.js", "pack/zc-flow.js", "pack/runbar.js", "index.html"]) expect([f, files.includes(f)]).toEqual([f, true]);
  });

  test("the string reader finds the texts of a script (and is not fooled by a quote inside a regular expression)", () => {
    const s = stringsOf('const a = /["\']/g, b = "Tick the box"; c = `x ${f("Accept")} y`;').map((x) => x.text);
    expect(s).toEqual(["Tick the box", "x ", "Accept", " y"]);
  });

  test("every tick-box control is ONE listed CHOICE (marker inside its own tag or object); no other box, no stray 'checkbox'", () => {
    const { found, stray } = controls(files);
    expect(found.filter((c) => c.markers.length !== 1).map((c) => `${c.file}:${c.line}: ${c.span.trim().slice(0, 160)} [markers: ${c.markers.length}]`)).toEqual([]);
    expect(stray).toEqual([]);
    // the allow-list stays honest: 15 controls, and every marker names exactly one of them (a stale or shared marker would let a new box in unnoticed)
    expect(found.length).toBe(CHOICE_BOXES.length);
    for (const [f, mk] of CHOICE_BOXES) expect([f, mk, found.filter((c) => c.file === f && c.markers.includes(mk)).length]).toEqual([f, mk, 1]);
  });

  test("the guard catches a box hidden next to an allowed one, a role switch, and a type set through a variable (self-check on made-up code)", () => {
    const check = (file: string, src: string) => { const r = controls([file], () => src); return { markers: r.found.map((c) => c.markers.length), stray: r.stray.length }; };
    expect(check("console.js", '<input type="checkbox" data-c="sel"> <label><input type="checkbox" id="endOk"> I want to end the game</label>')).toEqual({ markers: [1, 0], stray: 0 });
    expect(check("zc.js", '<input type=checkbox id="x">')).toEqual({ markers: [0], stray: 0 });
    expect(check("zc.js", '<div role="switch" aria-checked="false">')).toEqual({ markers: [0], stray: 0 });
    expect(check("pack/zc-flow.js", 'el("input", { type: "checkbox", id: "zf-shared" }), el("input", { type: "checkbox", id: "zf-agree" })')).toEqual({ markers: [1, 0], stray: 0 });
    expect(check("zc.js", "const T = 'checkbox'; i.type = T;")).toEqual({ markers: [], stray: 1 }); // a type set through a variable
    expect(check("zc.js", 'if (i.type === "checkbox") return; q("input[type=checkbox]");')).toEqual({ markers: [], stray: 0 }); // reading a type is fine
  });

  test("agree wording appears only inside the exact allowed sentences (payment K3, recorded sentences, the Terms line, the kept Help Desk line)", () => {
    const allow = [...PAYMENT_CONSENT, ...RECORDED_NOT_SHOWN, ...NOTICE, ...HELP_DESK_KEPT], used = new Set<string>();
    expect(unallowed(files, AGREE, allow, used)).toEqual([]);
    expect(unallowed(files, AGREE_LABEL, allow, used)).toEqual([]);
    expect(allow.filter((a) => !used.has(a.file + " " + a.phrase)).map((a) => `${a.file}: ${a.phrase}`)).toEqual([]); // no stale entry
  });

  test("the recorded sentences are never drawn on screen: the notice shows only the payment sentence (K3) word for word", () => {
    const c = pub("consent.js"), html = c.slice(c.indexOf("C.html = "), c.indexOf("C.ticked = "));
    expect(html.match(/C\.text\.K\d/g)).toEqual(["C.text.K3"]);
    expect(html).toContain('const agreed = kind === "K3" ?');
    // and no other page script reads those sentences
    for (const f of files.filter((x) => x !== "consent.js")) expect([f, /CBConsent\.text/.test(pub(f))]).toEqual([f, false]);
  });

  test("no text shown to a person says tick, ticked, unticked or tick box, except the exact sentences about a listed CHOICE", () => {
    const used = new Set<string>();
    expect(unallowed(files, TICK_WORD, TICK_OK, used)).toEqual([]);
    expect(TICK_OK.filter((a) => !used.has(a.file + " " + a.phrase)).map((a) => `${a.file}: ${a.phrase}`)).toEqual([]); // no stale entry
    // every allowed sentence is about something real: a listed CHOICE box, the guest-kind buttons (a multi-choice chip group, no box), or a text never drawn
    for (const t of TICK_OK) {
      const [kind, what] = [t.about.split(":")[0], t.about.slice(t.about.indexOf(":") + 1)];
      if (kind === "box") expect([t.phrase, CHOICE_BOXES.some(([, mk]) => mk === what)]).toEqual([t.phrase, true]);
      else if (kind === "chips") expect(code("zc.js")).toContain('grp("cats", "Who can they invite?", cats.map(');
      else if (kind === "not-drawn") { // the "emp" texts: nothing in zc.js draws a question, a hint or an (i) for the path "emp" (it is set from "Who is this game for?")
        const z = code("zc.js");
        expect(z.match(/["'`]emp["'`]/g)).toEqual(['"emp"']); // the one use: `t === "emp"` in the settings handler
        expect(z).toContain('if (t === "inv" || t === "emp" || t === "aud")');
      } else expect(kind).toBe("ticket");
    }
  });

  test("the help for a game link says what a guest does now: one plain note, then the button (no boxes)", () => {
    const zc = pub("zc.js");
    expect(zc).toContain('["What does a person do with it?", "They open it, type their own mobile number (or Employee, Associate, Vendor or Member ID, if you asked for that), read the one-line note and press the button. Their ticket opens."],');
    expect(zc).not.toContain("tick the two boxes");
    // the join page really is a note and one button: the notice is a note (no input), the button is the only control after it
    const z = pub("z.js");
    expect(z).toContain('<li><b>1</b><span>Read the note</span></li>');
    expect(z).toContain('${DEMO ? "" : CBConsent.html("K4")}');
    expect(pub("consent.js")).toContain('return `<div class="cbc" data-cbc="${esc(kind)}" role="note">${agreed}<p class="cbc-note">By continuing, you agree to the');
  });

  test("the help guide no longer asks for a tick under a greyed-out button (no tick box is ever required)", () => {
    const g = pub("guide.js");
    expect(g).not.toContain("tick the agreement");
    expect(g).toContain('if (i.type === "checkbox") return;');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------- 4. behaviour
// console.js runs in happy-dom (the harness of the other page tests). Its server is the old local dev server (apps/server), which starts a
// real network port when loaded, so here the page's fetch is a recorder: GET answers come from the small fixtures below, and every other
// request is written down. A test then checks what was sent, and when.
const CODE = "GAME01";
const ENGAGEMENT = (status: string) => ({
  engagement: { code: CODE, name: "Year-end party", orgName: "Acme", status, startsAt: Date.UTC(2026, 9, 1, 12, 0, 0), callMode: "ai", ticketMode: "single", defaultCountry: "IN", link: "http://localhost/e/" + CODE, cap: 100 },
  counts: { joined: 3, used: 5, limit: 100, waiting: 0, conflicts: 0 },
  rewards: [{ pattern: "full", scope: "ticket", ordinal: 1, name: "Full House", text: "A gift card", winners: [] }],
  breaks: [], people: [], waiting: [], conflicts: [], notValid: [], log: [], moments: [],
  surprise: { rounds: 1, luckyDraws: 0, scratchCards: 0, callSeconds: 12 },
  live: { paused: null, called: 4, current: 17, nextAt: null, status: { round: 1, rounds: 1, prizes: 1, lucky: 0, scratch: 0 } },
});
type Sent = { method: string; path: string; body: unknown };
async function openConsole(o: { hash: string; status?: string; libraryCount?: number }): Promise<{ p: Page; sent: Sent[]; status: { v: string } }> {
  const w = newWorld(), sent: Sent[] = [], status = { v: o.status ?? "open" };
  const answer = (path: string): unknown => {
    if (path === "/api/orgs/me") return { org: "Acme", email: "organizer@example.test", engagements: o.hash ? [{ code: CODE, name: "Year-end party" }] : [] };
    if (path === `/api/e/${CODE}/console`) return ENGAGEMENT(status.v);
    if (path === "/api/orgs/me/dashboard") return { last: null, history: [], library: { count: o.libraryCount ?? 0, soonestExpiry: null }, retentionDays: 365 };
    if (path.startsWith("/api/orgs/me/library")) return { total: 0, rows: [] };
    if (path === "/api/orgs/me/ai-link") return { link: null };
    if (path === `/api/e/${CODE}/report`) return { error: "not yet" };
    return {};
  };
  const p = await openPage(w.world, {
    url: `http://localhost/console${o.hash ? "#" + o.hash : ""}`, html: "console.html", scripts: ["common.js", "console.js"],
    afterLoad: (win: any, f: string) => {
      if (f !== "keep.js") return;
      win.localStorage.setItem("tb_org_token", "test-organizer-token");
      win.WebSocket = class { readyState = 0; onopen: any; onmessage: any; onclose: any; send() {} close() {} };
      win.fetch = async (input: any, init?: any) => {
        const u = new URL(String(input), "http://localhost"), method = (init?.method || "GET").toUpperCase();
        if (method !== "GET") { sent.push({ method, path: u.pathname, body: init?.body ? JSON.parse(init.body) : undefined }); return new Response("{}", { status: 200, headers: { "content-type": "application/json" } }); }
        return new Response(JSON.stringify(answer(u.pathname)), { status: 200, headers: { "content-type": "application/json" } });
      };
    },
  });
  return { p, sent, status };
}
const sheetText = (p: Page) => String(p.$("#sheet")?.textContent ?? "").replace(/\s+/g, " ").trim();
const sheetOpen = (p: Page) => !!p.$("#modal") && !p.$("#modal").classList.contains("hidden");
const settle = () => new Promise((r) => setTimeout(r, 60));

describe("the console confirmations, run in the simulated browser (no tick box; nothing is sent before the one confirming button)", () => {
  let open: Page[] = [];
  afterEach(async () => { for (const p of open) await p.close(); open = []; });

  test("Start: one plain line and ONE Continue button; Continue sends nothing and shows Start game now; only that button starts the game", async () => {
    const { p, sent } = await openConsole({ hash: CODE }); open.push(p);
    await p.waitFor((t) => /Organizer console/.test(t));
    p.click('[data-a="step"][data-v="start"]');
    await p.waitFor((t) => /Start the game/.test(t));
    const st = p.$('[data-sec="start"]');
    expect(st.querySelectorAll("input").length).toBe(0); // no tick box in the Start step
    expect(p.$("#startNote").textContent).toBe("Check that everyone you want has been admitted. After the first 60 seconds nobody can join, and nothing can be changed.");
    expect(st.querySelectorAll('[data-a="start"]').length).toBe(0); // Start game now is not there yet
    expect([...st.querySelectorAll("button")].map((b: any) => b.textContent.trim())).toEqual(["Continue"]);
    p.click('[data-a="startOk"]'); await settle();
    expect(sent).toEqual([]); // Continue only shows the next button
    expect(p.$('[data-a="startOk"]')).toBeNull();
    expect(p.$('[data-a="start"]').textContent.trim()).toBe("Start game now");
    p.click('[data-a="start"]'); await settle();
    expect(sent).toEqual([{ method: "POST", path: `/api/e/${CODE}/start`, body: {} }]);
    expect(p.errors).toEqual([]);
  });

  test("End game: the sheet says it in words with its own red End game button and Keep going; nothing is sent before End game", async () => {
    const { p, sent } = await openConsole({ hash: CODE, status: "started" }); open.push(p);
    await p.waitFor((t) => /You are running the game/.test(t));
    p.click('[data-a="askEnd"]'); await settle();
    expect(sheetOpen(p)).toBe(true);
    expect(sheetText(p)).toContain("End the game now?");
    expect(sheetText(p)).toContain("This ends the game for everyone.");
    expect(p.$("#sheet").querySelectorAll("input").length).toBe(0); // no tick box in the sheet
    const yes = p.$('#sheet [data-a="sheetYes"]');
    expect([yes.textContent.trim(), yes.classList.contains("danger"), yes.disabled]).toEqual(["End game", true, false]);
    expect(p.$('#sheet [data-a="closeSheet"]').textContent.trim()).toBe("Keep going");
    expect(sent).toEqual([]);
    p.click('#sheet [data-a="closeSheet"]'); await settle(); // the way out sends nothing
    expect([sheetOpen(p), sent]).toEqual([false, []]);
    p.click('[data-a="askEnd"]'); await settle();
    p.click('#sheet [data-a="sheetYes"]'); await settle();
    expect(sent).toEqual([{ method: "POST", path: `/api/e/${CODE}/end`, body: {} }]);
    expect(p.errors).toEqual([]);
  });

  test("Delete everyone you have saved: 'This cannot be undone.' in the sheet, its own red Delete everyone button; nothing is sent before it", async () => {
    const { p, sent } = await openConsole({ hash: "", libraryCount: 4 }); open.push(p);
    await p.waitFor((t) => /My saved list/.test(t));
    p.click('[data-a="libEraseAll"]'); await settle();
    expect(sheetOpen(p)).toBe(true);
    expect(sheetText(p)).toContain("Delete everyone you have saved?");
    expect(sheetText(p)).toContain("This cannot be undone.");
    expect(p.$("#sheet").querySelectorAll("input").length).toBe(0); // no tick box in the sheet
    const yes = p.$('#sheet [data-a="sheetYes"]');
    expect([yes.textContent.trim(), yes.classList.contains("danger"), yes.disabled]).toEqual(["Delete everyone", true, false]);
    expect(sent).toEqual([]);
    p.click('#sheet [data-a="closeSheet"]'); await settle();
    expect([sheetOpen(p), sent]).toEqual([false, []]);
    p.click('[data-a="libEraseAll"]'); await settle();
    p.click('#sheet [data-a="sheetYes"]'); await settle();
    expect(sent).toEqual([{ method: "POST", path: "/api/orgs/me/erase", body: { type: "all" } }]);
    expect(p.errors).toEqual([]);
  });
});

describe("each confirmation that lost its box keeps its flow and what the server gets", () => {
  test("check-in: no boxes; one plain line; Submit still sends confirmName and confirmMobile (the server still requires both)", () => {
    const z = pub("z.js"), srv = readFileSync(join(import.meta.dir, "../../edge/src/checkin.ts"), "utf8");
    expect(z).not.toMatch(/id="ckok[nm]"/); expect(z).not.toContain("This name is correct"); expect(z).not.toContain("This mobile number is correct");
    expect(z).toContain('<p class="zsmall zckok" id="ckok">Check that your name and mobile number above are correct. If one is wrong, press Edit and correct it. Pressing Submit confirms both.</p>');
    expect(z).toContain("code: x.code, confirmName: true, confirmMobile: true };");
    expect(srv).toContain("b?.confirmName !== true"); expect(srv).toContain("b?.confirmMobile !== true"); // unchanged server rule
  });
  test("pause (board and console) and cancel: no box; the point is a plain line; cancel step 2 has ONE Continue button; the server still gets confirmations: 3", () => {
    const b = pub("board.js"), zc = pub("zc.js");
    expect(b).not.toContain("bp-tick"); expect(zc).not.toContain("zcsuretick"); expect(zc).not.toContain("cancelagree");
    expect(zc).toContain('id="cancel2">Continue</button>');
    expect(zc).toContain('call("POST", `/api/z/${eid}/cancel`, { confirmations: 3 })');
    expect(b).toContain('press("pause", { pauseForRounds: 600 })');
  });
  test("Co-host role: the button says Continue (never Accept); the K5 notice and what is sent stay the same", () => {
    const zc = pub("zc.js");
    expect(zc).toContain('id="roleacceptgo" data-needs="K5" disabled aria-disabled="true">Continue</button>');
    expect(zc).toContain('Press Continue to take the Co-host role.');
    expect(zc).toContain('await call("POST", "/api/org/role/accept", { consent: CBConsent.payload($app, "K5") });');
  });
});
