// WO-24 / HSE-05: this site has no payment page and opens no payment order. Old payment addresses go to the console.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { consolePayUrl, oldPayPageRedirect } from "../src/console-pay";

const ROOT = join(import.meta.dir, "../../..");
const at = (path: string, env: unknown = {}) => oldPayPageRedirect(new Request("https://x" + path), env);

describe("WO-24: payment only through the console", () => {
  test("every old payment address is sent to the console", () => {
    for (const p of ["/pay", "/pay.html?e=ABC", "/paylink.html?t=1", "/paytest", "/pay/"]) {
      const r = at(p)!; expect([p, r.status, r.headers.get("location")]).toEqual([p, 302, "https://console.corporatetambola.com/"]);
    }
    expect(at("/pay", { CONSOLE_ORIGIN: "https://c.test//" })!.headers.get("location")).toBe("https://c.test/");
    expect(consolePayUrl(undefined)).toBe("https://console.corporatetambola.com/");
  });
  test("other pages are left alone", () => {
    for (const p of ["/", "/pricing", "/zc.html", "/payments", "/api/payments/status", "/api/payments/webhook"]) expect([p, at(p)]).toEqual([p, null]);
  });
  test("the pages and scripts of the old checkout are gone and nothing links to them", () => {
    for (const f of ["pay.html", "pay.js", "paylink.html", "paylink.js", "paytest.html", "paytest.js", "paykit.js"]) expect([f, existsSync(join(ROOT, "apps/web/public", f))]).toEqual([f, false]);
    for (const f of ["apps/web/public/zc.js", "apps/web/public/pack/zc-flow.js", "apps/edge/src/worker.ts", "apps/edge/src/ai-go.ts"]) expect([f, /pay(link|test)?\.html/.test(readFileSync(join(ROOT, f), "utf8"))]).toEqual([f, false]);
  });
  test("no file of the Worker creates a payment order", () => {
    const src = readFileSync(join(ROOT, "apps/edge/src/payments.ts"), "utf8");
    expect(/\bcreateOrder\(|\bplaceOrder\(|\/api\/pay\/order/.test(src)).toBe(false);
    expect(existsSync(join(ROOT, "apps/edge/src/pay.ts"))).toBe(false);
  });
});
