// REG-S0629 and REG-S0486: one version everywhere, and /changes lists the release in the footer.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import RELEASES from "../src/releases.json";
// @ts-ignore: a plain JS build helper without type declarations
import { changesHtml } from "../../../pages/changes.mjs";
// @ts-ignore: a plain JS build helper without type declarations
import { footerLine, withFooter } from "../../../pages/version-footer.mjs";

const root = (f: string) => readFileSync(new URL("../../../" + f, import.meta.url), "utf8");

describe("one version number everywhere", () => {
  test("version.json, package.json, the releases list, the What's new list, KNOWLEDGE.md and the CHANGELOG agree", () => {
    const v = JSON.parse(root("version.json")).version as string;
    expect(JSON.parse(root("package.json")).version).toBe(v);
    expect((RELEASES as any[])[0].version).toBe(v);
    expect(JSON.parse(root("pages/changes.json"))[0].version).toBe(v);
    expect(root("KNOWLEDGE.md")).toContain(v);
    expect(root("CHANGELOG.md")).toContain("## " + v + " ");
    expect(changesHtml("x", JSON.parse(root("pages/changes.json")))).toContain("Version " + v + ", released ");
  });
});

describe("footer links", () => {
  test("the footer line links to /changes and to the \u20b91 test payment (a plain link)", () => {
    const build = root("pages/build.mjs");
    expect(footerLine("1.0.0", "1 Jan 2027")).toContain('href="/changes"');
    expect(build).toContain('href="https://itservices-rajat-agarwal.pages.dev/paytest/"');
  });
});

describe("every public page", () => {
  test("gets the version line and /changes link once; /changes carries the mark", () => {
    const line = footerLine("9.9.9", "1 Jan 2027"), page = withFooter("<body><p>x</p></body>", line);
    expect(page).toContain("Version 9.9.9, released 1 Jan 2027");
    expect(page).toContain('href="/changes"');
    expect(withFooter(page, line)).toBe(page);
    expect(changesHtml("x", [])).toContain("\u0967\u0969\u096f");
    expect(root("pages/build.mjs")).toContain("addFooters(OUT");
  });
});
