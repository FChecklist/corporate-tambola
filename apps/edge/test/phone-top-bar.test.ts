// At 360px the Corporate Games bar cut off the closing bracket of "Housie (Tambola)". The shared gamesbar.css stays unchanged;
// this site's nav.css takes a little side space away on narrow phones so the name fits.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const web = join(import.meta.dir, "../../web/public");
test("the top bar leaves room for the full game name on a narrow phone", () => {
  expect(readFileSync(join(web, "index.html"), "utf8")).toContain('href="/nav.css');
  expect(readFileSync(join(web, "nav.css"), "utf8")).toContain("@media (max-width:479.98px){.cgb.cgb-has-cur .cgb-all{padding:0 10px}.cgb.cgb-has-cur .cgb-cur{padding-right:6px}}");
});
