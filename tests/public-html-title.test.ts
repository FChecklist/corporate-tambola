// Project CORP_TAMBOLA, Housie 1.17.18, change CHG-CORP-20261222-GAMELOG-TITLE. Date 22 Dec 2026.
// Registry rule: every public HTML page title carries the product name "Corporate Housie (Tambola)".
// This test lists every .html file in apps/web/public and apps/web/public/pack and fails if one has no title or a title without the name.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const PRODUCT = "Corporate Housie (Tambola)";

for (const dir of ["apps/web/public", "apps/web/public/pack"]) {
  const files = readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(".html"));
  describe(`titles in ${dir}`, () => {
    test("the folder has HTML files", () => expect(files.length).toBeGreaterThan(0));
    for (const f of files) {
      test(`${f} title carries the product name`, () => {
        const html = readFileSync(join(ROOT, dir, f), "utf8");
        const m = html.match(/<title>([^<]*)<\/title>/i);
        expect(m).not.toBeNull();
        expect(m![1]).toContain(PRODUCT);
      });
    }
  });
}
