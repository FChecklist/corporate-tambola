// The sign-in page's hand-off from the master console: the console makes a one-time link for a signed-in person; the game's own page redeems it and opens that game's own screen.
// (The link is made by POST /api/console/handoff; here the row is written directly so this file tests the PAGE and the redeem route together.)
import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { createHash } from "node:crypto";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";

setDefaultTimeout(30_000);
const CALL_SECONDS = 12, BASE_CAP = 10; // this game's own settings (the port script rewrites this line)
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

async function setup() {
  const w = newWorld({ CONSOLE_PUBKEYS: "k1:" + "A".repeat(43) });
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  const START = roundAt(T) + 1200;
  for (const id of ["HAND-1", "HAND-2"]) expect((await w.api("POST", "/api/z", { id, startRound: START, callSeconds: CALL_SECONDS, cap: BASE_CAP }, s.token)).status).toBe(200);
  const org = (w.world.raw.prepare("SELECT org FROM engagement WHERE id='HAND-1'").get() as any).org as string;
  const link = (eid: string, kind = "master", ttl = 60_000) => { const t = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join(""); w.world.raw.prepare("INSERT INTO console_handoff(token_hash,eid,kind,org,created_by,expires_ms) VALUES(?,?,?,?,?,?)").run(sha("handoff|" + t), eid, kind, org, "c:test", T + ttl); return t; };
  return { w, link };
}
const visit = async (w: Awaited<ReturnType<typeof setup>>["w"], url: string) => { const p = await openPage(w.world, { url: "http://localhost" + url, html: "signin.html", scripts: ["signin.js"], session: {} }); open.push(p); return p; };

test("hand-off: the page redeems the one-time link, keeps a key for that game in this tab only, and goes to that game's own screen; the token leaves the address bar", async () => {
  const { w, link } = await setup();
  const t = link("HAND-1");
  const p = await visit(w, `/signin?t=${t}&go=console&e=HAND-1`);
  await new Promise((r) => setTimeout(r, 600));
  expect(p.win.location.search).toBe("?e=HAND-1");
  expect(p.win.location.pathname).toContain("zc");
  const key = p.win.sessionStorage.getItem("ctz-org") as string;
  expect(key).toMatch(/^ctk_[0-9a-f]{48}$/);
  expect((await w.api("GET", "/api/z/HAND-1/summary", undefined, key)).status).toBe(200);
  expect((await w.api("GET", "/api/z/HAND-2/summary", undefined, key)).status).toBe(403); // the key is for the one game
  expect((await w.api("GET", "/api/history", undefined, key)).status).toBe(403);
  const row = w.world.raw.prepare("SELECT eid, label, expires_ms FROM organizer_key WHERE label='console'").get() as any;
  expect(row.eid).toBe("HAND-1"); expect(row.expires_ms - T).toBe(16 * 3600_000);
});

test("hand-off: opening the link twice, or after a minute, opens nothing and says so; no key is kept", async () => {
  const { w, link } = await setup();
  const t = link("HAND-1");
  const first = await visit(w, `/signin?t=${t}&go=console&e=HAND-1`);
  await new Promise((r) => setTimeout(r, 500));
  expect(first.win.sessionStorage.getItem("ctz-org")).toBeTruthy();
  const again = await visit(w, `/signin?t=${t}&go=console&e=HAND-1`);
  await again.waitFor((x: string) => /has run out/.test(x));
  expect(again.win.sessionStorage.getItem("ctz-org")).toBeFalsy();
  const old = link("HAND-2", "master", -1000);
  const late = await visit(w, `/signin?t=${old}&go=console&e=HAND-2`);
  await late.waitFor((x: string) => /has run out/.test(x));
  expect(late.win.sessionStorage.getItem("ctz-org")).toBeFalsy();
});

test("the ordinary sign-in page is unchanged: without go=console it still shows the 'Sign me in' button and redeems nothing by itself", async () => {
  const { w } = await setup();
  const p = await visit(w, "/signin?t=" + "0".repeat(48));
  await p.waitFor((x: string) => /Press the button to sign in/.test(x));
  expect(p.win.sessionStorage.getItem("ctz-org")).toBeFalsy();
  const q = await visit(w, "/signin?t=" + "0".repeat(48) + "&go=console&e=not a game!");
  await q.waitFor((x: string) => /Press the button to sign in/.test(x)); // an invalid game name is not a hand-off
});

// 1.17.8 (RCA ops-register audit-reports/2026-12-06/handoff-identity-rca.md): a browser that once typed a test contact e-mail must not label or prefill a console session with it.
// FALSIFIED BY: removing "ctz-email" from keep.js TAB (the console tab reads the device's old address again), or the signin.js hand-off not clearing it.
test("1.17.8 hand-off: an old contact e-mail kept on the device is never shown as 'signed in' nor prefilled in the console tab; the device's own copy is left alone", async () => {
  const { w, link } = await setup();
  const org = (w.world.raw.prepare("SELECT org FROM engagement WHERE id='HAND-1'").get() as any).org as string;
  w.world.raw.prepare("DELETE FROM kv WHERE k=?").run(`orgmail/${org}`); // whoami knows no e-mail for this account
  const OLD = "test.organizer250@example.com";
  const seed = (win: any, f: string) => { if (f === "keep.js") { win.localStorage.setItem("ctz-email", OLD); win.localStorage.setItem("ctz-org", "ctk_" + "0".repeat(48)); win.sessionStorage.setItem("ctz-email", OLD); win.sessionStorage.setItem("ctz-login-email", OLD); } };
  const t = link("_new_");
  const p = await openPage(w.world, { url: `http://localhost/signin?t=${t}&go=console&e=_new_`, html: "signin.html", scripts: ["signin.js"], session: {}, afterLoad: seed }); open.push(p);
  await new Promise((r) => setTimeout(r, 600));
  const key = p.win.sessionStorage.getItem("ctz-org") as string;
  expect(key).toMatch(/^ctk_[0-9a-f]{48}$/);
  expect(p.win.CTK.get("ctz-org")).toBe(key);
  expect([p.win.sessionStorage.getItem("ctz-email"), p.win.sessionStorage.getItem("ctz-login-email")]).toEqual([null, null]);
  expect(p.win.CTK.get("ctz-email") || "").toBe("");
  expect(p.win.localStorage.getItem("ctz-email")).toBe(OLD); // the device's own sign-in data is not touched
  expect(await w.json(await w.api("GET", "/api/whoami", undefined, key))).toEqual({ kind: "master" });
  // the console tab's game screen: the header and the contact box carry no old address
  const zc = await openPage(w.world, { url: "http://localhost/zc.html?new=1&flow=old", html: "zc.html", scripts: ["zgame.js", "idlist.js", "control.js", "zc.js"], session: { "ctz-org": key, "ctz-tab": "1" }, afterLoad: (win: any, f: string) => { if (f === "keep.js") win.localStorage.setItem("ctz-email", OLD); } });
  open.push(zc);
  await new Promise((r) => setTimeout(r, 900));
  expect(zc.html()).not.toContain(OLD);
  expect(zc.win.CTK.get("ctz-email") || "").toBe("");
  zc.win.CTK.set("ctz-email", "new@acme.com"); // publishing in the tab keeps the typed address for this tab only and does not end the tab
  expect([zc.win.sessionStorage.getItem("ctz-tab"), zc.win.localStorage.getItem("ctz-email"), zc.win.CTK.get("ctz-org")]).toEqual(["1", OLD, key]);
});
