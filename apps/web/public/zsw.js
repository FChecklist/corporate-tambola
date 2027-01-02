/*
 * Corporate Housie (Tambola) service worker for the live (zero-server) pages.
 * The whole game (screens, game logic, voice player, fonts, icons) is saved on the phone or laptop the first time
 * the link is opened, and the game then runs from that copy. This is a static file: it costs us no server work and
 * uses the participant's own storage and memory.
 *  - /api/* and every other web address (the randomness beacon) are never touched: always live.
 *  - Pages: network first (new versions arrive when online), the saved copy when offline.
 *  - Other files: the saved copy at once, refreshed quietly in the background.
 */
const CACHE = "ct-game-v78"; // v78 (1.17.55): demo page label and start time. v77 (1.17.54): claim warning colour. v76 (1.17.53): confirm button. v75 (1.17.52): sign in again. v74 (1.17.51): organizer screens. v73 (1.17.43): more tools button. v72 (1.17.42): deleting participant data. v71 (1.17.41): narrower access to participant details. v70 (1.17.40): measurement scripts respect privacy signals. v69 (1.17.36): a Change link on each line of the publish read-back. v68 (1.17.35): ID list agreement sentence. v66 (1.17.31): passed-start warning on the organizer flow. v64 (1.17.30): add or change the name before the game, game link wording, What's new page. v63 (1.17.28): tie rule choice on the Prizes step, mark on the report PDF. v62 (1.17.27): full ID name in join messages and help, a tip on the Host screen. v61 (1.17.26): Prizes step save and screen wording (PRs 96 to 98). v60 (1.17.25): ID retention lines in z.js, zc.js and zc-flow.js. v59 (WO-24): zc.js and zc-flow.js have no payment page or pay link any more. v58 (1.17.23): zgame.js changed (tied winners on the 90th number, a replaced claim). v57 (1.17.21): z.js no longer asks a winner of an ID game for a name and zc.js shows the ticket and ID of an ID-game winner, so returning phones must fetch the new files. v55 (1.17.19): the help text in zc.js and the greyed-out-button hint in guide.js changed, so returning phones must fetch the new files. v54 (1.17.18): the check-in, pause and cancel questions in z.js, zc.js and guide.js lost their tick boxes, so returning phones must fetch the new files. v53 (1.17.16): the 429 customer texts in guide.js changed, so returning phones must fetch the new guide. v52 (1.17.15): z.js sends the phone's device with the "game over" call; claims, bogeys and votes are checked against it (D1, 12 Dec 2026). v51 (1.17.5): common.js no longer loads Razorpay's checkout script (every game only through the console). v50 (1.17.1): the pay screen says payment is made in the console when PAY_VIA_CONSOLE is 1. v49 (1.17.0): the mark is fixed against translation (translate="no") and the language walker skips it. v48 (1.11.3): every page gained the mark १३९. v47 (1.11.2): guide.js changed its Help Desk invitation text, so saved copies are renewed. v46 (1.11.0): common.js gained TB.mailNote, so every phone saves a matching set. Bump when the game files change shape, so every phone saves a matching set v56 (1.17.20): the refund sentence, the game link and the removed staff-only texts in zc.js and pack/zc-flow.js changed, so returning phones must fetch the new files. v55 (1.17.19): the help text in zc.js and the greyed-out-button hint in guide.js changed, so returning phones must fetch the new files. v54 (1.17.18): the check-in, pause and cancel questions in z.js, zc.js and guide.js lost their tick boxes, so returning phones must fetch the new files. v53 (1.17.16): the 429 customer texts in guide.js changed, so returning phones must fetch the new guide. v52 (1.17.15): z.js sends the phone's device with the "game over" call; claims, bogeys and votes are checked against it (D1, 12 Dec 2026). v51 (1.17.5): common.js no longer loads Razorpay's checkout script (every game only through the console). v50 (1.17.1): the pay screen says payment is made in the console when PAY_VIA_CONSOLE is 1. v49 (1.17.0): the mark is fixed against translation (translate="no") and the language walker skips it. v48 (1.11.3): every page gained the mark १३९. v47 (1.11.2): guide.js changed its Help Desk invitation text, so saved copies are renewed. v46 (1.11.0): common.js gained TB.mailNote, so every phone saves a matching set. Bump when the game files change shape, so every phone saves a matching set
const FILES = ["/claimnote.js", "/lang/ui.js", "/lang/hi.js", "/v2.js", "/offline.html", "/offline.js", "/z.html", "/zc.html", "/zc-mode.js", "/trynew.js", "/big.html", "/board.html", "/consent.js", "/blackbox.js", "/guide.js", "/z.js", "/rights.js", "/zc.js", "/organiser-state.js", "/big.js", "/zgame.js", "/control.js", "/audio.js", "/common.js",
  "/app.css", "/z.css", "/big.css", "/fonts.css", "/pwa.js", "/autoupdate.js", "/keep.js", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/logo-mark.svg",
  "/fonts/Fraunces-italic-500.woff2", "/fonts/Fraunces-normal-500-700.woff2", "/fonts/IBMPlexMono-normal-500.woff2", "/fonts/Inter-normal-400.woff2"];

// A saved copy must be a plain answer (not a redirect) or the browser refuses to show it from the saved set.
async function clean(res) { return new Response(await res.blob(), { status: 200, headers: { "content-type": res.headers.get("content-type") || "application/octet-stream" } }); }
// The host may show /z.html as /z; both mean the same saved page.
function keyOf(pathname) { if (FILES.includes(pathname)) return pathname; const h = pathname.replace(/\/$/, "") + ".html"; return FILES.includes(h) ? h : null; }

async function tell(m) { for (const c of await self.clients.matchAll()) c.postMessage({ type: "ct-sw", ...m }); }

async function saveAll() {
  const cache = await caches.open(CACHE);
  let done = 0;
  await Promise.all(FILES.map(async (f) => {
    const res = await fetch(f, { cache: "reload" });
    if (!res.ok) throw new Error("save " + f);
    await cache.put(f, await clean(res));
    done++;
    tell({ state: "saving", done, total: FILES.length });
  }));
  tell({ state: "ready", done: FILES.length, total: FILES.length });
}

self.addEventListener("install", (e) => e.waitUntil(saveAll().then(() => self.skipWaiting(), () => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k.startsWith("ct-game-")) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("message", (e) => {
  if (!e.data || e.data.type !== "status") return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let have = 0;
    for (const f of FILES) if (await cache.match(f)) have++;
    if (have < FILES.length) { try { await saveAll(); return; } catch {} }
    tell({ state: have === FILES.length ? "ready" : "partial", done: have, total: FILES.length });
  })());
});

// ---- news: the browser asks our public list now and then (Chrome's periodic sync on an installed app) and shows what it has not shown yet, only if the visitor allowed notifications.
// Nothing about the visitor is stored with us; what has been shown is remembered here, on the device.
async function showNews() {
  try {
    if (!self.Notification || Notification.permission !== "granted") return;
    const r = await fetch("/api/notices", { cache: "no-store" });
    if (!r.ok) return;
    const seen = await caches.open("ct-seen");
    for (const n of ((await r.json()).notices || []).slice(0, 5)) {
      if (!n || typeof n.id !== "string" || (await seen.match("/__seen/" + n.id))) continue;
      await self.registration.showNotification(String(n.title || "Corporate Housie (Tambola)").slice(0, 80), { body: String(n.body || "").slice(0, 200), icon: "/icon-192.png", badge: "/icon-192.png", tag: n.id, data: { url: typeof n.url === "string" && n.url.startsWith("/") ? n.url : "/" } });
      await seen.put("/__seen/" + n.id, new Response("1"));
    }
  } catch { /* try again at the next sync */ }
}
self.addEventListener("periodicsync", (e) => { if (e.tag === "ct-news") e.waitUntil(showNews()); });
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => { for (const c of cs) if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); } return self.clients.openWindow(url); }));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname === "/zsw.js") return;
  const key = keyOf(url.pathname);
  if (!key) { // the home page, pricing, legal pages: always live; with no connection a page we do not keep shows the friendly offline page instead of the browser's error
    if (req.mode === "navigate") e.respondWith(fetch(req).catch(async () => (await (await caches.open(CACHE)).match("/offline.html")) || Response.error()));
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === "navigate") {
      try { const res = await fetch(key, { cache: "no-store" }); if (res.ok) { const c = await clean(res); cache.put(key, c.clone()); return c; } }
      catch {}
      return (await cache.match(key)) || Response.error();
    }
    const hit = await cache.match(key);
    const refresh = fetch(key).then(async (res) => { if (res.ok) { const c = await clean(res); cache.put(key, c.clone()); return c; } return res; }).catch(() => null);
    if (hit) { e.waitUntil(refresh); return hit; }
    return (await refresh) || Response.error();
  })());
});
