// RELEASE 1.6.4: housie.corporatetambola.com is the game's own address. Every default, link and public page uses it; the mailbox domain, the other games' addresses and the Terms' brand line stay as they are.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { BRAND } from "../src/brand";
import { HOME, MORE_GAMES } from "../../../packages/beacon/src/more-games";

const PUB = new URL("../../web/public/", import.meta.url);
const read = (f: string) => readFileSync(new URL(f, PUB), "utf8");
describe("the game's own address", () => {
  test("the default origin of every link, e-mail and PDF is housie.; the mailbox stays on the main domain", () => {
    expect(BRAND.defaultOrigin).toBe("https://housie.corporatetambola.com");
    expect(BRAND.support).toBe("hello@corporatetambola.com");
  });
  test("the games bar lists only Housie (Tambola), Bingo and Lucky Draw; the home link is home.; the other three games are hidden", () => {
    const g = read("gamesbar.js");
    expect(g).toContain('name: "Corporate Housie (Tambola)", url: "https://housie.corporatetambola.com/"'); expect(g).toContain("https://home.corporatetambola.com/"); expect(g).toContain('var DEMO = { tambola: "tambola", bingo: "bingo", draw: "luckydraw" }'); expect(g).toContain('CONSOLE + "?from=" + f + "&visit=first&demo=" + DEMO[id]');
    for (const h of ["tictactoe", "snakes", "luck"]) expect(g).not.toContain(`https://${h}.corporatetambola.com/`); expect(g).not.toContain("Corporate Tic Tac Toe"); expect(g).not.toContain("Corporate Luck by Chance"); expect(g).not.toMatch(/engagement|Corporate Tambola/);
    expect(g).not.toContain('"https://corporatetambola.com/"'); expect(g).not.toContain("games.corporatetambola.com");
  });
  test("More games: three games, each through the console; the hub is home.", () => {
    expect(MORE_GAMES.map((x) => x.id)).toEqual(["housie", "bingo", "luckydraw"]); expect(MORE_GAMES.find((x) => x.id === "housie")!.url).toBe("https://console.corporatetambola.com/?from=housie&visit=first&demo=tambola"); expect(HOME).toBe("https://home.corporatetambola.com");
  });
  test("no public page, sitemap, robots or llms.txt points at the bare main domain (canonical, og, sitemap, sign-in texts); only the Terms' brand line (corporatetambola.com) stays", () => {
    const bare = /(?<![.@\w-])corporatetambola\.com/g, bad: string[] = [];
    for (const f of readdirSync(PUB)) if (/\.(html|txt|xml|js)$/.test(f) && !/^(control|zgame|reportgen|zc|z)\.js$|\.min\./.test(f)) {
      const t = read(f); for (const m of t.matchAll(bare)) { if (t[m.index! - 1] === "(" && t[m.index! + m[0].length] === ")") continue; bad.push(f + ": " + t.slice(Math.max(0, m.index! - 25), m.index! + 35).replace(/\s+/g, " ")); }
    }
    expect(bad).toEqual([]);
  });
  test("the hero is the owner's question; its sub line says close group online games for employees and associates; the word 'private' is not in the hero", () => {
    const h = read("index.html"), hero = h.slice(h.indexOf('<h1 id="h1">'), h.indexOf('class="acts"'));
    expect(hero.replace(/<[^>]+>/g, "")).toContain("This week, which teams will you invite to a close group online Housie?");
    expect(hero.replace(/<[^>]+>/g, "")).toContain("Close group online games for employees and associates.");
    expect(/private/i.test(hero)).toBe(false);
    expect(h).not.toContain("Engage your company");
  });
  test("the legal pages and the organizer guide keep their hand-kept text (a regenerated copy from stale fragments once dropped clause 2.4 and a guide section in 1.6.4)", () => {
    expect(read("terms.html")).toContain("2.4 A failed, wrong or double payment"); expect(read("terms.html")).toContain("after it was meant to end");
    expect(read("organizer-guide.html")).toContain("How participants win (real housie)"); expect(read("organizer-guide.html")).toContain("Someone to set it up for you");
  });
  test("the word 'private' is not used for our product anywhere a visitor reads (pages, legal pages, the games bar); owner rule, 1.6.7", () => {
    const hits: string[] = [];
    for (const f of readdirSync(PUB)) if (/\.(html|txt|xml)$/.test(f) || /^(gamesbar|site|zc|play|console|common|more-games)\.js$/.test(f)) {
      const t = read(f).replace(/<script[\s\S]*?<\/script>/g, " "); for (const m of t.matchAll(/private/gi)) hits.push(f + ": " + t.slice(Math.max(0, m.index! - 30), m.index! + 30).replace(/\s+/g, " "));
    }
    expect(hits.filter((h) => !/private mode: fine/.test(h))).toEqual([]); // (the one comment about a browser's private mode in common.js is code, not text)
  });
});
