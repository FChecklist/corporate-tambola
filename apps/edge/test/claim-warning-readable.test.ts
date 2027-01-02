// The box that opens on CLAIM with no prize (z.js, used by both /z and /demo) is white, but it sits inside .zapp,
// where the player looks give every paragraph a pale colour meant for the dark page. The box needs its own dark text colour.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const web = join(import.meta.dir, "../../web/public");
test("the claim warning has dark text on the white box in both looks", () => {
  expect(readFileSync(join(web, "z.js"), "utf8")).toContain('<div class="zmbox"><p>You have no claim right now.');
  expect(readFileSync(join(web, "z.css"), "utf8")).toMatch(/html\[data-pt\] \.zapp \.zmbox p\{color:#1a1a1a\}/);
});
