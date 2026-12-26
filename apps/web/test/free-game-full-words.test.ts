// AUD-HSE-05 (CORP_TAMBOLA): when a FREE game is full or nearly full, no screen may suggest buying a bigger pack or raising a published free game above 10.
// Paid games keep their wording.
// FALSIFIED BY: the step 2 help, the guide card or the "Nearly full" line of a free game telling the person to pay for more places in the same game.
import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { newWorld, openPage, roundAt, T, type Page } from "./harness";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

setDefaultTimeout(60_000);
const START = roundAt(T) + 1200;
let open: Page[] = [];
afterEach(async () => { for (const p of open) await p.close(); open = []; });

const FULL = "This game is for 10 people and all places are taken.";
const STAYS = "This game stays at up to 10 people. For more people, create a new game in the console, choose the size and pay there.";

async function page(id: string, cap: number, o: { demo?: boolean; publish?: boolean }) {
  const w = newWorld({ PAY_VIA_CONSOLE: "1" });
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  expect((await w.api("POST", "/api/z", { id, startRound: START, callSeconds: 9, cap, ...(o.demo ? { demo: true } : {}) }, s.aiKey)).status).toBe(200);
  if (o.publish) expect((await w.api("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, s.token)).status).toBe(200);
  const p = await openPage(w.world, {
    url: `http://localhost/zc?e=${id}`, html: "zc.html", scripts: ["zgame.js", "control.js", "guide.js", "zc.js"],
    session: { "ctz-org": s.token, "ctz-email": "boss@acme.com" },
    afterLoad: (win, f) => { if (f === "zgame.js" && win.ZG && !win.ZG.PRIZE_HOUSES) win.ZG.PRIZE_HOUSES = PRIZE_HOUSES; },
  });
  open.push(p);
  await p.waitFor((x) => /Hello|Your game|Last step|Next:/i.test(x));
  return p;
}
/** the step 2 help answer to "What if more people want to join than the limit?" */
async function help(p: Page) {
  p.click('.zc-dot[data-open="2"]');
  await p.waitFor(() => !!p.$('[data-info="step2"]'));
  p.click('[data-info="step2"]');
  return String(p.$("#zcmodal")?.textContent || "");
}
const card = (p: Page) => (p.win.CTG.explain({ status: 409, message: FULL }).steps as string[]).join(" ");

describe("a full free game", () => {
  test("published at 10: help and guide card say a new game is needed", async () => {
    const p = await page("FG-TEN", 10, { demo: true, publish: true });
    for (const words of [await help(p), card(p)]) {
      expect(words).toContain(STAYS);
      expect(words).not.toMatch(/bigger pack|size you paid for|Raise the limit|raise the number/i);
    }
    expect(p.errors).toEqual([]);
  });
  test("published below 10: the number can be raised up to 10 only", async () => {
    const p = await page("FG-FIVE", 5, { demo: true, publish: true });
    for (const words of [await help(p), card(p)]) {
      expect(words).toContain("The number can be raised in step 2, up to 10 people. For more than that, create a new game in the console");
      expect(words).not.toMatch(/bigger pack|size you paid for/i);
    }
  });
  test("draft: a bigger paid size can still be chosen", async () => {
    const p = await page("FG-DRAFT", 10, { demo: true });
    for (const words of [await help(p), card(p)]) {
      expect(words).toContain("To take more people, choose a bigger size in step 2. A bigger size is paid for.");
      expect(words).not.toMatch(/bigger pack|size you paid for/i);
    }
  });
});

// The watcher rewrites a screen's own error line in place (waiting-list approval, for one): that card must follow the same rule as explain().
const PAID_LINE = "Your pack allows up to 10 participants. Buy a bigger pack to raise the limit.";
async function upgraded(p: Page, message: string) {
  const el = p.win.document.createElement("p");
  el.className = "zc-err";
  el.textContent = message;
  p.win.document.body.appendChild(el);
  await p.waitFor(() => el.getAttribute("data-ctg-done") === "1");
  return String(el.textContent);
}

test("a full free game: upgraded screen messages and pack cards never suggest a bigger pack", async () => {
  const p = await page("FG-UP", 10, { demo: true, publish: true });
  const full = await upgraded(p, FULL);
  expect(full).toContain(STAYS);
  const pack = await upgraded(p, PAID_LINE);
  const other = JSON.stringify(p.win.CTG.explain({ status: 402, message: "" }));
  for (const words of [full, pack, other]) expect(words).not.toMatch(/bigger pack|size of game you paid|paid for a smaller|raise the number/i);
  expect(p.errors).toEqual([]);
});

test("a paid-size game keeps the paid wording", async () => {
  const p = await page("PG-100", 100, { publish: true });
  expect(await help(p)).toContain("Raise the limit before the game starts, up to the size you paid for.");
  expect(card(p)).toContain("raise the number in Number of participants (a bigger pack may be needed)");
  expect(await upgraded(p, "This game is for 100 people and all places are taken.")).toContain("a bigger pack may be needed");
});

// The "Nearly full" line and the "Let everyone in" fallback need a filled game; both must branch on the free game in the shipped source.
test("nearly-full and still-waiting lines have a free-game wording", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(import.meta.dir, "../public/zc.js"), "utf8") as string;
  expect(src).toContain('(isFree10() ? `. ${freeRoom()}` : ": raise the size in step 2 if more people are coming")');
  expect(src).toContain('(isFree10() ? `Remove someone, then let them in. ${freeRoom()}` : "Remove someone or ask for a bigger pack, then let them in.")');
});
