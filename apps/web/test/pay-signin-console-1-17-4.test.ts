// 1.17.4 round 4, audit D5: the pay page's "Please sign in first" card used to tell a finance person to "Ask the organizer for the payment link" even with
// payments through the console (PAY_VIA_CONSOLE=1), where that link answers 410. With the flag on it now says the Organizer pays in the console; with the flag off
// it keeps the old payment-link line. Until the server has answered, neither line is shown.
// FALSIFIED BY: the payment-link line with the flag on; the console line with the flag off.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, type Page } from "./harness";

setDefaultTimeout(60_000);
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function signedOut(flag: string) {
  const w = newWorld({ PAY_VIA_CONSOLE: flag });
  const p = await openPage(w.world, { url: "http://localhost/pay?e=SIGN-1", html: "pay.html", scripts: ["common.js", "payfields.js", "paykit.js", "pay.js"], session: {} });
  open.push(p);
  await p.waitFor((x) => /Please sign in first/.test(x) && /finance team/.test(x));
  return p;
}
const has = (p: Page, sel: string) => !!p.$(sel);

describe("D5: the sign-in card on the pay page", () => {
  test("flag on: the Organizer pays in the console; no payment-link line", async () => {
    const p = await signedOut("1");
    const t = p.text().replace(/\s+/g, " ");
    expect(t.includes("The Organizer pays for this game in the console, so there is no payment link to pass on.")).toBe(true);
    expect(t.includes("Ask the organizer for the payment link")).toBe(false);
    expect(has(p, "#signconsole")).toBe(true); expect(has(p, "#signlink")).toBe(false);
  });
  test("flag off: the old line, ask the organizer for the payment link (no sign-in)", async () => {
    const p = await signedOut("0");
    const t = p.text().replace(/\s+/g, " ");
    expect(t.includes("Ask the organizer for the payment link. It needs no sign-in.")).toBe(true);
    expect(t.includes("pays for this game in the console")).toBe(false);
    expect(has(p, "#signlink")).toBe(true); expect(has(p, "#signconsole")).toBe(false);
  });
});
