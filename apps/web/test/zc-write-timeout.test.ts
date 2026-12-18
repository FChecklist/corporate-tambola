// Project CORP_TAMBOLA (status needs_confirmation), Housie 1.17.18 (PR 78), change CHG-CORP-20261214-72. Date 18 Dec 2026.
// Purpose: a WRITE that gets no answer in time must (a) be aborted, so the server cannot complete it later behind the person's back, and
// (b) say "Unknown", never "Not saved". Before this fix the request was not aborted (the race only stopped waiting), so a retry could repeat it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, type Page } from "./harness";

setDefaultTimeout(60_000);
const SCRIPTS = ["zc-mode.js", "consent.js", "zgame.js", "control.js", "zc.js"];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("a write with no answer in time is aborted and reported as Unknown (not Not saved)", async () => {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  let seenSignal: any = null;
  const p: Page = await openPage(w.world as any, {
    url: "http://localhost/zc?e=EABCDEF1", html: "zc.html", scripts: ["zgame.js", "control.js", "zc.js"], session: { "ctz-org": s.token, "ctz-aimsg": s.aiMessage },
    afterLoad: (win: any, f: string) => {
      if (f !== "zc.js") return;
      win.ZC_CALL_MS = 50; // the 40 s limit, shortened for the test
      const real = win.fetch;
      win.fetch = (u: any, o: any = {}) => {
        if (String(o.method || "GET").toUpperCase() !== "GET" && /\/api\/z\//.test(String(u))) { seenSignal = o.signal; return new Promise(() => {}); } // a write that never answers
        return real(u, o);
      };
    },
  });
  try {
    let err: any = null;
    try { await (p.win as any).__zcCall("POST", "/api/z/EABCDEF1/publish", {}); } catch (e) { err = e; }
    expect(err).not.toBe(null);
    expect(String(err && err.message)).toMatch(/Unknown/);
    expect(String(err && err.message)).toMatch(/before you try again/);
    expect(err && err.unknown).toBe(true);
    expect(seenSignal).not.toBe(null);
    expect(seenSignal.aborted).toBe(true); // the timed-out request is aborted (before the fix it was never aborted)
  } finally { await p.close(); }
});

// audit P05-B12 M-5: a write whose reply BODY stalls (headers arrive, the body never ends) is also cancelled after the time limit.
test("M-5: a write whose reply body stalls is cancelled and shown as Unknown after the time limit", async () => {
  const w = newWorld();
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  let seen: any = null;
  const p: Page = await openPage(w.world as any, {
    url: "http://localhost/zc?e=EABCDEF1", html: "zc.html", scripts: ["zgame.js", "control.js", "zc.js"], session: { "ctz-org": s.token, "ctz-aimsg": s.aiMessage },
    afterLoad: (win: any, f: string) => {
      if (f !== "zc.js") return;
      win.ZC_CALL_MS = 50;
      const real = win.fetch;
      win.fetch = (u: any, o: any = {}) => {
        if (String(o.method || "GET").toUpperCase() !== "GET" && /\/api\/z\//.test(String(u))) {
          seen = o.signal;
          return Promise.resolve({ ok: true, status: 200, headers: new Map(), json: () => new Promise(() => {}), text: () => new Promise(() => {}) });
        }
        return real(u, o);
      };
    },
  });
  try {
    const outcome = await Promise.race([
      (p.win as any).__zcCall("POST", "/api/z/EABCDEF1/publish", {}).then(() => "resolved", (e: any) => e),
      new Promise((r) => setTimeout(() => r("hung"), 3000)),
    ]);
    expect(outcome).not.toBe("hung"); // fails on the previous head: the body read has no limit
    expect(String(outcome && outcome.message)).toMatch(/Unknown/);
    expect(seen && seen.aborted).toBe(true);
  } finally { await p.close(); }
});
