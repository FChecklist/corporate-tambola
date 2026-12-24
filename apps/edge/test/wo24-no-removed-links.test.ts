// WO-24 audit: no link, mail text or header rule may point at a removed payment page, and old e-mailed links must still arrive.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { oldPayPageRedirect } from "../src/console-pay";
import { onRequest } from "../../../pages/functions/_middleware";

const ROOT = join(import.meta.dir, "../../..");
const DIRS = ["apps/edge/src", "apps/web/public", "packages", "pages/functions", "tools/legal", "tools/onepager"];
const files = DIRS.flatMap((d) => (readdirSync(join(ROOT, d), { recursive: true }) as string[]).map((n) => d + "/" + n.replace(/\\/g, "/")))
  .filter((n) => /(\.(ts|js|mjs|json|html|txt|md|xml|webmanifest)|_headers|_redirects)$/.test(n) && !/node_modules|\/test\/|releases\.json|MANIFEST\.json|reportgen\.js/.test(n));
/* A removed page written as a file (pay.html) or as an address on its own ("/pay", "/paylink?t=..."). API paths such as /api/z/{id}/paylink are not pages. */
const LINK = /\b(pay|paylink|paytest)\.html|(?:href=|location(?:\.href)?\s*=\s*|https?:\/\/[^\s"'`<>/]+|\$\{[A-Za-z.]*(?:origin|base|ORIGIN)[^}]*\})["'`]?\/(pay|paylink|paytest)(?![A-Za-z0-9_\/-])/i;

describe("no link targets a removed payment page", () => {
  test("no source file links to one", () => {
    expect(files).toContain("apps/edge/src/ai-link.ts");
    expect(files).toContain("apps/web/public/_headers");
    expect(files.filter((f) => f !== "apps/edge/src/console-pay.ts" && LINK.test(readFileSync(join(ROOT, f), "utf8")))).toEqual([]);
    expect(readFileSync(join(ROOT, "apps/web/public/_headers"), "utf8")).not.toMatch(/^\/pay/m);
    for (const f of ["apps/web/public/sitemap.xml", "apps/web/public/zsw.js"]) expect([f, /\/(pay|paylink|paytest)(\.html|\.js|<|"|')/.test(readFileSync(join(ROOT, f), "utf8"))]).toEqual([f, false]);
  });
  test("the pattern catches the old forms", () => {
    for (const s of ["/pay.html?e={id}", 'href="/pay"', "https://housie.corporatetambola.com/paylink?t=1", "`${origin}/pay?e=1`"]) expect([s, LINK.test(s)]).toEqual([s, true]);
  });
  test("old e-mailed links are redirected to the console by the site itself", async () => {
    for (const p of ["/pay.html?e=ABC", "/pay?e=ABC", "/paylink.html?t=abc", "/paylink?t=abc", "/paytest.html"]) {
      const req = new Request("https://housie.corporatetambola.com" + p);
      expect(oldPayPageRedirect(req, {})!.status).toBe(302);
      const r = await onRequest({ request: req, env: {}, next: async () => new Response("not reached", { status: 404 }) });
      expect([p, r.status, r.headers.get("location")]).toEqual([p, 302, "https://console.corporatetambola.com/"]);
    }
  });
});
