// 1.17.7 (owner, 6 Dec 2026): prices in the visitor's currency on /pay and /pricing. The Pages middleware writes <meta name="tb-cur"> from the IP
// (apps/edge/test/currency-1-17-7.test.ts proves IN -> INR, US -> USD, unknown -> INR); here the real pages read it, show the 8 sizes from TB.PACKS in that
// currency only, show "US$" never "USD", no GST, let the visitor switch (kept in localStorage) and send the console the chosen currency.
// FALSIFIED BY (each tried, then restored): cur.js ignoring the meta (always INR); the switch not written to localStorage; pay.js dropping ?currency from the
// console link; a US$ figure taken from the rupee column; "USD" as the switch label.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";

setDefaultTimeout(60_000);
const PUB = join(import.meta.dir, "../public");
const PACKS: number[][] = JSON.parse(/TB\.PACKS = (\[\[[^;]*\]\]);/.exec(readFileSync(join(PUB, "common.js"), "utf8"))![1]!);
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

/** puts the middleware's meta into the page before any script runs; `saved` = what this browser already chose */
const withMeta = (cur: string | null, saved?: string) => (win: any, f: string) => {
  if (f !== "keep.js") return;
  if (saved) win.localStorage.setItem("tb-cur", saved);
  if (cur) { const m = win.document.createElement("meta"); m.setAttribute("name", "tb-cur"); m.setAttribute("content", cur); win.document.head.appendChild(m); }
};
async function payPage(cur: string | null, saved?: string) {
  const w = newWorld({ PAY_VIA_CONSOLE: "1" });
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  const id = "CUR-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  expect((await w.api("POST", "/api/z", { id, startRound: roundAt(T) + 1200, callSeconds: 9, cap: 100 }, s.aiKey)).status).toBe(200);
  const p = await openPage(w.world, { url: `http://localhost/pay?e=${id}`, html: "pay.html", scripts: ["common.js", "cur.js", "payfields.js", "paykit.js", "pay.js"], session: { "ctz-org": s.token, "ctz-email": "boss@acme.com", "ctz-phone": "98765 43210" }, afterLoad: withMeta(cur, saved) });
  open.push(p);
  await p.waitFor(() => !!p.$("#viaconsole"));
  return p;
}
const figures = (p: Page) => [...p.win.document.querySelectorAll("#curprices tr")].map((r: any) => [Number(r.getAttribute("data-pack")), String(r.querySelector(".pk-amt").textContent)]);
const expectFigures = (p: Page, cur: "INR" | "USD") => expect(figures(p)).toEqual(PACKS.map((x) => [x[0], cur === "INR" ? "₹" + x[1]!.toLocaleString("en-IN") : "US$" + x[2]!.toLocaleString("en-US")]));
const href = (p: Page) => new URL(String(p.$("#payBtn").getAttribute("href")));

describe("/pay (payment in the console)", () => {
  test("US visitor (meta USD): 8 sizes in US$ from TB.PACKS, no 'USD' shown, no GST, console link ?currency=USD", async () => {
    const p = await payPage("USD");
    expectFigures(p, "USD");
    expect(/\bUSD\b/.test(p.text())).toBe(false); expect(/GST/i.test(p.text())).toBe(false);
    expect(href(p).origin).toBe("https://console.corporatetambola.com"); expect(href(p).searchParams.get("currency")).toBe("USD");
    expect(p.$("#tbcur-usd").getAttribute("aria-pressed")).toBe("true");
  });
  test("India (meta INR): rupees, console link ?currency=INR", async () => {
    const p = await payPage("INR"); expectFigures(p, "INR"); expect(href(p).searchParams.get("currency")).toBe("INR");
  });
  test("unknown (no meta): rupees", async () => {
    const p = await payPage(null); expectFigures(p, "INR"); expect(href(p).searchParams.get("currency")).toBe("INR");
  });
  test("the switch changes the figures and the link, and is remembered in this browser", async () => {
    const p = await payPage("INR");
    p.click("#tbcur-usd"); await p.waitFor(() => /US\$/.test(String(p.$("#curprices")?.textContent || "")));
    expectFigures(p, "USD"); expect(href(p).searchParams.get("currency")).toBe("USD");
    expect(p.win.localStorage.getItem("tb-cur")).toBe("USD");
    const again = await payPage("INR", "USD"); // the next visit from India: the saved choice wins over the IP
    expectFigures(again, "USD"); expect(href(again).searchParams.get("currency")).toBe("USD");
    again.click("#tbcur-inr"); await again.waitFor(() => /₹/.test(String(again.$("#curprices")?.textContent || "")));
    expect(again.win.localStorage.getItem("tb-cur")).toBe("INR"); expect(href(again).searchParams.get("currency")).toBe("INR");
  });
});

describe("/pricing", () => {
  async function pricing(cur: string | null, saved?: string) {
    const w = newWorld({});
    const p = await openPage(w.world, { url: "http://localhost/pricing", html: "pricing.html", scripts: ["cur.js"], afterLoad: withMeta(cur, saved) });
    open.push(p); return p;
  }
  test("the IP currency marks the page (the other column is hidden), the switch persists", async () => {
    const us = await pricing("USD"); expect(us.win.document.documentElement.classList.contains("cur-USD")).toBe(true);
    const sw = us.win.document.getElementById("cur-switch"); expect(String(sw.textContent)).toContain("US$"); expect(/\bUSD\b/.test(String(sw.textContent))).toBe(false);
    us.click("#tbcur-inr"); expect(us.win.document.documentElement.classList.contains("cur-INR")).toBe(true); expect(us.win.localStorage.getItem("tb-cur")).toBe("INR");
    const unknown = await pricing(null); expect(unknown.win.document.documentElement.classList.contains("cur-INR")).toBe(true);
    const kept = await pricing("INR", "USD"); expect(kept.win.document.documentElement.classList.contains("cur-USD")).toBe(true);
  });
  test("the page text shows no 'USD', no GST added on US$, and every size in both currencies from TB.PACKS", () => {
    const h = readFileSync(join(PUB, "pricing.html"), "utf8"), vis = h.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ");
    expect(/\bUSD\b/.test(vis)).toBe(false); expect(/\+\s?18%|plus GST|GST extra/i.test(vis)).toBe(false);
    for (const [n, inr, usd] of PACKS) { expect(vis).toContain("₹" + inr!.toLocaleString("en-IN")); expect(vis).toContain("US$ " + usd); void n; }
    expect(h).toContain('<script src="/cur.js" defer></script>'); expect(readFileSync(join(PUB, "pay.html"), "utf8")).toContain('<script src="/cur.js"></script>');
  });
});
