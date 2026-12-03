// 1.17.0 (2 Dec 2026): Housie brought to the Corporate Games standard (ops-register pending.csv G-1, G-2, G-3, G-4, G-8, G-9, G-10, B-F2; BOSS-PROMPT section 12 rulings X1-X7).
// Each test below fails on the 1.16.1 files and passes on 1.17.0 (plant-checked: see the 1.17.0 notes in CHANGELOG.md). Static pages only: the organizer and player apps (zc.js, z.js, ...) are not scanned here.
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { trustHtml, llmsTxt } from "../../edge/src/trust-page";

const PUB = join(import.meta.dir, "../public");
const read = (f: string) => readFileSync(join(PUB, f), "utf8");
// the static pages a visitor reads (not the organizer / player apps, which are drawn by script)
const PAGES = ["index", "about", "brochure", "contact", "dpa", "fair", "helpdesk", "legal", "legal-position", "organizer-guide", "partner", "partner-terms", "pricing", "privacy", "refund-policy", "subprocessors", "terms", "trust", "404", "ai-prompt"].map((p) => p + ".html");
/** What a visitor can read: the page without script, style and comments, plus the text of meta tags and labels. */
const visible = (html: string) => {
  const attrs = [...html.matchAll(/(?:content|alt|aria-label|title|placeholder)="([^"]*)"/g)].map((m) => m[1]).join(" ");
  const body = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ");
  return (body + " " + attrs).replace(/&rsquo;|&#8217;/g, "’").replace(/&amp;/g, "&").replace(/&#8377;/g, "₹").replace(/\s+/g, " ");
};
const all = PAGES.map((f) => [f, visible(read(f))] as const);
const hits = (re: RegExp) => all.filter(([, t]) => re.test(t)).map(([f]) => f);
const CONSOLE = (g: string) => `https://console.corporatetambola.com/?from=housie&amp;visit=first&amp;demo=${g}`;

describe("G-1 legal links: the consent line points at this game's own Terms, which exist", () => {
  test("consent.js links to this game's own Terms at housie.corporatetambola.com/terms (not to the home site) and the three sections have anchors", () => {
    const c = read("consent.js");
    expect(c).toContain('const DOC = "https://housie.corporatetambola.com/terms"');
    expect(c).not.toContain("home.corporatetambola.com/terms");
    const t = read("terms.html");
    for (const id of ["terms", "privacy", "game-rules"]) expect(t).toContain(`<h2 id="${id}">`);
  });
});

describe("G-2 the name is 'Corporate Housie (Tambola)'", () => {
  test("every page title, the manifest, llms.txt and the games bar use the new name; the old name is gone", () => {
    for (const f of PAGES) { const title = /<title>([^<]*)<\/title>/.exec(read(f))?.[1] ?? ""; expect([f, title]).toEqual([f, expect.stringContaining("Corporate Housie (Tambola)")] as any); }
    expect(hits(/Corporate Tambola/)).toEqual([]);
    const m = JSON.parse(read("manifest.webmanifest")); expect(m.name).toBe("Corporate Housie (Tambola)"); expect(m.short_name).toBe("Corporate Housie (Tambola)");
    expect(read("llms.txt")).toContain("# Corporate Housie (Tambola)"); expect(read("llms.txt")).not.toContain("Corporate Tambola");
    expect(read("gamesbar.js")).toContain('name: "Corporate Housie (Tambola)"');
    const capa = readFileSync(join(import.meta.dir, "../../edge/src/console-adapter.ts"), "utf8"); expect(capa).toContain('gameName: "Corporate Housie (Tambola)"');
    for (const f of PAGES.filter((p) => read(p).includes('class="ct-word"') || p === "brochure.html")) expect([f, read(f).includes('<b>Housie (Tambola)</b>') && !read(f).includes('<b>Tambola</b>')]).toEqual([f, true]); // the header word under CORPORATE
  });
});

describe("G-3 free wording: only 'Free up to 10 people', and the buttons lead to the console", () => {
  test("none of the old variants is on any page", () => {
    expect(hits(/Try a free (game|draw)|Free demo|free demo|Try it first|up to 20 people|Rs 0|demo for 10 people|Demo game/)).toEqual([]);
  });
  test("no other free wording on any page: the only free line is 'Free up to 10 people'", () => {
    // "Free up to 10 people" is cut out first; what is left must not say free / for free / at no cost about a game, a demo, a draft or building
    const rest = all.map(([f, t]) => [f, t.split("Free up to 10 people").join(" ")] as const);
    const bad = rest.filter(([, t]) => /\b[Ff]ree (?:demo|game|draft|AI|of charge|trial|text)|\bStart free\b|\b(?:are|is) free\b|\bfor free\b|\bAbsolutely free\b|\bat no cost\b|\bno cost\b/.test(t)).map(([f]) => f);
    expect(bad).toEqual([]);
    expect(read("llms.txt")).not.toMatch(/\b[Ff]ree (?:demo|game|draft|AI|trial)|\bStart free\b|\b(?:are|is) free\b|\bfor free\b/);
  });
  test("the menu entry, the hero button and the footer link say it and go to the console", () => {
    const idx = read("index.html");
    expect(idx).toContain(`<a class="btn lp-main" href="${CONSOLE("tambola")}">Free up to 10 people</a>`);
    // every "Free up to 10 people" link on the home page is the console link (a second, different button must not hide behind the first)
    const links = [...idx.matchAll(/<a [^>]*href="([^"]*)"[^>]*>Free up to 10 people<\/a>/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThanOrEqual(2); for (const l of links) expect(l).toBe(CONSOLE("tambola"));
    for (const f of PAGES.filter((p) => p !== "404.html" && p !== "trust.html" && p !== "fair.html" && p !== "brochure.html" && p !== "helpdesk.html" && p !== "partner.html"))
      expect([f, read(f).includes(`<a href="${CONSOLE("tambola")}" class="ct-demo">Free up to 10 people</a>`)]).toEqual([f, true]);
    expect(read("pricing.html")).toContain(`<a href="${CONSOLE("tambola")}">Free up to 10 people</a>`);
  });
});

describe("G-4 no size boast", () => {
  test("no '100,000' on any page; the terms keep their own numbers", () => {
    expect(hits(/100,000/)).toEqual([]);
    expect(visible(read("terms.html"))).not.toMatch(/take up to 100,000 participants/);
  });
});

describe("G-8 words: no we/our/us, no erase, no engagement, no Rs, no 'You must check', no age line", () => {
  test("no 'we', 'our' or 'us' (the three owner-approved sentences are not on these pages)", () => {
    expect(hits(/\b(We|we|Our|our|Us|us|ours|We['’](ll|ve|re))\b/)).toEqual([]);
    expect(visible(read("llms.txt")).match(/\b(We|we|our|Our|us)\b/g)).toBeNull();
  });
  test("no 'erase', 'erased', 'erasing' and no 'engagement' / 'engage' on a page a visitor reads", () => {
    expect(hits(/\b[Ee]ras(e|ed|es|ing)\b/)).toEqual([]);
    expect(hits(/\b[Ee]ngag(e|ed|es|ing|ement|ements)\b/)).toEqual([]);
    expect(read("llms.txt")).not.toMatch(/engagement/i);
  });
  test("money is written with the rupee sign, never 'Rs'", () => { expect(hits(/\bRs\b/)).toEqual([]); });
  test("the guide says 'Please check the rules of your country or state first' and has no age line; the terms say 'outside these terms', not 'not allowed'", () => {
    const g = visible(read("organizer-guide.html")); expect(g).toContain("Please check the rules of your country or state first."); expect(g).not.toMatch(/You must check|18 or older/);
    expect(visible(read("terms.html"))).not.toMatch(/not allowed/);
  });
});

describe("B-F2 game lists: only Housie (Tambola), Bingo and Lucky Draw, each through the console", () => {
  test("the chooser on the home page and the footer list on every page", () => {
    const idx = read("index.html");
    for (const g of ["tambola", "bingo", "luckydraw"]) expect(idx).toContain(CONSOLE(g));
    for (const f of PAGES.filter((p) => read(p).includes('class="ufgames"'))) {
      const foot = /<div class="ufgames">[\s\S]*?<\/div>/.exec(read(f))![0];
      for (const g of ["tambola", "bingo", "luckydraw"]) expect([f, foot.includes(CONSOLE(g))]).toEqual([f, true]);
      for (const bad of ["tictactoe.", "snakes.", "luck.corporatetambola", "Tic Tac Toe", "Snakes", "Luck by Chance", "games.corporatetambola.com", "More from us"]) expect([f, bad, foot.includes(bad)]).toEqual([f, bad, false]);
    }
    for (const bad of ["tell us you want it", "ask for it", "g-ttt", "g-snakes", "g-luck"]) expect(idx).not.toContain(bad);
    const more = readFileSync(join(import.meta.dir, "../../../packages/beacon/src/more-games.ts"), "utf8"); expect(more).not.toMatch(/tictactoe|snakes\.|luck\.corporatetambola|Tic-Tac-Toe/);
  });
  test("gamesbar.js is loaded with a ?v= number on every page that has it", () => {
    for (const f of readdirSync(PUB).filter((x) => x.endsWith(".html"))) { const h = read(f); if (h.includes("gamesbar.js")) expect([f, /<script src="\/gamesbar\.js\?v=\d+" defer><\/script>/.test(h)]).toEqual([f, true]); }
  });
  test("the bar is the shared canonical copy (v6): same bytes on Housie, Bingo and Lucky Draw", () => {
    const sha = (f: string) => createHash("sha256").update(read(f).split(String.fromCharCode(13)).join("")).digest("hex");
    expect(sha("gamesbar.js")).toBe("bb18b686ffe41feab374b94c472ed1de45790d5de55ce5404ac29114e20cc8a5");
    expect(sha("gamesbar.css")).toBe("d65bc37004de56b0bc1511b21116ccadf36bff27e0fcdb4f0301623d66976355");
  });
});

describe("G-10 prices: the table's three cups (100, 250 Most chosen, 500) and See all sizes, no festive banner", () => {
  test("pricing, brochure, home and llms.txt show the table prices", () => {
    const p = visible(read("pricing.html")); for (const s of ["2,399", "3,499", "4,699", "Most chosen", "See all sizes"]) expect(p).toContain(s);
    const b = visible(read("brochure.html")); for (const s of ["2,399", "3,499", "4,699", "See all sizes"]) expect(b).toContain(s);
    expect(read("llms.txt")).toContain("from ₹2,399"); expect(read("llms.txt")).not.toContain("2,872");
    for (const f of ["pricing.html", "brochure.html", "index.html", "partner.html", "llms.txt"]) expect([f, /2,872|4,872|7,882/.test(read(f))]).toEqual([f, false]);
    expect(hits(/Festive offer|50% off/)).toEqual([]);
  });
});

describe("G-9 buttons and movement", () => {
  test("every button is at least 44 px high and the style sheet respects prefers-reduced-motion", () => {
    const css = read("app.css");
    for (const sel of [".btn{", ".btn.ghost{", ".btn.sm{"]) { const line = css.split("\n").find((l) => l.startsWith(sel)) ?? ""; expect([sel, Number(/min-height:(\d+)px/.exec(line)?.[1] ?? 0) >= 44]).toEqual([sel, true]); }
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\{[^}]*animation:none!important/);
  });
});

describe("X8 the address: only 'India' on every built page, the Trust page and llms.txt", () => {
  // Built from pieces on purpose: the plain words never sit in the repository.
  const w = (...p: string[]) => p.join(""); const SP = "\\s+"; const WB = "\\b";
  const BAD = new RegExp([w("Ghazi", "abad"), w("Shi", "pra"), w("Krish", "na") + SP + w("Vi", "sta"), w("Indira", "puram"), w("B-1", "105"), WB + w("2010", "14") + WB, w("Uttar") + SP + w("Pra", "desh"), w("Sec", "tor") + SP + "14" + WB, w("Guru", "gram"), w("Gur", "gaon"), w("Gautam") + SP + w("Bud", "dh"), w("Vasun", "dhara")].join("|"), "i");
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return n === "node_modules" ? [] : statSync(p).isDirectory() ? walk(p) : [p]; });
  test("no page, script, style sheet, text file or manifest under apps/web/public (the pack folder too) names a street, building, town, state or pin code", () => {
    const files = walk(PUB).filter((f) => /\.(html|js|mjs|css|txt|json|webmanifest|svg|xml)$/.test(f));
    expect(files.length).toBeGreaterThan(80);
    expect(files.filter((f) => BAD.test(readFileSync(f, "utf8"))).map((f) => f.slice(PUB.length + 1))).toEqual([]);
  });
  test("the pages the edge code builds (Trust page, llms.txt), the billing and mail sources and every edge source file are clean; the footer says only India", () => {
    expect(BAD.test(trustHtml())).toBe(false); expect(BAD.test(llmsTxt())).toBe(false);
    const ROOT = join(PUB, "../../..");
    const src = [...walk(join(ROOT, "apps/edge/src")), ...walk(join(ROOT, "packages/billing/src"))].filter((f) => /\.(ts|json)$/.test(f));
    expect(src.filter((f) => BAD.test(readFileSync(f, "utf8"))).map((f) => f.slice(ROOT.length + 1))).toEqual([]);
    expect(read("index.html")).toContain("sole proprietorship based in India.");
  });
  test("the checker itself catches an address", () => {
    for (const s of [w("B-1", "105, ", "Shi", "pra ", "Krish", "na Vi", "sta"), w("Indira", "puram, ", "Ghazi", "abad"), w("Uttar Pra", "desh, ", "2010", "14"), w("Guru", "gram"), w("Gur", "gaon"), w("Sec", "tor 14")]) expect([s, BAD.test(s)]).toEqual([s, true]);
  });
});

// Owner rulings 3 Dec 2026: the existing price table (packs 100 to 10,000) is the ONLY price source: cups, size list, pay screen, console fallbacks and server charge all read the same amounts.
import { PACKS, price } from "../../../packages/shared/src/pricing";
describe("rulings 3 Dec 2026: one price table, sizes up to 10,000", () => {
  const num = (s: string) => Number(s.replace(/,/g, ""));
  const rowsOf = (html: string) => [...html.matchAll(/<tr>(?:<td>(?:Small|Medium <b>\(Most chosen\)<\/b>|Large)<\/td>)?<td>Up to ([\d,]+)(?: participants)?<\/td><td>₹([\d,]+)<\/td>/g)].map((m) => [num(m[1]!), num(m[2]!)]);
  const payRows = () => { const m = /TB\.PACKS = (\[\[[^;]*\]\]);/.exec(read("common.js")); return (JSON.parse(m![1]!) as number[][]).map((r) => [r[0]!, r[1]!]); };
  const fallbackOf = (f: string) => [...read(f).matchAll(/\{ upTo: (\d+), inr: (\d+) \}/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const TABLE = [[100, 2399], [250, 3499], [500, 4699], [750, 5899], [1000, 7099], [2500, 11799], [5000, 17699], [10000, 29499]];
  test("the table is exactly the approved one", () => { expect(PACKS.map(([n]) => [n, price(n, "INR").total])).toEqual(TABLE); });
  test("cups, size list, pay screen (TB.PACKS), console fallbacks and the server price() hold identical sizes and rupee amounts", () => {
    const server = PACKS.map(([n]) => [n, price(n, "INR").total]);
    const html = read("pricing.html"), all = html.slice(html.indexOf('id="all-sizes"')), cups = html.slice(0, html.indexOf('id="all-sizes"'));
    expect(rowsOf(cups)).toEqual(server.slice(0, 3)); // the three cups: 100, 250 (Most chosen), 500
    expect(cups).toContain("Medium <b>(Most chosen)</b></td><td>Up to 250</td>");
    expect(rowsOf(all)).toEqual(server.slice(3)); // every other size with its table price
    expect(rowsOf(html)).toEqual(server);
    expect(payRows()).toEqual(server);
    expect(payRows()).toEqual(PACKS.map(([n, inr]) => [n, inr]));
    expect(fallbackOf("zc.js")).toEqual(server); expect(fallbackOf("pack/zc-flow.js")).toEqual(server);
  });
  test("the dollar amounts of the pay screen equal the server's", () => {
    const m = /TB\.PACKS = (\[\[[^;]*\]\]);/.exec(read("common.js"))!; expect((JSON.parse(m[1]!) as number[][]).map((r) => r[2])).toEqual(PACKS.map((p) => p[2]));
  });
  test("no size above 10,000 is offered anywhere, and larger groups are invited to get in touch", () => {
    for (const [n] of PACKS) expect(n).toBeLessThanOrEqual(10000);
    for (const f of ["zc.js", "pay.js", "site.js", "common.js", "pack/zc-flow.js"]) expect([f, /data-v="(?:[2-9]\d{4}|\d{6,})"|\b(?:[Uu]p to|than|above|over) (?:[2-9]\d,\d{3}|\d{1,2},\d{2},\d{3}|\d{3},\d{3}|\d{5,})\b|\b(?:[2-9]\d,\d{3}|\d{1,2},\d{2},\d{3}|\d{3},\d{3}) (?:people|participants)/.test(read(f))]).toEqual([f, false]);
    expect(hits(/\b(?:1,00,000|100,000|50,000|25,000|20,000)\b/)).toEqual([]);
    for (const f of ["zc.js", "pack/zc-flow.js"]) {
      const s = read(f);
      for (const m of s.matchAll(/upTo:\s*(\d+)/g)) expect([f, "upTo", Number(m[1]) <= 10000]).toEqual([f, "upTo", true]);
      for (const m of s.matchAll(/\[([\d,\s]+)\]\.map\(\(n\) => \(\{ n,/g)) for (const n of m[1]!.split(",")) expect([f, "list", Number(n) <= 10000]).toEqual([f, "list", true]);
    }
    expect(read("zc.js")).toContain("A bigger group than 10,000 people? Please get in touch");
    expect(read("zc.js")).toContain('max="10000"');
    expect(read("zc.js")).toContain("if (c > 10000)"); expect(read("pay.js")).toContain("more than 10,000 participants");
    expect(rowsOf(read("pricing.html")).length).toBe(8); expect(read("pricing.html")).toContain("A bigger group than 10,000 people? Please get in touch");
  });
});

// Audit gaps of PR 49: the wording rules were read for a fixed list of pages only, and "players" was not a rule for pages at all.
describe("every html page in the public folder (not only the fixed list) follows the wording rules", () => {
  const ALL = readdirSync(PUB).filter((f) => f.endsWith(".html")).map((f) => [f, visible(read(f))] as const);
  const bad = (re: RegExp) => ALL.filter(([, t]) => re.test(t)).map(([f]) => f);
  test("the scan covers every page", () => { expect(ALL.length).toBeGreaterThanOrEqual(40); });
  test("no we / our / us, no players, no erase, no 'Rs' with a number, no old name, on any page", () => {
    expect(bad(/\b(?:We|we|Our|our|Us|us)\b/)).toEqual([]);
    expect(bad(/\b[Pp]layers?\b/)).toEqual([]);
    expect(bad(/\b[Ee]ras(?:e|ed|es|ing|ure)\b/)).toEqual([]);
    expect(bad(/\bRs\.?\s?\d/)).toEqual([]);
    expect(bad(/Corporate Tambola/)).toEqual([]);
  });
});

// Fix round 3 (audit of 850f72e): sender name in wrangler.toml, old name in the player bar, no city names in the time-zone picker.
describe("round 3 audit fixes", () => {
  const edgeFile = (f: string) => readFileSync(join(import.meta.dir, "../../edge", f), "utf8");
  test("the deployed e-mail sender name is the new product name, quoted (it has brackets), and the old name is not in wrangler.toml vars", () => {
    const line = edgeFile("wrangler.toml").split("\n").find((l) => /^MAIL_FROM\s*=/.test(l))!;
    expect(line).toContain('"\\"Corporate Housie (Tambola)\\" <hello@corporatetambola.com>"');
    expect(line).not.toMatch(/Corporate Tambola/i);
  });
  test("the player top bar without a company brand says the new product name, never the old one", () => {
    const z = read("z.js");
    expect(z).toContain("<b>CORPORATE HOUSIE (TAMBOLA)</b>");
    expect(z).not.toMatch(/CORPORATE TAMBOLA/i);
    for (const f of readdirSync(PUB).filter((f) => f.endsWith(".js"))) expect([f, /CORPORATE TAMBOLA/.test(read(f))]).toEqual([f, false]);
  });
  test("the time-zone picker shows zone labels with UTC offsets, not city names", () => {
    const s = read("pack/zc-flow.js"), block = s.slice(s.indexOf("const ZONES = ["), s.indexOf("const OTHER_ZONE"));
    const labels = [...block.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]!);
    expect(labels.length).toBe(7);
    for (const l of labels) expect(l).toMatch(/ time \(UTC[+-]\d+(:\d\d)?\)$/);
    expect(labels).toContain("Gulf time (UTC+4)");
    expect(block.replace(/id: "[^"]+"/g, "")).not.toMatch(/Dubai|Singapore|London|New York|Los Angeles|Sydney|Delhi|Kolkata/);
  });
  test("New Delhi, India appears only in the terms dispute clause", () => {
    for (const f of readdirSync(PUB).filter((f) => /\.(html|js|txt|json)$/.test(f))) { const has = /New Delhi/.test(read(f)); expect([f, has]).toEqual([f, f === "terms.html"]); }
  });
});
