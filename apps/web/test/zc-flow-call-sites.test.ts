// Project CORP_TAMBOLA (status needs_confirmation), Housie organizer console: the reply check for EVERY server call of the flow.
// Version 1.17.18 (PR 78). Change CHG-CORP-20261214-72. Date 18 Dec 2026.
// WHAT THIS TEST DOES
// 1. Scans every flow file for the server calls (call( and Z.call( ) and every fetch( ). It fails if:
//    - a server call declares no reply field (its 4th argument must be a non-empty array of field names);
//    - a fetch( appears anywhere except the two allowed places in pack/zc-flow.js (the one reply check and the payments status race);
//    so a new server call added without the check fails this test.
// 2. Runs every declared field set through the reply check with bad replies (HTML 200, empty 200, truncated JSON, wrong shape,
//    429, 503, network error, timeout): each one must fail with a plain sentence, never a success.
// 3. Page level: a wrong-shape game-info reply must not make the dashboard show the game as paid or published.
// NOT COVERED by the field check (names, exact; counts are asserted by the UNCHECKED test below, and a count may not rise):
//  - apps/web/public/zc.js 98 (the previous console: 87 call( and 11 fetch(), see the ZC_UNCHECKED_SITES test);
//  - v2.js 26, zgame.js 11, control.js 6, blackbox.js 6, rum.js 2, guide.js 2, autoupdate.js 1, lang/ui.js 1, pwa.js 1, gamelog.js 1, zc-mode.js 1
//    (scripts the console page zc.html and the game-log page gamelog.html load; total 156 with zc.js);
//  - the terms reply (K1), read only where the consent loader exists; its field name is not verified against an endpoint;
//  - the field names of the team, summary and people-list replies: spot-checked against the server, not line by line.
// Presence-only: a field present with a null value passes (only ok is checked for its value).
import { expect, setDefaultTimeout, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(60_000);
const PUB = join(import.meta.dir, "../public");
const FLOW_FILES = ["pack/zc-flow.js", "zc-flow-tambola.js", "zc-flow-prizes.js", "zc-flow-roles.js", "zc-flow-game.js", "consent.js", "zc-mode.js", "trynew.js"];
const read = (f: string) => readFileSync(join(PUB, f), "utf8");
const src = ["consent.js", "zc-flow-game.js", "pack/zc-flow.js"].map(read).join("\n");

/** Finds the argument list of each standalone or Z. call( and checks its 4th argument is a non-empty array literal of strings. */
function callSites(text: string) {
  const out: { args: string; need: string[] | null; method: string }[] = [];
  const re = /(?:Z\.|^|[^A-Za-z0-9_.$])(call)\(/gm; let m;
  while ((m = re.exec(text))) {
    const head = text.slice(Math.max(0, m.index - 12), m.index + m[0].length);
    if (/function\s+call\($/.test(head)) continue; // the definition, not a call
    const open = m.index + m[0].length - 1;
    const stack = ["p"]; let mode = "code", quote = "", commas: number[] = []; let i = open + 1;
    for (; i < text.length; i++) {
      const c = text[i];
      if (mode === "str") { if (c === "\\") i++; else if (c === quote) mode = "code"; continue; }
      if (mode === "tpl") { if (c === "\\") { i++; continue; } if (c === "`") { mode = "code"; continue; } if (c === "$" && text[i + 1] === "{") { stack.push("t"); mode = "code"; i++; continue; } continue; }
      if (c === '"' || c === "'") { mode = "str"; quote = c; continue; }
      if (c === "`") { mode = "tpl"; continue; }
      if (c === "(" || c === "[" || c === "{") { stack.push(c === "{" ? "k" : c === "[" ? "b" : "p"); continue; }
      if (c === ")" || c === "]" || c === "}") { const top = stack[stack.length - 1]; if (c === "}" && top === "t") { stack.pop(); mode = "tpl"; continue; } stack.pop(); if (stack.length === 0) break; continue; }
      if (c === "," && stack.length === 1) commas.push(i);
    }
    const args = text.slice(open + 1, i);
    const method = (args.match(/^\s*"(GET|POST|PATCH|DELETE)"/) || [])[1] || "(passed through)";
    let need: string[] | null = null;
    if (method === "(passed through)" && commas.length >= 3 && /,\s*need\s*$/.test(text.slice(open + 1, i))) need = ["(declared by the caller)"]; // a wrapper that passes its caller's field list on
    else if (commas.length >= 3) { const lit = text.slice(commas[2] + 1, i).trim(); const mm = lit.match(/^\[((?:\s*"[A-Za-z0-9_]+"\s*,?)+)\]$/); need = mm ? [...mm[1].matchAll(/"([A-Za-z0-9_]+)"/g)].map((x) => x[1]) : null; }
    out.push({ args: args.slice(0, 80), need, method });
  }
  return out;
}
/** Finds every fetch( in a file. */
const fetchCount = (text: string) => [...text.matchAll(/(^|[^A-Za-z0-9_.$])fetch\(/gm)].length;

test("every server call in the flow declares its reply field (a non-empty field list)", () => {
  const bad: string[] = [];
  let total = 0;
  for (const f of FLOW_FILES) {
    for (const c of callSites(read(f))) {
      total++;
      if (!c.need || c.need.length === 0) bad.push(f + ": " + c.method + " " + c.args);
    }
  }
  expect(bad).toEqual([]);
  expect(total).toBeGreaterThan(30); // the scan found the calls (guards against an empty scan)
});

test("no fetch() outside the two checked places: the reply check itself, and the payments status read", () => {
  const counts: Record<string, number> = {};
  for (const f of FLOW_FILES) { const n = fetchCount(read(f)); if (n) counts[f] = n; }
  // pack/zc-flow.js: fetchWithLimit (the one request) and the payments status read (passed through readReply)
  expect(counts).toEqual({ "pack/zc-flow.js": 2 });
  expect(read("pack/zc-flow.js")).toMatch(/Promise\.race\(\[fetch\(BASE \+ "\/api\/payments\/status"\)[\s\S]{0,300}readReply\(r, \["viaConsole"\]\)/);
});

const FAULTS: Record<string, () => Response | "network" | "timeout"> = {
  "html 200 (captive portal)": () => new Response("<html><body>Sign in</body></html>", { status: 200, headers: { "content-type": "text/html" } }),
  "empty 200": () => new Response("", { status: 200 }),
  "truncated JSON 200": () => new Response('{"ok":true,"dra', { status: 200, headers: { "content-type": "application/json" } }),
  "wrong shape 200 (array)": () => new Response('["ok"]', { status: 200, headers: { "content-type": "application/json" } }),
  "wrong shape 200 (object without the fields)": () => new Response('{"unexpected":true}', { status: 200, headers: { "content-type": "application/json" } }),
  "429 with JSON": () => new Response('{"error":"Daily limit reached from this network; try again after midnight UTC."}', { status: 429, headers: { "content-type": "application/json" } }),
  "503 with HTML": () => new Response("<html>Service unavailable</html>", { status: 503, headers: { "content-type": "text/html" } }),
  "network error": () => "network",
  "timeout": () => "timeout",
};
function makePage(url: string, fetchFn: (u: string, o?: any) => Promise<Response>) {
  const win: any = new Window({ url });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt: (ms: number) => Math.floor(ms / 3000), PRIZE_HOUSES };
  win.ZC_CALL_MS = 50;
  win.sessionStorage.setItem("ctz-org", "tokentest");
  for (const k of ["Uint8Array", "crypto", "Intl", "Date", "Math", "JSON", "Set", "Promise", "Number", "String", "Array", "Object", "URLSearchParams", "setTimeout"]) if ((win as any)[k] === undefined) (win as any)[k] = (globalThis as any)[k];
  new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchFn, win.sessionStorage, (globalThis as any).crypto);
  return win;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// the field sets the scan found, each one checked against every fault through the page's own call()
const NEEDS = (() => {
  const set = new Map<string, string[]>();
  for (const f of FLOW_FILES) for (const c of callSites(read(f))) if (c.need && !c.need[0].startsWith("(")) set.set(JSON.stringify(c.need), c.need);
  return [...set.values()];
})();
for (const [fname, fault] of Object.entries(FAULTS)) {
  test(`every declared reply field set refuses a ${fname} reply, with a plain message`, async () => {
    const win = makePage("http://localhost/zc.html?flow=new", async () => {
      const f = fault();
      if (f === "network") throw new TypeError("Failed to fetch");
      if (f === "timeout") return new Promise<Response>(() => {});
      return f;
    });
    await wait(5);
    for (const need of NEEDS) {
      let failed = false, msg = "";
      try { await win.ZFLOW.call("GET", "/api/z/Eprobe/info", undefined, need); } catch (e: any) { failed = true; msg = String(e && e.message || ""); }
      expect(failed).toBe(true); // no false success for field set ${need.join(",")}
      expect(msg.length).toBeGreaterThan(20);
      expect(msg).not.toMatch(/SyntaxError|Unexpected token|Failed to fetch|<html|\[object|undefined/i);
    }
  });
}

test("a game-info reply of the wrong shape does not make the game paid or published on the dashboard", async () => {
  const win = makePage("http://localhost/zc.html?flow=new&e=Eprobe", async (u: string) => {
    if (/\/info$/.test(new URL(u, "http://localhost").pathname)) return new Response('{"unexpected":true,"unpaid":false}', { status: 200, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ error: "not in this test" }), { status: 404, headers: { "content-type": "application/json" } });
  });
  await wait(120);
  const st = win.ZFLOW.state;
  expect(st.info).toBeFalsy();
  expect(st.raw).toBeFalsy();
  expect(st.view === "dash").toBe(false);
});

// 18 Dec 2026 (audit P05-A10 F4): zc.js (the previous console) is the fallback for demo, pass, quick, quickform, new, cap, do, k and api
// links, for games that need a manual start or host-called numbers, and for games that are live now (zc-mode.js). Its request helper
// does not check the reply (an empty 2xx counts as success), so it is NOT covered by the check above. This test counts its sites and
// fails if the count rises, so a new unchecked site cannot appear without a decision. ZC_UNCHECKED_SITES is the recorded count.
const ZC_UNCHECKED_SITES = 98; // 87 call( sites and 11 fetch( sites in apps/web/public/zc.js, counted 18 Dec 2026
test("zc.js (the previous console, the fallback for some links and games) does not grow its unchecked call sites", () => {
  const z = read("zc.js");
  const calls = [...z.matchAll(/(^|[^A-Za-z0-9_.$])call\(/g)].length;
  const fetches = [...z.matchAll(/(^|[^A-Za-z0-9_.$])fetch\(/g)].length;
  expect(calls + fetches).toBeLessThanOrEqual(ZC_UNCHECKED_SITES);
});

// 18 Dec 2026 (audit P05-A11 F2): every script the console page (zc.html) and the game-log page (gamelog.html) load is counted here.
// The checked files (the new game screens) are covered by the scan above. The others are NOT checked, and each one's count is recorded
// below. A count that rises, or a new script with requests that is not listed, fails this test.
const UNCHECKED_RECORD: Record<string, number> = {
  "zc.js": 98, "v2.js": 26, "zgame.js": 11, "control.js": 6, "blackbox.js": 6, "rum.js": 2, "guide.js": 2,
  "gamelog.js": 1, "zc-mode.js": 1, "autoupdate.js": 1, "lang/ui.js": 1, "pwa.js": 1,
  "consent.js": 0, "idlist.js": 0, "keep.js": 0, "lang/hi.js": 0, "prize-planner.js": 0, "trynew.js": 0, "zc-flow-game.js": 0,
};
const PAGE_SCRIPTS_CHECKED = ["pack/zc-flow.js", "zc-flow-tambola.js", "zc-flow-prizes.js", "zc-flow-roles.js"];
const REQUEST_SITE = /(fetch|call|api|sendBeacon|XMLHttpRequest)\(|XMLHttpRequest|sendBeacon/g;
test("the scripts the console and game-log pages load: unchecked request sites do not grow, and no new script with requests appears", () => {
  const problems: string[] = [];
  for (const f of Object.keys(UNCHECKED_RECORD)) {
    const n = (read(f).match(REQUEST_SITE) || []).length;
    if (n > UNCHECKED_RECORD[f]) problems.push(`${f}: ${n} request sites, recorded ${UNCHECKED_RECORD[f]}`);
  }
  // every script the two pages load (zc.html, gamelog.html) must be checked or recorded above
  const loaded = [...new Set([...read("zc.html").matchAll(/src="\/([^"]+)"/g), ...read("gamelog.html").matchAll(/src="\/([^"]+)"/g)].map((m) => m[1]))];
  for (const g of loaded) {
    if (Object.keys(UNCHECKED_RECORD).includes(g) || PAGE_SCRIPTS_CHECKED.includes(g)) continue;
    problems.push(g + ": loaded by a page but not listed in the scan test");
  }
  expect(problems).toEqual([]);
});
