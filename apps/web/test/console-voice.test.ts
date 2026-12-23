// 20 Nov 2026 (owner rule, CONSOLE voice): the organizer console speaks TO the organizer and Host as "you". Never "I", "my", "me" or "myself" in organizer-facing copy.
// The new screens (zc-flow-*.js, pack/zc-flow.js) must have none. The previous screens (zc.js) still carry old wording: that number may only go down (a ratchet), and
// the lines the owner approved in the ID-invite build must stay clean. See docs/CONSOLE_VOICE.md.
// FALSIFIED BY: voice-i-in-new-screens, voice-my-in-new-screens, voice-old-screens-grow
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const pub = (f: string) => readFileSync(join(import.meta.dir, "../public", f), "utf8").replace(/\r\n/g, "\n");
/** The text of every "double-quoted", 'single-quoted' and `template` string in a file (comment-only lines are skipped). */
function strings(src: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  src.split("\n").forEach((ln, i) => {
    const t = ln.trim(); if (t.startsWith("//") || t.startsWith("/*") || t.startsWith("*")) return;
    const code = ln.replace(/\s\/\/ .*$/, "").replace(/h\[0\] === "[^"]*"/g, ""); // a lookup key is compared, never shown
    for (const m of code.matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) out.push({ line: i + 1, text: m[1] ?? m[2] ?? "" });
  });
  return out;
}
const FIRST = /(^|[\s>(“"'])(I|I'm|I'll|I've|I'd|my|My|me|Me|myself|mine)($|[\s.,?!:;)<"'”’])/;
// the one approved label with "my": the button to the console (CHANGELOG 1.17.4, B2 and C1); only the exact label, as a whole string or a whole link text
const LABEL = /^Open my console$|>Open my console<\/a>/g;
const html = (s: string) => s.replace(LABEL, " ").replace(/<[^>]*>/g, " ").replace(/\$\{[^}]*\}/g, " ");
const hits = (f: string) => strings(pub(f)).filter((s) => !/^[a-z_.\-/#:[\]=\s]*$/.test(s.text) && FIRST.test(html(s.text)));

describe("console voice: you, never I", () => {
  for (const f of ["zc-flow-game.js", "zc-flow-prizes.js", "zc-flow-roles.js", "zc-flow-tambola.js", "pack/zc-flow.js"]) {
    test(`${f}: organizer-facing text has no I, my, me or myself`, () => {
      expect(hits(f).map((h) => `${f}:${h.line} ${h.text.slice(0, 80)}`)).toEqual([]);
    });
  }
  test("the previous screens (zc.js): the count of first-person strings only goes down", () => {
    const n = hits("zc.js").length;
    console.log("zc.js first-person strings still to rewrite:", n);
    expect(n).toBeLessThanOrEqual(BASELINE_ZC);
  });
  test("the approved start and call wording is in the console, in 'you' voice", () => {
    for (const f of ["zc.js", "zc-flow-tambola.js"]) {
      const s = pub(f);
      for (const t of ["The game starts by itself", "The game begins at the time you set. You do nothing.", "You start the game", "The game waits for you. Press Start when you are ready.", "Numbers come by themselves", "A new random number appears every 12 seconds.", "You call the numbers", "Press Next whenever you want a new random number."]) expect([f, s.includes(t)]).toEqual([f, true]);
    }
  });
  // 23 Dec 2026 audit (REG-S0209, REG-S0469): the people list, the private board and the move/cancel buttons spoke as "my"; they now say "your".
  test("audit 23 Dec: the people list, the board and the move and cancel buttons say 'your', never 'my'", () => {
    const s = pub("zc.js");
    for (const bad of [">My people<", "My board (only for you)", ">Move my game", ">No, keep my game", 'Open \\"My people\\"', "My people list is not"]) expect(s.includes(bad), bad).toBe(false);
    for (const good of ["<h3>Your people</h3>", "<h3>Your board (only for you)</h3>", ">Move your game", ">No, keep your game"]) expect(s.includes(good), good).toBe(true);
  });
  // 23 Dec 2026 audit, round 2 (REG-S0209): every organizer, Host and guide text of the console speaks as "you". Two kinds of text stay, and are named here:
  // "Use my credit" (the payment pages and the server's payment and credit messages name this button: payment code is off limits) and the guide's m: keys (the server's own error texts, matched word for word, never shown).
  const KEPT = /Use my credit/g;
  const guideShown = (src: string) => src.split("\n").map((l) => { const k = l.indexOf("], k:"); return /\{ m: \[/.test(l) && k > 0 ? l.slice(k) : l; }).join("\n");
  test("audit 23 Dec: no I, my or me left in the console, the guide, the Host board, the Help Desk and the AI-link pages", () => {
    const left: string[] = [];
    for (const f of ["zc.js", "guide.js", "board.js", "helpdesk-accept.js", "ai-link.js", "zc-flow-game.js", "zc-flow-prizes.js", "zc-flow-roles.js", "zc-flow-tambola.js", "pack/zc-flow.js"]) {
      const src = f === "guide.js" ? guideShown(pub(f)) : pub(f);
      for (const h of strings(src).filter((x) => !/^[a-z_.\-/#:[\]=\s]*$/.test(x.text) && FIRST.test(html(x.text).replace(KEPT, " ")))) left.push(`${f}:${h.line} ${h.text.slice(0, 70)}`);
    }
    expect(left).toEqual([]);
    const z = pub("zc.js");
    for (const good of ["Your crowd is a different size", ">Open your board</a>", "Publish your game", "Close your account", "What if someone is let in by mistake?"]) expect(z.includes(good), good).toBe(true);
    expect(pub("guide.js")).toContain('g: { step: 6, label: "Your people" }');
  });
  test("the voice test itself can fail: a string with ' I ' or 'my ' is caught", () => {
    expect(FIRST.test("Pick from my contacts")).toBe(true); expect(FIRST.test("What if I choose Host?")).toBe(true); expect(FIRST.test("You choose each prize")).toBe(false); expect(FIRST.test("Invite people with just an ID")).toBe(false);
  });
});
const BASELINE_ZC = 1; // 20 Nov 2026: 89 when the rule was written; 23 Dec 2026 audit: 82, then 1 ("Use my credit", kept because the payment pages and the server name that button). Lower it whenever strings are rewritten (docs/CONSOLE_VOICE.md lists them)
