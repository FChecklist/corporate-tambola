// 1.17.7: (a) the visitor's currency by IP for /pay and /pricing (apps/edge/src/visitor-currency.ts, used by pages/functions/_middleware.ts);
// (b) the per-request CSP nonce that lets Cloudflare's injected JavaScript Detections script run (it was blocked by script-src on /pay);
// (c) A1176-L1: ONE reader of PAY_VIA_CONSOLE (pay-flag.ts) everywhere, so a mistyped value means "console" in every place.
// FALSIFIED BY (each tried, then restored): currencyByCountry always INR / always USD for unknown; cf.country ignored; no nonce added; meta not written;
// a non-price page decorated; one of the old `=== "1"` readers put back; payViaConsoleOn treating "true" as off.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { currencyByCountry, countryOf, cspWithNonce, decoratePricePage, withCurrencyMeta } from "../src/visitor-currency";
import { payViaConsoleOn } from "../src/pay-flag";
import { payViaConsoleOn as fromPay } from "../src/payments";
import { goLiveState } from "../src/console-origin";

const CSP = "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; frame-src https://itservices-rajat-agarwal.pages.dev; frame-ancestors 'none'";
const page = (url: string, init: { country?: string; header?: string } = {}) => {
  const r = new Request(url, { headers: init.header ? { "CF-IPCountry": init.header } : {} });
  if (init.country) Object.defineProperty(r, "cf", { value: { country: init.country } });
  return r;
};
const html = () => new Response('<!doctype html><html><head><meta charset="utf-8"><title>x</title></head><body>hi</body></html>', { status: 200, headers: { "content-type": "text/html; charset=utf-8", "Content-Security-Policy": CSP, ETag: '"abc"' } });

describe("currency by IP", () => {
  test("IN -> INR, US -> USD, any other country -> USD, unknown/XX/T1/empty -> INR", () => {
    expect(currencyByCountry("IN")).toBe("INR"); expect(currencyByCountry("in")).toBe("INR");
    expect(currencyByCountry("US")).toBe("USD"); expect(currencyByCountry("AE")).toBe("USD"); expect(currencyByCountry("GB")).toBe("USD");
    for (const u of ["", null, undefined, "XX", "T1", "garbage", "1"]) expect(currencyByCountry(u as any)).toBe("INR");
  });
  test("request.cf.country first, else the CF-IPCountry header", () => {
    expect(countryOf(page("https://x/pay", { country: "US", header: "IN" }))).toBe("US");
    expect(countryOf(page("https://x/pay", { header: "IN" }))).toBe("IN");
    expect(countryOf(page("https://x/pay"))).toBe("");
  });
  test("/pay and /pricing get the meta, a nonce in script-src, no caching; IN -> INR, US -> USD, unknown -> INR", async () => {
    for (const [path, init, cur] of [["/pay", { header: "US" }, "USD"], ["/pricing", { country: "IN" }, "INR"], ["/pricing.html", {}, "INR"], ["/pay", { header: "XX" }, "INR"]] as const) {
      const out = await decoratePricePage(page("https://housie.corporatetambola.com" + path, init), html(), "n0nce1");
      const body = await out.text();
      expect(body).toContain(`<head><meta name="tb-cur" content="${cur}">`);
      expect(out.headers.get("Content-Security-Policy")).toContain("script-src 'nonce-n0nce1' 'self' https://static.cloudflareinsights.com;");
      expect(out.headers.get("Cache-Control")).toBe("private, no-store"); expect(out.headers.get("ETag")).toBeNull();
    }
  });
  test("the CSP otherwise stays the same: no razorpay, no unsafe-inline for scripts, the IT Services frame kept", () => {
    const c = cspWithNonce(CSP, "abc");
    expect(c.replace("'nonce-abc' ", "")).toBe(CSP); expect(/razorpay/i.test(c)).toBe(false); expect(/script-src[^;]*unsafe-inline/.test(c)).toBe(false);
  });
  test("other pages, non-GET, non-200 and non-HTML answers are left alone", async () => {
    const same = async (req: Request, res: Response) => { const out = await decoratePricePage(req, res, "n"); expect(out).toBe(res); };
    await same(page("https://x/terms"), html());
    await same(new Request("https://x/pay", { method: "POST" }), html());
    await same(page("https://x/pay"), new Response("", { status: 308, headers: { location: "/pay" } }));
    await same(page("https://x/pay"), new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
    expect(withCurrencyMeta("<html><head lang=x>", "USD")).toBe('<html><head lang=x><meta name="tb-cur" content="USD">');
  });
  test("the middleware wires it for /pay and /pricing only", () => {
    const m = readFileSync(join(import.meta.dir, "../../../pages/functions/_middleware.ts"), "utf8");
    expect(m).toContain("decoratePricePage(ctx.request, res, newNonce())"); expect(m).toContain("PRICE_PAGE.test(");
  });
});

describe("A1176-L1: one PAY_VIA_CONSOLE reader", () => {
  test("written and not '0' = console (a typo too); '0' and unset = not console", () => {
    for (const v of ["1", "true", "yes", " 1", "on"]) expect(payViaConsoleOn({ PAY_VIA_CONSOLE: v })).toBe(true);
    expect(payViaConsoleOn({ PAY_VIA_CONSOLE: "0" })).toBe(false); expect(payViaConsoleOn({})).toBe(false); expect(payViaConsoleOn(null)).toBe(false);
    expect(fromPay).toBe(payViaConsoleOn);
  });
  test("goLiveState: a mistyped flag with keys is ready (console), not a half switch", () => {
    const g = goLiveState({ PAY_VIA_CONSOLE: "true", CONSOLE_PUBKEYS: "k1:abc" }); expect(g.flag).toBe(true); expect(g.ready).toBe(true); expect(g.problems).toEqual([]);
    expect(goLiveState({ PAY_VIA_CONSOLE: "0", CONSOLE_PUBKEYS: "k1:abc" }).freeOnly).toBe(true);
  });
  test("no file under apps/edge/src compares PAY_VIA_CONSOLE to \"1\" any more; the five former places use payViaConsoleOn", () => {
    const dir = join(import.meta.dir, "../src");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) expect([f, /PAY_VIA_CONSOLE\s*[!=]==\s*"1"/.test(readFileSync(join(dir, f), "utf8"))]).toEqual([f, false]);
    const src = (f: string) => readFileSync(join(dir, f), "utf8");
    expect(src("worker.ts")).toContain("const viaConsole = payViaConsoleOn(");
    expect(src("worker.ts")).toContain("const ledgerC = payViaConsoleOn(");
    expect(src("lifecycle.ts")).toContain("if (!payViaConsoleOn(env as any)) try {");
    expect(src("cancel.ts")).toContain("const viaConsoleOn = (env: PayEnv) => payViaConsoleOn(");
    expect(src("console-origin.ts")).toContain("const flag = payViaConsoleOn(env)");
    expect(src("console-adapter.ts")).toContain("!payViaConsoleOn(env as { PAY_VIA_CONSOLE?: string })");
  });
});
