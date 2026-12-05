// 1.17.5 (owner rule, 5 Dec 2026: "any website / any product goes only through console and that goes through moneypenny and that goes through
// it services by rajat agarwal and that goes through razorpay"; games never take money themselves).
// (a) The home page's main button #payBtn ("Create your Corporate Housie (Tambola)") and every other create button on it (the hero, the game day
//     button, the price card's "Create your game" and "Start your demo game") are links to console.corporatetambola.com, like the hero
//     "Free up to 10 people" link; pressing them never opens the site's own sign-up or order sheet.
// (b) No customer page or script loads Razorpay's checkout script (checkout.razorpay.com); TB.pay with no IT Services page (hop) opens nothing.
// Each test failed on f90f104 (#payBtn was a <button> whose click opened the own "Create your game" sheet; common.js injected
// https://checkout.razorpay.com/v1/checkout.js) and passes after.
// FALSIFIED BY: #payBtn back to a <button>, OWN_FLOW true in site.js, or the checkout.js loader back in common.js.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { newWorld, openPage, type Page } from "./harness";

setDefaultTimeout(30_000);
const PUB = join(import.meta.dir, "../public");
const read = (f: string) => readFileSync(join(PUB, f), "utf8");
const CONSOLE = /^https:\/\/console\.corporatetambola\.com\/\?from=housie&visit=first&demo=tambola$/;
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function home() {
  const w = newWorld({ PAY_VIA_CONSOLE: "1" });
  const p = await openPage(w.world, { url: "http://localhost/", html: "index.html", scripts: ["keep.js", "common.js", "google.js", "site.js"] });
  open.push(p);
  // a click on a link would make the test DOM fetch the console: note whether the page itself stopped the link, then stop it here
  const seen: { prevented: boolean }[] = [];
  p.win.addEventListener("click", (e: any) => { seen.push({ prevented: e.defaultPrevented }); e.preventDefault(); });
  return { p, seen };
}
const sheetOpen = (p: Page) => { const m = p.win.document.getElementById("modal"); const s = p.win.document.getElementById("sheet"); return !!(m && !m.classList.contains("hidden")) || /Create my game|Your order/.test(String(s?.textContent ?? "")); };

describe("(a) every create button on the home page goes to the console", () => {
  test("index.html: #payBtn is a link to the console (the same address as the hero 'Free up to 10 people'), not a button", () => {
    const html = read("index.html");
    const pay = html.match(/<(a|button)\b[^>]*\bid="payBtn"[^>]*>/)!;
    expect(pay[1]).toBe("a");
    const href = pay[0].match(/href="([^"]*)"/)![1]!.replace(/&amp;/g, "&");
    expect(href).toMatch(CONSOLE);
    const hero = html.match(/<a class="btn lp-main" href="([^"]*)">Free up to 10 people<\/a>/)![1]!.replace(/&amp;/g, "&");
    expect(href).toBe(hero);
    // every main CTA (class btn) in the page is a link: to the console, or to a page that only explains (the video, the AI prompt); none opens a sign-up or order
    const ctas = [...html.matchAll(/<(a|button)\b[^>]*class="btn\b[^"]*"[^>]*>/g)].map((m) => m[0]);
    expect(ctas.length).toBeGreaterThanOrEqual(4);
    for (const c of ctas) {
      expect([c, c.startsWith("<a ")]).toEqual([c, true]);
      const h = (c.match(/href="([^"]*)"/)?.[1] ?? "").replace(/&amp;/g, "&");
      expect([c, CONSOLE.test(h) || h === "/demo.html" || h === "/ai-prompt.html"]).toEqual([c, true]);
    }
  });
  test("pressing #payBtn follows its console link and opens no sign-up sheet; the price card's buttons are console links too", async () => {
    const { p, seen } = await home();
    const pb = p.$("#payBtn");
    expect(pb.tagName).toBe("A"); expect(pb.getAttribute("href")).toMatch(CONSOLE);
    pb.click(); await new Promise((r) => setTimeout(r, 100));
    expect(seen.at(-1)).toEqual({ prevented: false }); // the page did not take the click over
    expect(sheetOpen(p)).toBe(false); expect(p.$("#frForm")).toBeFalsy(); expect(p.$("#coForm")).toBeFalsy();
    const cards = [...p.win.document.querySelectorAll(".pcta")] as any[];
    expect(cards.length).toBeGreaterThanOrEqual(1);
    for (const c of cards) { expect(c.tagName).toBe("A"); expect(c.getAttribute("href")).toMatch(CONSOLE); }
    cards[0].click(); await new Promise((r) => setTimeout(r, 100));
    expect(seen.at(-1)).toEqual({ prevented: false }); expect(sheetOpen(p)).toBe(false);
    expect(p.errors).toEqual([]);
  });
  test("the demo size (Start your demo game) also goes to the console, not to the site's own sign-in", async () => {
    const { p, seen } = await home();
    const sel = p.$("#pack"); sel.value = "demo"; sel.dispatchEvent(new p.win.Event("change", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 50));
    const demo = p.$("[data-demo]"); expect(demo.tagName).toBe("A"); expect(demo.getAttribute("href")).toMatch(CONSOLE);
    demo.click(); p.click("#payBtn"); await new Promise((r) => setTimeout(r, 100));
    expect(seen.map((s) => s.prevented)).toEqual([false, false]);
    expect(sheetOpen(p)).toBe(false);
    expect(p.errors).toEqual([]);
  });
});

describe("(b) no customer page or script loads Razorpay's checkout script", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const full = join(dir, f); return statSync(full).isDirectory() ? (f === "vendor" ? [] : files(full)) : [full]; });
  test("no .js file under apps/web/public names checkout.razorpay.com; no .html page has a script from it", () => {
    const all = files(PUB);
    const js = all.filter((f) => f.endsWith(".js"));
    expect(js.length).toBeGreaterThan(20);
    for (const f of js) expect([f, /checkout\.razorpay\.com/i.test(readFileSync(f, "utf8"))]).toEqual([f, false]);
    for (const f of all.filter((x) => x.endsWith(".html"))) expect([f, /<script[^>]*checkout\.razorpay\.com/i.test(readFileSync(f, "utf8"))]).toEqual([f, false]);
  });
  test("TB.pay with no IT Services page opens nothing: no script is added, and it answers with the console words", async () => {
    const { p } = await home();
    const before = p.win.document.querySelectorAll("script").length;
    let err: any = null;
    try { await p.win.TB.pay({ keyId: "rzp_x", orderId: "order_x", amount: 100, currency: "INR" }, "pay_0123456789abcdef", undefined); } catch (e) { err = e; }
    expect(err).not.toBeNull(); expect(err.message).toBe("Payments for this game are made in the console. Please open the console to pay.");
    expect(p.win.document.querySelectorAll("script").length).toBe(before);
    expect([...p.win.document.querySelectorAll("script")].some((s: any) => /razorpay/i.test(String(s.src)))).toBe(false);
    expect(p.win.Razorpay).toBeUndefined();
  });
});
