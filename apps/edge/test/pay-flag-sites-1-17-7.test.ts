// 1.17.7 fix round (audit B step 7, A-L1): payViaConsoleBlock (console-adapter.ts) and placeOrder (pay.ts) read PAY_VIA_CONSOLE through the ONE shared
// reader payViaConsoleOn (pay-flag.ts), not inline. Values such as "true" or " 1" give exactly the reader's answer at these sites (fail closed: on).
// FALSIFIED BY (tried, then restored): payViaConsoleBlock back to an inline `=== "1"` check -> red.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { payViaConsoleOn } from "../src/pay-flag";
import { payViaConsoleBlock } from "../src/console-adapter";

const VALUES: (string | undefined)[] = [undefined, "0", "1", "true", " 1", "yes", ""];
describe("PAY_VIA_CONSOLE: one reader at every site (1.17.7 fix)", () => {
  test("payViaConsoleBlock agrees with payViaConsoleOn for every value, including \"true\" and \" 1\"", () => {
    for (const v of VALUES) {
      const env = v === undefined ? {} : { PAY_VIA_CONSOLE: v };
      const r = payViaConsoleBlock(env, "POST", "/api/checkout");
      expect({ v, blocked: r !== null }).toEqual({ v, blocked: payViaConsoleOn(env) });
      if (r) expect(r.status).toBe(410);
    }
    expect(payViaConsoleBlock({ PAY_VIA_CONSOLE: "true" }, "POST", "/api/checkout")?.status).toBe(410);
    expect(payViaConsoleBlock({ PAY_VIA_CONSOLE: " 1" }, "POST", "/api/proforma")?.status).toBe(410);
  });
  test("no inline PAY_VIA_CONSOLE comparison left in console-adapter.ts or pay.ts", () => {
    for (const f of ["console-adapter.ts", "payments.ts"]) {
      const s = readFileSync(join(import.meta.dir, "..", "src", f), "utf8");
      expect({ f, inline: /PAY_VIA_CONSOLE\s*[!=]==/.test(s) }).toEqual({ f, inline: false });
    }
  });
});
