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
    expect(seenSignal.aborted).toBe(true); // fails today: the request is never aborted
  } finally { await p.close(); }
});
