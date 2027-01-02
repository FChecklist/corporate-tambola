// CORP_TAMBOLA | Corporate Housie | CHG-CORP_TAMBOLA-20270102-WAIT | 2 Jan 2027
// Walks a guest who is not on the list to the waiting screen, and the organiser letting them in from the console: dashboard, "Open the waiting list", Confirm.
// Before this fix the waiting list sat inside a hidden block, so the organiser had no button to press.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { createHash } from "node:crypto";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(120_000);
const rnd = (r: number) => createHash("sha256").update("fake" + r).digest("hex");
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });
/** Can the person see it? Nothing above it in the page is hidden. */
const seen = (el: any) => !!el && !el.closest("[hidden]");
const rtFake = (win: any, nowMs: () => number) => { // the phone's runtime with a fake public beacon (the real one is not reachable from a test)
  const Orig = win.ZG.PhoneRuntime;
  win.ZG.PhoneRuntime = class extends Orig { constructor(eid: string, deps: any) { super(eid, { ...deps, beacon: { fetcher: async (url: string) => { const last = url.split("/").pop()!; const r = last === "latest" ? roundAt(nowMs()) : Number(last); return { ok: true, status: 200, json: async () => ({ round: r, randomness: rnd(r), signature: "aa" }) }; }, mirrors: ["https://a.test"] }, verify: () => true }); } };
};

describe("a guest waits and the organiser lets them in", () => {
  test("the dashboard opens the waiting list, the list can be seen, and Confirm gives the guest a ticket", async () => {
    const w = newWorld();
    const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
    expect((await w.api("POST", "/api/z", { id: "WAIT-1", startRound: roundAt(T) + 1200, callSeconds: 9, cap: 100, verify: "id", whoCanJoin: "list" }, s.token)).status).toBe(200);
    expect((await w.api("POST", "/api/z/WAIT-1/publish", { email: "boss@acme.com", phone: "98765 43210" }, s.token)).status).toBe(200);

    const guest = await openPage(w.world, { url: "http://localhost/z?e=WAIT-1", html: "z.html", scripts: ["audio.js", "zgame.js", "guide.js", "z.js"], afterLoad: (win, f) => { if (f === "zgame.js") rtFake(win, () => w.world.now); } }); open.push(guest);
    await guest.waitFor((x) => /Join the game/.test(x));
    const id = guest.$("#emp") as any; id.value = "TEST01"; id.dispatchEvent(new guest.win.Event("input", { bubbles: true })); guest.click("#go");
    await guest.waitFor((x) => /Please wait a moment/.test(x));

    const boss = await openPage(w.world, { url: "http://localhost/zc?e=WAIT-1", html: "zc.html", scripts: "zgame.js control.js idlist.js zc.js".split(" "), session: { "ctz-org": s.token, "ctz-aimsg": s.aiMessage, "ctz-email": "boss@acme.com" },
      afterLoad: (win: any, f: string) => { if (f === "zgame.js" && win.ZG && !win.ZG.PRIZE_HOUSES) win.ZG.PRIZE_HOUSES = PRIZE_HOUSES; } }); open.push(boss);
    await boss.waitFor((x) => /1 person is waiting to come in/.test(x), 30_000);
    boss.click('#waitbanner [data-open="6"]');
    await boss.waitFor((x) => /People asking to join: 1/.test(x), 30_000);
    expect(boss.win.document.querySelectorAll("#waitpanel").length).toBe(1);
    const yes = boss.$('#waitpanel [data-decide="admit"]');
    expect([seen(boss.$("#waitpanel")), seen(yes)]).toEqual([true, true]);
    expect(String(boss.$("#waitpanel").textContent)).toMatch(/TEST01/);
    expect(seen(boss.$("#mypeople"))).toBe(false); // the rest of the people list stays hidden (owner order)
    yes.click();
    await boss.waitFor((x) => /Nobody is waiting right now/.test(x), 30_000);
    await guest.waitFor((x) => !/Please wait a moment/.test(x) && /Your ticket/i.test(x) && !!guest.$(".zticket"), 30_000);
    expect(w.world.raw.prepare("SELECT COUNT(*) AS c FROM seat WHERE eid='WAIT-1'").get()).toEqual({ c: 1 });
    expect(boss.errors).toEqual([]);
  });
});
