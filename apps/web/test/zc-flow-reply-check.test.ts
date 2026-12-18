// Project CORP_TAMBOLA (status needs_confirmation), Housie organizer console, ONE reply check for every server call in the flow.
// Version 1.17.17: a bug fix (PATCH) on 1.17.16. Change CHG-CORP-20261214-71 (PR 71, rebased as PR 74). Date 18 Dec 2026.
// Purpose (audit P05-A6, M-1): a reply that is not the expected reply must never count as a success. This test runs every server call
// site of the flow through a set of bad replies (HTML with status 200, an empty 200, truncated JSON, wrong-shape JSON, 429, 503,
// a network error, a timeout) and checks: the call fails, the message is plain (no browser or parser text), and on the step-1 save the
// page does not move on and keeps the typed answers.
// Test fixtures are test-only: the organizer address is boss@example.com and the token is a fixed test value.
// Known residual, stated on purpose: a 200 JSON object that has no declared fields is accepted by a call that declares none
// (GET info, the terms, payments status). The calls that change a game (create, settings) must answer { ok: true }.
import { expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(60_000);
const PUB = join(import.meta.dir, "../public");
const src = ["consent.js", "zc-flow-game.js", "pack/zc-flow.js"].map((f) => readFileSync(join(PUB, f), "utf8")).join("\n");
const GEN = 1692803367;
const roundAt = (ms: number) => Math.floor((ms / 1000 - GEN) / 3) + 1;
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean, tries = 150) { for (let i = 0; i < tries && !cond(); i++) await wait(); }
const J = { "content-type": "application/json" };
const H = { "content-type": "text/html" };

/** The bad replies. Each is made fresh for every call. "network" and "timeout" are handled by the fetch itself. */
const FAULTS: Record<string, () => Response | "network" | "timeout"> = {
  "html 200 (captive portal)": () => new Response("<html><body>Sign in to the Wi-Fi</body></html>", { status: 200, headers: H }),
  "empty 200": () => new Response("", { status: 200, headers: J }),
  "truncated JSON 200": () => new Response('{"ok":true,"dra', { status: 200, headers: J }),
  "wrong shape 200 (array)": () => new Response('["ok"]', { status: 200, headers: J }),
  "wrong shape 200 (no fields)": () => new Response('{"unexpected":true}', { status: 200, headers: J }),
  "429 with JSON": () => new Response('{"error":"Daily limit reached from this network; try again after midnight UTC."}', { status: 429, headers: J }),
  "503 with HTML": () => new Response("<html>Service unavailable</html>", { status: 503, headers: H }),
  "network error": () => "network",
  "timeout": () => "timeout",
};
/** The server calls of the flow. `need` is the field list a reply must have (the call's own rule when not given). */
type Site = { name: string; method: string; path: string; body?: unknown; need?: string[]; direct?: boolean };
const SITES: Site[] = [
  { name: "step-1 create (POST /api/z)", method: "POST", path: "/api/z", body: { id: "Eprobe12345", name: "x" } },
  { name: "settings save (PATCH)", method: "PATCH", path: "/api/z/Eprobe12345/settings", body: { name: "y" } },
  { name: "game info (GET)", method: "GET", path: "/api/z/Eprobe12345/info" },
  { name: "AI manifest (needs packs)", method: "GET", path: "/api/z/ai-manifest", need: ["packs"], direct: true },
  { name: "terms K1 (read as one reply)", method: "GET", path: "/terms/K1", direct: true },
  { name: "payments status (read as one reply)", method: "GET", path: "/api/payments/status", direct: true },
];
const effectiveNeed = (s: Site) => s.need ?? (s.method === "PATCH" || (s.method === "POST" && s.path === "/api/z") ? ["ok"] : []);
const PLAIN_OK = /could not|did not answer|Daily limit|Could not do that|not configured/i;
const BAD_WORDS = /SyntaxError|Unexpected token|Failed to fetch|<html|\[object|undefined|JSON/i;

/** A page of the flow with every request answered by `fetchFn`. Returns the window. */
function makePage(url: string, fetchFn: (u: string, o?: any) => Promise<Response>) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.ZC_CALL_MS = 50; // a timeout test takes 50 ms, not 20 s
  win.sessionStorage.setItem("ctz-org", "tokentest");
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout", "AbortController", "DOMException"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchFn, win.sessionStorage, (globalThis as any).crypto);
  return win;
}
/** Every request answered with the fault, except the ones named in `other` (those answer 404 JSON, a plain "not in this test"). */
function faultFetch(fault: () => Response | "network" | "timeout", onlyPath?: (p: string, m: string) => boolean) {
  return async (u: string, o: any = {}) => {
    const path = new URL(String(u), "http://localhost").pathname, method = String(o.method || "GET").toUpperCase();
    if (onlyPath && !onlyPath(path, method)) return new Response(JSON.stringify({ error: "not in this test" }), { status: 404, headers: J });
    const f = fault();
    if (f === "network") throw new TypeError("Failed to fetch");
    if (f === "timeout") return new Promise<Response>((_, no) => { (o.signal as any)?.addEventListener?.("abort", () => no(new Error("aborted"))); });
    return f;
  };
}

for (const [fname, fault] of Object.entries(FAULTS)) {
  for (const site of SITES) {
    test(`reply-check ${site.name} with ${fname}: the call fails, with a plain message`, async () => {
      const fetchFn = faultFetch(fault, (p) => p === site.path || (site.direct && p === site.path));
      const win = makePage("http://localhost/zc.html?flow=new", fetchFn);
      await until(() => !!win.ZFLOW);
      const F = win.ZFLOW;
      expect(typeof F.call).toBe("function");
      expect(typeof F.readReply).toBe("function");
      const attempt = site.direct
        ? F.fetchWithLimit("http://localhost" + site.path, {}).then((r: Response) => F.readReply(r, site.need))
        : F.call(site.method, site.path, site.body);
      let got: any = null, failed = false;
      try { got = await attempt; } catch (e: any) { failed = true; got = e; }
      const mustFail = fname !== "wrong shape 200 (no fields)" || effectiveNeed(site).length > 0;
      if (mustFail) {
        // no false success: the reply is not taken as confirmed
        expect(failed).toBe(true);
        const msg = String(got && got.message || "");
        expect(msg.length).toBeGreaterThan(20);
        expect(msg).not.toMatch(BAD_WORDS);
        if (fname === "429 with JSON") expect(msg).toMatch(/Daily limit/);
        else expect(msg).toMatch(PLAIN_OK);
      } else {
        // the one accepted residual: a 200 JSON object without declared fields, on a call that declares none
        expect(failed).toBe(false);
      }
    });
  }

  test(`reply-check step-1 save with ${fname}: the person is told, does not move on, keeps the typed answers`, async () => {
    const fetchFn = faultFetch(fault, (p, m) => p === "/api/z" && m === "POST");
    const win = makePage("http://localhost/zc.html?flow=new", fetchFn);
    await until(() => !!win.document.querySelector("#zf-date"));
    const text = () => String(win.document.getElementById("app")?.textContent ?? "").replace(/\s+/g, " ");
    const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const set = (sel: string, v: string) => { const el = win.document.querySelector(sel); el.value = v; el.dispatchEvent(new win.Event("change", { bubbles: true })); };
    set("#zf-date", day); set("#zf-time", "18:00");
    win.document.querySelector('[data-occ="Office online party"]').click();
    win.document.querySelector("#zf-save1").click();
    await until(() => PLAIN_OK.test(text()) || /could not read/i.test(text()));
    expect(text()).not.toMatch(/Invite people with just an ID/);
    expect(text()).not.toMatch(/Saved/);
    expect(text()).not.toMatch(BAD_WORDS);
    expect(PLAIN_OK.test(text()) || /could not read/i.test(text())).toBe(true);
    expect(win.document.querySelector("#zf-date").value).toBe(day);
    expect(win.document.querySelector("#zf-save1").disabled).toBe(false);
  });
}
