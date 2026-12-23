// 23 Dec 2026: an independent audit of the game site (apps/web) marked some rules FAIL. Each test below names the tracker row it proves and
// reads the shipped source files directly (no browser, no server), so it is cheap to run. Every test failed on 1c2d10e0 and passes after.
// FALSIFIED BY: putting back any of the old words, the agree tick box, the 40px tap targets, the "3 to 40" code length or the /zc.html create link.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PUB = join(import.meta.dir, "../public");
const pub = (f: string) => readFileSync(join(PUB, f), "utf8").replace(/\r\n/g, "\n");
const NAME = "Corporate Housie (Tambola)";
const ID_LONG = "Employee, Associate, Vendor or Member ID";
/** Code lines only: whole-line comments are dropped and a trailing "// note" is cut, so a design note never counts as page text. */
const codeLines = (src: string) => src.split("\n").map((l, i) => ({ line: i + 1, text: l.replace(/\s\/\/\s.*$/, "") })).filter((x) => !/^\s*(\/\/|\/\*|\*)/.test(x.text));

describe("REG-S0203: the product name is in the title of every page", () => {
  test("every .html page (the console pack included) has a <title> that says Corporate Housie (Tambola)", () => {
    const pages = [...readdirSync(PUB).filter((f) => f.endsWith(".html")), ...readdirSync(join(PUB, "pack")).filter((f) => f.endsWith(".html")).map((f) => "pack/" + f)];
    expect(pages.length).toBeGreaterThan(30);
    const bad = pages.filter((f) => { const m = /<title>([^<]*)<\/title>/i.exec(pub(f)); return !m || !m[1]!.includes(NAME); });
    expect(bad).toEqual([]);
    expect(pub("pack/gamelog.html")).toContain(`<title>Game log | ${NAME}</title>`);
  });
});

describe("REG-S0299, REG-S0642: no agree tick boxes", () => {
  test("no page or script has a tick box whose words say 'agree'", () => {
    const files = readdirSync(PUB).filter((f) => /\.(js|html)$/.test(f)).concat(readdirSync(join(PUB, "pack")).filter((f) => /\.(js|html)$/.test(f)).map((f) => "pack/" + f));
    const bad: string[] = [];
    for (const f of files) for (const m of pub(f).matchAll(/<label[^>]*>\s*<input type="checkbox"[^>]*>([\s\S]{0,200}?)<\/label>/g)) if (/agree/i.test(m[1]!)) bad.push(`${f}: ${m[1]!.slice(0, 60)}`);
    expect(bad).toEqual([]);
  });
  test("the Host / Team Lead link page: a gentle note with a Terms link, and Continue is not held back", () => {
    const c = pub("console.js");
    expect(c).not.toContain('id="roleOk"');
    expect(c).toContain('<button class="btn gold block" id="roleGo">Continue</button>');
    expect(c).toMatch(/id="roleNote">Your name and mobile number are used for this game\.[^<]*By continuing, you agree to the <a href="\/terms\.html">Terms<\/a>/);
  });
  test("the older participant page shows its data note as text; no 'Please tick the box'", () => {
    const p = pub("play.js");
    expect(p).not.toMatch(/type="checkbox" id="\$\{id\}"/);
    expect(p).not.toContain("Please tick the box");
    expect(p).not.toMatch(/I agree|If I win|My name|my organizer/); // the note speaks to the person as "you"
    expect(p).toContain("By joining, your name, mobile number and department are used to run this game.");
  });
  test("the cancel and pause questions (owner decision A, 23 Dec 2026) have no tick box: a plain line, and Continue or Yes is the one confirmation", () => {
    // Was: "Understood: ..." tick boxes that held the button back. Now the same point is a plain line (see no-tickbox-confirmations.test.ts).
    for (const f of ["zc.js", "board.js"]) expect([f, /I understand|Understood/.test(pub(f))]).toEqual([f, false]);
    expect(pub("zc.js")).toContain('<p class="zc-small" id="cancelsure"><b>Cancelling cannot be undone.</b> Press Continue to go to the last confirmation.</p>');
    expect(pub("zc.js")).toContain('id="cancel2">Continue</button>');
    expect(pub("zc.js")).toContain('"No, keep playing", null, "The numbers stop for every participant until you press Resume."');
    expect(pub("board.js")).toContain('"No, keep playing", "The numbers stop for every participant until you press Resume."');
  });
});

describe("REG-S0307, REG-S0453: the prizes line", () => {
  const LINE = "You (the company) give the prizes directly to the winners.";
  test("the home page and the brochure say it in these exact words", () => {
    expect(pub("index.html")).toContain(LINE);
    expect(pub("brochure.html")).toContain(LINE);
    expect(pub("brochure.html")).not.toContain("You give the prizes. The software");
  });
  test("no page claims '100% secure' or 'played by major companies'", () => {
    const bad = readdirSync(PUB).filter((f) => /\.(js|html)$/.test(f)).filter((f) => /100% secure|played by major companies/i.test(pub(f)));
    expect(bad).toEqual([]);
  });
});

describe("REG-S1316, REG-S0449: the ID is always 'Employee, Associate, Vendor or Member ID'", () => {
  test("the join page (z.js) never says 'employee ID' or 'Employee ID' on screen and calls the ID by its full name", () => {
    const z = pub("z.js");
    expect(codeLines(z).filter((x) => /[Ee]mployee ID/.test(x.text)).map((x) => `z.js:${x.line}`)).toEqual([]);
    expect(z).toContain(`const ID_LONG = "${ID_LONG}";`);
    expect(z).toContain('idWord = () => (idKind() === "email" ? "Email ID" : ID_LONG)');
    expect(z).toContain(`"your ${ID_LONG}" : vm === "either" ? "your ${ID_LONG} or your mobile number"`);
    expect(z).not.toContain('"your ID"');
    expect(z).not.toContain('"Wrong ID? Type it again"');
  });
  test("the organizer's choice of ID (zc-flow-tambola.js) offers the full label, never 'Employee ID' alone", () => {
    const t = pub("zc-flow-tambola.js");
    expect(t).toContain(`[["emp", "${ID_LONG}"], ["email", "Email ID"]]`);
    const code = codeLines(t).map((x) => x.text).join("\n");
    expect(code).not.toContain('"Employee ID"');
    expect(code).not.toContain("Which Employee or Email ID?");
  });
  test("the console, the ID list reader, the prize sheet and the help guide use the full label (owner-approved and server texts excepted)", () => {
    const left = (f: string, skip: (l: string) => boolean) => codeLines(pub(f)).filter((x) => /[Ee]mployee ID/.test(x.text) && !skip(x.text)).map((x) => `${f}:${x.line}`);
    // zc.js keeps two: the owner's 20 Nov ID-invite sentence word for word, and the CSV template's header cell (a comma there would split the column)
    expect(left("zc.js", (l) => l.includes("employee ID, associate ID, vendor ID or customer ID") || l.includes('head = idGame() ? "Employee ID"'))).toEqual([]);
    expect(left("idlist.js", () => false)).toEqual([]);
    expect(left("zc-flow-prizes.js", () => false)).toEqual([]);
    // guide.js: the m: keys are the server's own error texts (apps/edge, matched word for word); only what the guide shows is checked
    expect(codeLines(pub("guide.js")).filter((x) => { const k = x.text.indexOf("], k:"); return /\{ m: \[/.test(x.text) && k > 0 && /[Ee]mployee ID/.test(x.text.slice(k)); }).map((x) => x.line)).toEqual([]);
    expect(pub("zc.js")).toContain(`[["id", "${ID_LONG}"], ["both", "${ID_LONG} and mobile number"]]`);
  });
});

describe("REG-S1409: the game code message matches the server's rule", () => {
  test("guide.js says the same length as the server's game code pattern (4 to 40)", () => {
    const w = readFileSync(join(import.meta.dir, "../../edge/src/worker.ts"), "utf8");
    const m = /const ID = \/\^\[A-Za-z0-9_-\]\{(\d+),(\d+)\}\$\//.exec(w);
    expect(m).toBeTruthy();
    const g = pub("guide.js");
    expect(g).toContain(`A game code uses letters, numbers, - and _ only, ${m![1]} to ${m![2]} characters.`);
    expect(g).not.toContain("3 to 40 characters");
  });
});

describe("REG-S0457: 'Create a new game' leads to the console", () => {
  test("the participant page's create button goes to console.corporatetambola.com, not to /zc.html", () => {
    const h = pub("z.html");
    const a = /<a class="mkownbtn" href="([^"]+)" id="mkown">Create a new game as an organizer<\/a>/.exec(h);
    expect(a).toBeTruthy();
    expect(a![1]).toBe("https://console.corporatetambola.com/?from=housie&amp;visit=first&amp;demo=tambola");
  });
});

describe("REG-S0482: tap targets are at least 44 px", () => {
  // Every file the build uploads (pages/build.mjs FILES, plus the console pack): stylesheets, the inline <style> of each page, and sizes set from scripts.
  const ROOT = join(import.meta.dir, "../../..");
  const FILES: string[] = JSON.parse(/const FILES = (\[[^\]]*\])/.exec(readFileSync(join(ROOT, "pages/build.mjs"), "utf8"))![1]!);
  const shipped = FILES.filter((f) => /\.(css|html|js)$/.test(f)).concat(readdirSync(join(PUB, "pack")).filter((f) => /\.(css|js)$/.test(f)).map((f) => "pack/" + f));
  // Not tap targets (display only: number balls, headings, error text, a badge, a list row, a preview ticket cell); each keeps its own size.
  const DISPLAY = new Set([".zlast span", ".zlastn", ".zlastrow .zlastn", ".zc-ball", ".zc-ball.last", ".zsub", ".zckerr", ".lp-facts li", ".sheethead", ".rolepill", ".pk-secure", ".pk-sum-top", ".zf-pvticket div"]);
  const selectorAt = (t: string, i: number) => { const pre = t.slice(0, i); return pre.slice(pre.lastIndexOf("}") + 1, pre.lastIndexOf("{")).replace(/\/\*[\s\S]*?\*\//g, "").trim(); };
  test("no shipped stylesheet, page style or script sets a tap target's min-height or min-width under 44 px", () => {
    expect(shipped.length).toBeGreaterThan(80);
    const bad: string[] = [];
    for (const f of shipped) {
      const t = pub(f);
      for (const m of t.matchAll(/min-(height|width)\s*:\s*(\d+)px/g)) {
        if (Number(m[2]) >= 44) continue;
        if (f.endsWith(".js")) { bad.push(`${f}: ${m[0]}`); continue; } // a size set from a script is always on a button, link or menu here
        const sel = selectorAt(t, m.index!);
        if (DISPLAY.has(sel)) continue;
        const later = new RegExp("(^|[}\\s])" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\{[^}]*min-" + m[1] + ":\\s*4[4-9]px").test(t.slice(m.index!)); // a later rule for the same selector lifts it
        if (!later) bad.push(`${f}: ${sel} ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
  test("the footer links of every page with the site footer, and the language menus set from scripts, are 44 px", () => {
    const pages = shipped.filter((f) => f.endsWith(".html") && pub(f).includes('<footer class="uf"'));
    expect(pages.length).toBeGreaterThanOrEqual(14);
    for (const f of pages) { const h = pub(f); expect([f, /\.uf a\{[^}]*min-height:44px/.test(h)]).toEqual([f, true]); if (h.includes(".ufpay a{")) expect([f, /\.ufpay a\{[^}]*min-height:44px/.test(h)]).toEqual([f, true]); }
    for (const f of ["z.js", "zc.js", "big.js", "board.js"]) expect([f, /o\.style\.cssText = "display:block;width:100%;text-align:left;[^"]*min-height:44px/.test(pub(f))]).toEqual([f, true]);
  });
  test("the round step and help buttons of the console are 44 x 44 at every width", () => {
    const zc = pub("zc.css");
    for (const m of zc.matchAll(/\.zc-(dot|i)\{([^}]*)\}/g)) { const w = /width:(\d+)px/.exec(m[2]!), h = /height:(\d+)px/.exec(m[2]!); if (w) expect([m[0], Number(w[1]) >= 44]).toEqual([m[0], true]); if (h) expect([m[0], Number(h[1]) >= 44]).toEqual([m[0], true]); }
    expect(pub("console.css")).toMatch(/\.ctin a,\.ctin button\.tl\{[^}]*min-height:44px/);
    expect(pub("app.css")).toMatch(/\.rfoot a\{[^}]*min-height:44px/);
  });
  test("display-only number balls stay round (only real tap targets grow to 44 px)", () => {
    const z = pub("z.css"), zc = pub("zc.css");
    expect(z).toMatch(/\.zlastn\{[^}]*min-width:34px;height:34px;border-radius:17px/);
    expect(z).toMatch(/\.zlastrow \.zlastn\{width:34px;height:34px;min-width:34px/);
    expect(z).toMatch(/\.zlast span\{min-width:42px;height:42px\}/);
    expect(zc).toMatch(/\.zc-ball\{[^}]*min-width:34px;height:34px;border-radius:17px/);
    expect(zc).toMatch(/\.zc-ball\.last\{[^}]*min-width:42px;height:42px;border-radius:21px/);
  });
});

describe("REG-S1317: the ID join button asks", () => {
  test("an ID game's join button says 'Ask to join the game' under the heading 'Join the game'", () => {
    const z = pub("z.js");
    expect(z).toContain('<h2>Join the game</h2>');
    expect(z).toContain('"id" && !personal ? "Ask to join the game" : "Get my ticket"');
  });
});
