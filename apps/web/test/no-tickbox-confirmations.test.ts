// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.18, change CHG-CORP-20261223-TICKBOX. Date 23 Dec 2026.
// Purpose: the guard for the owner rule "No tick boxes or agree buttons anywhere; only a Terms link" (tracker rows REG-S0299, REG-S0482).
// Owner decision A of 23 Dec 2026: the rule covers the CONFIRMATION boxes of the Housie console and join flows. Each one became a plain line,
// and where the person must acknowledge before going on, ONE button labelled "Continue". Nothing the server accepts or records changed.
//
// What this file scans: every .js and .html file the game site ships from apps/web/public (vendor/ excluded: a third-party PDF reader).
// Comments are dropped first, so a design note never counts as page text. It checks three things:
//   1. a tick-box control (type="checkbox", .type = "checkbox", setAttribute("type","checkbox")) is only allowed for a CHOICE (pick people,
//      pick prizes, "Prize given"), each listed below by its marker. A new tick box, or one used to confirm, fails here.
//   2. agree wording ("I agree", "I understand", "I confirm", "I accept", "Understood", "Accept") is only allowed in the documented allow-list:
//      the payment consent (K3) and, pending an owner decision, the consent sentences the server keeps as proof (never shown on screen).
//   3. no screen asks anyone to tick a box ("tick the box", "tick both boxes", "Tick the boxes", "the tick box"); the help guide's m: keys are
//      the server's own error texts (matched word for word) and are skipped.
// FALSIFIED BY: putting back any confirmation tick box (start, end, delete everyone, check-in, pause, cancel), an "Understood:" or
// "I understand" line, an "Accept ..." button, or a "Tick the box" instruction. This file failed on 7c936a3f (base) and passes after.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const PUB = join(import.meta.dir, "../public");
const pub = (f: string) => readFileSync(join(PUB, f), "utf8").replace(/\r\n/g, "\n");

/** Every shipped .js / .html file under apps/web/public, sub-folders included (pack/, lang/), except the vendor PDF reader. */
const productFiles = (): string[] => {
  const out: string[] = [];
  const walk = (d: string) => { for (const n of readdirSync(join(PUB, d))) { const p = d ? `${d}/${n}` : n; if (p === "vendor") continue; statSync(join(PUB, p)).isDirectory() ? walk(p) : /\.(js|mjs|html)$/.test(n) && out.push(p); } };
  walk(""); return out.sort();
};

/** The source with comments blanked out (line numbers kept). A block comment or a line comment counts only when it starts the line or follows a space or ; { } ( ) , so "https://" and "image/*" are left alone. */
const stripComments = (src: string) => src
  .replace(/(^|[\s;{}(),])\/\*[\s\S]*?\*\//g, (m, pre: string) => pre + m.slice(pre.length).replace(/[^\n]/g, " "))
  .replace(/(^|[\s;{}(),])\/\/[^\n]*/g, (m, pre: string) => pre + " ".repeat(m.length - pre.length))
  .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "));
const lines = (f: string) => stripComments(pub(f)).split("\n");

// 1. The tick boxes that stay are CHOICES, not confirmations (owner question in the results file: keep them, or make them toggle buttons).
//    Each entry: the file and a marker that appears on the same line as the control.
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
  ["zc-flow-tambola.js", "data-bumper-n", "how many Super Bumper House prizes"],
  ["pack/zc-flow.js", '"zf-tick-" + key', "which prizes the game has (console pack)"],
  ["pack/zc-flow.js", 'id: "zf-shared"', "the game link was shared (a to-do list item)"],
  ["pack/zc-flow.js", '" Prize handed over"', "Prize handed over"],
  ["pack/runbar.js", '" Prize given"', "Prize given (run bar)"],
];
const CHECKBOX = /type\s*[=:]\s*\\?["']checkbox\\?["']|\.type\s*=\s*["']checkbox["']|setAttribute\(\s*["']type["']\s*,\s*["']checkbox["']\s*\)/;

// 2. Agree wording. PAYMENT: the payment consent (K3) is the only sentence on screen that says "I agree"; it is not changed (owner rule).
//    RECORDED: the other consent sentences are the server's proof text (apps/edge/src/consent-text.json); they are never drawn on screen
//    (test below) and changing them would change what is recorded, so they wait for the owner (OWNER-DECISION in the results file).
const AGREE = /\bI (agree|understand|confirm|accept)\b|\bUnderstood\b|\bAccept\b/;
const PAYMENT_CONSENT: [file: string, marker: string][] = [["consent.js", 'K3: { A: "I agree to the Terms and the Refund Policy. I understand there is no refund except as the Terms say; my payment stays as credit." },']];
const RECORDED_NOT_SHOWN: [file: string, marker: string][] = [
  ["consent.js", 'A: "I have read and agree to the Terms & Conditions, the Privacy Policy and the Refund Policy.",'],
  ["consent.js", 'B: "I confirm: participants pay nothing to play.'],
  ["consent.js", 'K2: { A: "I have read and agree to the Terms & Conditions and the Privacy Policy." },'],
  ["consent.js", 'A: "I agree that my name and mobile number are used for this game only'],
];

// 3. Asking for a tick.
const TICK_ASK = /\b[Tt]ick (the|both|a) box(es)?\b|\bTick the boxes\b|\bthe tick box\b|\bticking first\b|\btick both\b/;
/** guide.js: the m: [...] keys are the server's error texts, matched word for word; only what the guide SHOWS is checked. */
const shown = (f: string, l: string) => (f === "guide.js" ? l.replace(/\{ m: \[[^\]]*\]/g, "{ m: []") : l);

describe("REG-S0299: no confirmation tick boxes and no agree buttons in the game site (owner decision A, 23 Dec 2026)", () => {
  const files = productFiles();
  test("the scan sees the whole site (the pages, the console, the join page, the pack)", () => {
    expect(files.length).toBeGreaterThan(80);
    for (const f of ["console.js", "zc.js", "z.js", "guide.js", "board.js", "site.js", "consent.js", "pack/zc-flow.js", "pack/runbar.js", "index.html"]) expect([f, files.includes(f)]).toEqual([f, true]);
  });

  test("every tick-box control left is a listed CHOICE; no tick box confirms anything", () => {
    const bad: string[] = [], used = new Set<string>();
    for (const f of files) lines(f).forEach((l, i) => {
      if (!CHECKBOX.test(l)) return;
      const ok = CHOICE_BOXES.find(([cf, m]) => cf === f && l.includes(m));
      if (ok) used.add(ok[0] + " " + ok[1]); else bad.push(`${f}:${i + 1}: ${l.trim().slice(0, 140)}`);
    });
    expect(bad).toEqual([]);
    // the allow-list stays honest: every entry still matches a real control (a stale entry would let a new box in unnoticed)
    expect(CHOICE_BOXES.filter(([f, m]) => !used.has(f + " " + m)).map(([f, m]) => `${f} ${m}`)).toEqual([]);
  });

  test("agree wording appears only in the documented allow-list (the payment consent, and the recorded sentences that are never shown)", () => {
    const allow = [...PAYMENT_CONSENT, ...RECORDED_NOT_SHOWN], bad: string[] = [];
    for (const f of files) lines(f).forEach((l, i) => { if (AGREE.test(l) && !allow.some(([af, m]) => af === f && l.includes(m))) bad.push(`${f}:${i + 1}: ${l.trim().slice(0, 140)}`); });
    expect(bad).toEqual([]);
    for (const [f, m] of allow) expect([f, m, pub(f).includes(m)]).toEqual([f, m, true]);
  });

  test("the recorded sentences are never drawn on screen: the notice shows only the payment sentence (K3) word for word", () => {
    const c = pub("consent.js"), html = c.slice(c.indexOf("C.html = "), c.indexOf("C.ticked = "));
    expect(html.match(/C\.text\.K\d/g)).toEqual(["C.text.K3"]);
    expect(html).toContain('const agreed = kind === "K3" ?');
    // and no other page script reads those sentences
    for (const f of files.filter((x) => x !== "consent.js")) expect([f, /CBConsent\.text/.test(pub(f))]).toEqual([f, false]);
  });

  test("no screen asks anyone to tick a box", () => {
    const bad: string[] = [];
    for (const f of files) lines(f).forEach((l, i) => { if (TICK_ASK.test(shown(f, l))) bad.push(`${f}:${i + 1}: ${l.trim().slice(0, 140)}`); });
    expect(bad).toEqual([]);
  });
});

describe("each confirmation that lost its box keeps its flow and what the server gets", () => {
  test("console Start: one plain line, then ONE Continue button; only after it does Start game now show; the start call is unchanged", () => {
    const c = pub("console.js");
    expect(c).not.toMatch(/data-c="ck[12]"/); expect(c).not.toContain("Everyone I want");
    expect(c).toContain('After the first 60 seconds nobody can join, and nothing can be changed.</p>');
    expect(c).toContain('${ready ? `<button class="btn gold" data-a="start">${ic("play")} Start game now</button>` : `<button class="btn line" data-a="startOk">Continue</button>`}');
    expect(c).toContain("startOk: () => { S.ck1 = S.ck2 = true; paintStage(); },");
    expect(c).toContain('start: async () => { const r = await run(api("POST", `${E()}/start`, {}),');
  });
  test("console End game and Delete everyone: the sheet says it in words, its own button is the one confirmation, the calls are unchanged", () => {
    const c = pub("console.js");
    for (const id of ["endOk", "eaOk"]) expect([id, c.includes(`id="${id}"`)]).toEqual([id, false]);
    expect(c).not.toContain("Tick the box to confirm.");
    expect(c).toContain('body: "This ends the game for everyone. Rewards');
    expect(c).toContain('const go = async () => { closeSheet(); await run(api("POST", `${E()}/end`, {})); await loadConsole(); };');
    expect(c).toContain('You will have to upload people again for your next game. This cannot be undone.", danger: true, yes: "Delete everyone", onYes: go });');
    expect(c).toContain('api("POST", "/api/orgs/me/erase", { type: "all" })');
  });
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
