// Project CORP_TAMBOLA (status needs_confirmation), Housie organizer console, step 1: the reply check for the step-1 create and save.
// Version 1.17.17: a bug fix (PATCH) on 1.17.16. Change CHG-CORP-20261214-71 (PR 71, rebased as PR 74). Date 18 Dec 2026.
// WHAT IS CHECKED: the two server calls of step 1 (create a game, save its settings). A reply counts as saved only when the status is ok,
// the body is a JSON object, and it has ok:true. Checked here with bad replies: HTML with status 200, an empty 200, truncated JSON,
// a wrong-shape array, a wrong-shape object without ok, 429, 503 with HTML, a network error and a timeout.
// WHAT IS CHECKED ALSO: the reply must have ok exactly true (null, "banana", 0 and a missing field are failures).
// WHAT IS NOT CHECKED (plain, complete list): every other server call of the flow. Those keep the old reply handling (an empty 2xx counts
// as success on the save ones): the step 2 audience save, the step 3 prizes save, the step 4 brand and breaks save, the copy-payment-link
// request, the clone request, the "Let everyone in" request, publish, the people paste, the waiting-room decision and "let everyone in",
// the prize-given note, the rehearsal start and close, the dashboard reads (game info and paid state, claims, life, prizes, presence,
// game log, rehearsals, waiting list, people log, the co-host and team reads), the payments status, the AI size list and the terms page.
// PR 77 (1.17.18) covers all of them.
// Test fixtures are test-only: the organizer address is boss@example.com and the token is a fixed test value.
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
  "wrong shape 200 (no ok)": () => new Response('{"unexpected":true}', { status: 200, headers: J }),
  "200 with ok null": () => new Response('{"ok":null}', { status: 200, headers: J }),
  "200 with ok banana": () => new Response('{"ok":"banana"}', { status: 200, headers: J }),
  "200 with ok 0": () => new Response('{"ok":0}', { status: 200, headers: J }),
  "429 with JSON": () => new Response('{"error":"Daily limit reached from this network; try again after midnight UTC."}', { status: 429, headers: J }),
  "503 with HTML": () => new Response("<html>Service unavailable</html>", { status: 503, headers: H }),
  "network error": () => "network",
  "timeout": () => "timeout",
};
/** The two step-1 server calls. */
const SITES = [
  { name: "step-1 create (POST /api/z)", run: (F: any) => F.callStep1("POST", "/api/z", { id: "Eprobe12345", name: "x" }) },
  { name: "step-1 settings save (PATCH)", run: (F: any) => F.callStep1("PATCH", "/api/z/Eprobe12345/settings", { name: "y" }) },
];
const PLAIN_OK = /could not|did not answer|Daily limit|not configured/i;
const BAD_WORDS = /SyntaxError|Unexpected token|Failed to fetch|<html|\[object|undefined|JSON/i;

/** A page of the flow with every request answered by `fetchFn`. Returns the window. */
function makePage(url: string, fetchFn: (u: string, o?: any) => Promise<Response>) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt, PRIZE_HOUSES };
  win.ZC_CALL_MS = 50; // a timeout test takes 50 ms, not 20 s
  win.sessionStorage.setItem("ctz-org", "tokentest");
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchFn, win.sessionStorage, (globalThis as any).crypto);
  return win;
}
/** Requests matching `onlyPath` get the fault; every other request answers 404 JSON ("not in this test"). */
function faultFetch(fault: () => Response | "network" | "timeout", onlyPath: (p: string, m: string) => boolean) {
  return async (u: string, o: any = {}) => {
    const path = new URL(String(u), "http://localhost").pathname, method = String(o.method || "GET").toUpperCase();
    if (!onlyPath(path, method)) return new Response(JSON.stringify({ error: "not in this test" }), { status: 404, headers: J });
    const f = fault();
    if (f === "network") throw new TypeError("Failed to fetch");
    if (f === "timeout") return new Promise<Response>(() => {});
    return f;
  };
}

for (const [fname, fault] of Object.entries(FAULTS)) {
  for (const site of SITES) {
    test(`reply-check ${site.name} with ${fname}: the call fails, with a plain message`, async () => {
      const win = makePage("http://localhost/zc.html?flow=new", faultFetch(fault, (p) => p === "/api/z" || p === "/api/z/Eprobe12345/settings"));
      await until(() => !!win.ZFLOW);
      let failed = false, got: any = null;
      try { await site.run(win.ZFLOW); } catch (e: any) { failed = true; got = e; }
      expect(failed).toBe(true); // no false success
      const msg = String(got && got.message || "");
      expect(msg.length).toBeGreaterThan(20);
      expect(msg).not.toMatch(BAD_WORDS);
      if (fname === "429 with JSON") expect(msg).toMatch(/Daily limit/);
      else expect(msg).toMatch(PLAIN_OK);
    });
  }

  test(`reply-check step-1 save with ${fname}: the person is told, does not move on, keeps the typed answers`, async () => {
    const win = makePage("http://localhost/zc.html?flow=new", faultFetch(fault, (p, m) => p === "/api/z" && m === "POST"));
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
