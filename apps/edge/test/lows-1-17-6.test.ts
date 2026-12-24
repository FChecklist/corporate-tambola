// 1.17.6 (audit Lows after 1.17.5: ops-register audit-reports/2026-12-05/housie-1175-A.md L1/L2, housie-1175-B.md H175-L1/H175-L2).
// (1) H175-L1: no Content-Security-Policy of this site allows any razorpay.com host (payment is made only in the console).
// (2) H175-L2: the Trust page names the console for payment, in gentle words, with no we/our/us.
// (3) A-L1: the own-order locks use the same fail-closed rule as placeOrder: any written PAY_VIA_CONSOLE other than "0" refuses.
// FALSIFIED BY: a razorpay.com host back in build.mjs or _headers; the old "Payment through Razorpay" row back; `!== "1"` back in
// ownOrderRefusal / payViaConsoleBlock / the status viaConsole.
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ownOrderRefusal, payRoute, payViaConsoleOn, type PayEnv } from "../src/payments";
import { payViaConsoleBlock } from "../src/console-adapter";
import { trustHtml } from "../src/trust-page";
import { makeD1 } from "./d1-sqlite";

const ROOT = join(import.meta.dir, "..", "..", "..");
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), "utf8");
const plain = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("(1) H175-L1: no CSP allows Razorpay", () => {
  test("pages/build.mjs and apps/web/public/_headers name no razorpay.com host; the IT Services frame stays", () => {
    for (const f of [["pages", "build.mjs"], ["apps", "web", "public", "_headers"]]) {
      const s = read(...f);
      expect([f.join("/"), /razorpay\.com/i.test(s)]).toEqual([f.join("/"), false]);
      if (f[1] === "build.mjs") expect(s).toContain("https://itservices-rajat-agarwal.pages.dev"); // WO-24: _headers lost it with the /pay rules
    }
  });
});

describe("(2) H175-L2: the Trust page names the console for payment", () => {
  for (const [name, html] of [["trust.html", () => read("apps", "web", "public", "trust.html")], ["trust-page.ts", () => trustHtml()]] as const) {
    test(name + ": payment row names the console, Moneypenny, IT Services and Razorpay, gently", () => {
      const t = plain(html());
      expect(t).not.toContain("Payment through Razorpay");
      expect(t).not.toMatch(/checkout\.razorpay\.com/);
      const row = t.match(/console\.corporatetambola\.com\s*: Payment[^.]*\./)?.[0] ?? "";
      expect(row).toContain("Payment is made only in the console");
      for (const w of ["Moneypenny", "IT Services by Rajat Agarwal", "Razorpay"]) expect(row).toContain(w);
      expect(row).not.toMatch(/\b(we|our|us)\b/i);
    });
  }
});

describe("(3) A-L1: the own-order locks fail closed like placeOrder", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  test("payViaConsoleOn: unset and \"0\" are off; \"1\" and any other written value are on", () => {
    expect(payViaConsoleOn({})).toBe(false); expect(payViaConsoleOn({ PAY_VIA_CONSOLE: "0" })).toBe(false);
    for (const v of ["1", "true", "yes", " 1", ""]) expect([v, payViaConsoleOn({ PAY_VIA_CONSOLE: v })]).toEqual([v, true]);
  });
  test("a mistyped flag (\"true\") refuses the own checkout in both locks with 410; unset and \"0\" leave the old path", () => {
    for (const lock of [ownOrderRefusal, payViaConsoleBlock]) {
      const r = lock({ PAY_VIA_CONSOLE: "true", CONSOLE_ORIGIN: "https://console.test/" }, "POST", "/api/checkout");
      expect(r?.status).toBe(410);
      expect(lock({}, "POST", "/api/checkout")).toBeNull();
      expect(lock({ PAY_VIA_CONSOLE: "0" }, "POST", "/api/checkout")).toBeNull();
    }
  });
  test("/api/payments/status reports viaConsole true for a mistyped flag, so no page shows its own Pay button", async () => {
    globalThis.fetch = (async () => new Response("{}", { status: 500 })) as any;
    const d = makeD1();
    const env = { DB: d.db, ORGANIZER_SECRET: "plat", DAILY_WRITE_BUDGET: "10000000", PHONE_SALT: "salt", DATA_KEY: "k", PUBLIC_ORIGIN: "https://housie.test",
      RAZORPAY_KEY_ID: "rzp_test_dummy", RAZORPAY_KEY_SECRET: "dummy-secret", PAY_VIA_CONSOLE: "true" } as unknown as PayEnv;
    const res = await payRoute(new Request("https://housie.test/api/payments/status"), env, Date.UTC(2026, 11, 5), async () => true);
    expect(res?.status).toBe(200);
    expect((await res!.json() as { viaConsole: boolean }).viaConsole).toBe(true);
  });
});
