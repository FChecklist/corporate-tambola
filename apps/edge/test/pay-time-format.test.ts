// Regression test (CORP_TAMBOLA 1.17.17, 22 Dec 2026): the payment page time (PK.istTime in paykit.js, also used by the restart line in pay.js) prints
// a 12-hour time with capital AM or PM and "IST", whatever the browser language is. It loads the real paykit.js with a tiny fake browser.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../web/public/paykit.js", import.meta.url), "utf8");
function loadKit(lang: string) {
  const win: any = { TB: { esc: (x: any) => String(x), money: (n: any) => String(n) }, PAYFIELDS: {} };
  const realLocale = Date.prototype.toLocaleTimeString;
  // pretend the browser language is `lang`: any call that does not pin a locale uses it
  Date.prototype.toLocaleTimeString = function (this: Date, l?: any, o?: any) { return (realLocale as any).call(this, l ?? lang, o); } as any;
  try { new Function("window", "document", "navigator", "sessionStorage", "localStorage", src)(win, { addEventListener() {}, getElementById() { return null; } }, { language: lang }, {}, {}); }
  finally { Date.prototype.toLocaleTimeString = realLocale; }
  return win.PK;
}
const T = (h: number, m: number) => Date.UTC(2026, 11, 22, h, m, 30);

describe("payment page time is the same on every browser language", () => {
  for (const lang of ["en-GB", "ko-KR"]) {
    test(lang, () => {
      const PK = loadKit(lang);
      expect(PK.istTime(T(10, 30))).toBe("4:00 PM IST");
      expect(PK.istTime(T(6, 0))).toBe("11:30 AM IST");
      expect(PK.istTime(T(10, 30))).not.toMatch(/^1[3-9]|^2\d/);
    });
  }
  test("pay.js uses PK.istTime for the restart time", () => {
    const pay = readFileSync(new URL("../../web/public/pay.js", import.meta.url), "utf8");
    expect(pay).toContain("esc(PK.istTime(d.restartedAtMs))");
    expect(pay).not.toContain("toLocaleTimeString");
  });
});
