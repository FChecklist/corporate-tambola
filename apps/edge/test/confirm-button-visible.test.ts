// The confirm box (askSure in zc.js) is added to document.body, outside .zc, so a colour defined only inside .zc is not set there.
// Live on 2 Jan 2027: "Yes, end the game for everyone" was white on white. Every colour the red button needs must carry its own value.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const web = join(import.meta.dir, "../../web/public");
test("the red button in a confirm box has a colour outside the page frame", () => {
  expect(readFileSync(join(web, "zc.js"), "utf8")).toContain("document.body.appendChild(m)");
  expect(readFileSync(join(web, "zc.css"), "utf8")).toMatch(/\.zc-btn-bad\{background:var\(--zc-bad,#a3231c\)\}/);
});
