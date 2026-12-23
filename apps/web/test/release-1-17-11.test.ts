// 1.17.11 (UAT bug-fix batch, 7 Dec 2026): (a) /ai-prompt carries the page security headers; (b) F4: a game is "paid" only when the server says paid:true;
// (c) the letters USD are not in AI-assistant texts (US$ instead); (d) "More about how it works" tap target >= 24px; (f) owner-visits input no wider than a phone;
// (g) country code "A1" gives INR (same as the console); (h) quick setup shows only three occasions (the other four hidden, not removed).
// FALSIFIED BY (each tried, then restored): ai-prompt row removed from PAGES; statusOf fall-through back to "paid"; "US$" back to "USD"; .lp-more min-height removed;
// #jid rule removed; regex back to [A-Z][A-Z0-9]; occasion "HIDE" flag removed.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";
import { ticketsFor } from "../../../packages/beacon/src/game";
import { currencyByCountry } from "../../edge/src/visitor-currency";

const ROOT = join(import.meta.dir, "../../..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("1.17.11 (a) /ai-prompt has the page security headers", () => {
  test("after a build the _headers file gives /ai-prompt and /ai-prompt.html a Content-Security-Policy and nosniff", () => {
    const r = Bun.spawnSync([process.execPath, "pages/build.mjs"], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
    expect(r.exitCode).toBe(0);
    const h = read("pages/public/_headers");
    for (const p of ["/ai-prompt.html", "/ai-prompt"]) {
      const block = h.split(/\n(?=\S)/).find((b) => b.split("\n")[0]!.trim() === p) ?? "";
      expect([p, /Content-Security-Policy: default-src/.test(block), /X-Content-Type-Options: nosniff/.test(block)]).toEqual([p, true, true]);
    }
  }, 60000);
});

describe("1.17.11 (b) F4: paid only when the server says so", () => {
  const src = ["zc-flow-game.js", "pack/zc-flow.js"].map((f) => read("apps/web/public/" + f)).join("\n");
  const statusOf = () => {
    const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=EABCDEF" });
    win.document.body.innerHTML = '<main id="app"></main>';
    win.ZG = { roundAt: (ms: number) => Math.floor(ms / 3000), PRIZE_HOUSES, ticketsFor };
    win.sessionStorage.setItem("ctz-org", "ctk_" + "0".repeat(48));
    const fakeFetch = async () => ({ ok: true, json: async () => ({}) });
    new Function("window", "document", "location", "fetch", "sessionStorage", src)(win, win.document, win.location, fakeFetch, win.sessionStorage);
    return win.ZFLOW.statusOf as (raw: any, f: any, now: number) => string;
  };
  const NOW = Date.UTC(2026, 11, 7, 6, 30), HOUR = 3600000;
  const base = { startMs: NOW + 5 * HOUR, gameMinutes: 60 };
  test("no paid flag and no unpaid flag is NOT paid; paid:true is paid; unpaid:true is pending; demo is free", () => {
    const S = statusOf();
    expect(S({ ...base }, {}, NOW)).toBe("pending");
    expect(S({ ...base, paid: false }, {}, NOW)).toBe("pending");
    expect(S({ ...base, paid: true }, {}, NOW)).toBe("paid");
    expect(S({ ...base, unpaid: true }, {}, NOW)).toBe("pending");
    expect(S({ ...base, demo: true }, {}, NOW)).toBe("free");
    expect(S({ ...base, paid: true }, {}, NOW + 5 * HOUR + 600000)).toBe("live"); // the other statuses are unchanged
    expect(S({ ...base, paid: true, cancelled: true }, {}, NOW)).toBe("cancelled");
  });
});

describe("1.17.11 wording and sizes", () => {
  test("(c) the AI assistant texts say US$, not the letters USD", () => {
    expect(read("apps/edge/src/ai-go.ts")).toContain("(about US$ ${price(n, \"USD\").total})");
    const l = read("apps/edge/src/ai-link.ts");
    expect(l).toContain("no GST is added / US$): ");
    expect(l).toContain("/ US$ ${price(n, \"USD\").total}");
    expect(l).not.toMatch(/\/ USD[ )]/);
  });
  test("(d) the 'More about how it works' link is at least 44px tall (24px until the 23 Dec 2026 audit, REG-S0482)", () => {
    expect(read("apps/web/public/landing.css")).toMatch(/\.lp-more\{[^}]*min-height:44px/);
  });
  test("(f) the owner-visits id box is never wider than the screen", () => {
    expect(read("apps/web/public/owner-visits.html")).toMatch(/#jid\{max-width:100%;box-sizing:border-box\}/);
  });
});

describe("1.17.11 (g) country code A1 is unknown, so INR (same as the console)", () => {
  test("A1, B2 and other letter-digit codes give INR; real countries are unchanged", () => {
    for (const c of ["A1", "a1", "B2", "1A", "T1", "XX", "", "garbage"]) expect([c, currencyByCountry(c)]).toEqual([c, "INR"]);
    expect(currencyByCountry("IN")).toBe("INR"); expect(currencyByCountry("US")).toBe("USD"); expect(currencyByCountry("AE")).toBe("USD");
    const consoleRule = /^[A-Z]{2}$/; // the console's own rule (functions/_lib/pay-core.ts)
    for (const c of ["A1", "US", "IN", "ZZ"]) expect([c, currencyByCountry(c) === "INR"]).toEqual([c, !consoleRule.test(c) || c === "IN" || c === "XX" || c === "T1"]);
  });
});

describe("1.17.11 (h) quick setup shows three occasions; the other four are hidden, not removed", () => {
  test("the quick setup occasion list uses the 1.17.9 hide list", () => {
    const z = read("apps/web/public/zc.js");
    expect(z).toContain('grp("occ", "Occasion", OCC_ORDER.map((o) => [o, OCC_SHOWN[o] || occLabel(o), OCC_SHOWN[o] ? undefined : "HIDE"]))');
    expect(z).toContain("Hidden by owner order. Do not unhide until the owner approves.");
    expect(z).not.toContain('grp("occ", "Occasion", OCC.map(');
  });
});

describe("1.17.11 (b) the real Worker says paid:true for a paid game (organizer side) and never for an unpaid or draft game", () => {
  test("GET /api/z/:id/info", async () => {
    const { newWorld, roundAt, T } = await import("./harness");
    const w = newWorld();
    const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
    expect((await w.api("POST", "/api/z", { id: "EPAID01", name: "Diwali party", startRound: roundAt(T) + 1200, callSeconds: 12, cap: 10, verify: "id" }, s.token)).status).toBe(200);
    const info = async () => w.json(await w.api("GET", "/api/z/EPAID01/info", undefined, s.token));
    const draft = await info(); expect(draft.draft).toBe(true); expect(draft.paid).toBeUndefined();
    expect((await w.api("POST", "/api/z/EPAID01/publish", { email: "boss@acme.com", phone: "98765 43210" }, s.token)).status).toBe(200);
    const pend = await info(); expect(pend.unpaid).toBe(true); expect(pend.paid).toBeUndefined();
    w.world.raw.prepare("UPDATE engagement SET pack=100 WHERE id=?").run("EPAID01");
    const paid = await info(); expect(paid.paid).toBe(true); expect(paid.unpaid).toBeUndefined();
    const anon = await w.json(await w.api("GET", "/api/z/EPAID01/info"));
    expect(anon.paid).toBeUndefined(); // no organizer key: the server does not say, so the page never counts it as paid
  });
});

describe("1.17.11 (b) the Co-host answer also says paid:true for a paid game", () => {
  test("worker.ts: the Co-host info answer carries paid:true when the game is not unpaid", () => {
    expect(read("apps/edge/src/worker.ts")).toContain('payment, ...(!unpaid ? { paid: true } : {})');
  });
});
