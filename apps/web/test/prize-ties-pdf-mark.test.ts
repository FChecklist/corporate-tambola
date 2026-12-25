// The Prizes step keeps the game's own tie rule unless the organizer picks one (D-22), and the report PDF carries the mark on its first page.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";
import { PdfDoc } from "../../edge/src/pdf";

const src = ["zc-flow-game.js", "pack/zc-flow.js", "zc-flow-tambola.js", "prize-planner.js", "zc-flow-prizes.js"].map((f) => readFileSync(join(import.meta.dir, "../public", f), "utf8"));
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

async function page(saved: "next" | "share") {
  const calls: any[] = [];
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=EABCDEF" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt: (ms: number) => Math.floor(ms / 3000), PRIZE_HOUSES };
  const fakeFetch = async (url: string, o: any = {}) => { calls.push({ method: o.method || "GET", body: o.body ? JSON.parse(o.body) : null }); return { ok: true, json: async () => ({ ok: true, tickets: 1, ties: saved }) }; };
  for (const s of src) new Function("window", "document", "location", "fetch", "MutationObserver", s)(win, win.document, win.location, fakeFetch, win.MutationObserver);
  const st = win.ZFLOW.state; st.done[1] = true; st.done[2] = true; st.open = 3; st.eid = "EABCDEF"; win.ZFLOW.draw(); await wait();
  const $ = (q: string) => win.document.querySelector(q);
  const save = async () => { $("[aria-label=\"Tickets per participant\"] button").click(); const b = $("#zp-budget"); b.value = "5000"; b.dispatchEvent(new win.Event("input")); $("#zp-save").click(); await wait(); return calls.filter((c) => c.method === "PATCH").pop().body; };
  return { $, save };
}

for (const saved of ["next", "share"] as const) test(`a game holding "${saved}" shows it, and saving prizes does not send a tie rule`, async () => {
  const p = await page(saved);
  expect(p.$(`[data-ties="${saved}"]`).getAttribute("aria-checked")).toBe("true");
  expect("ties" in (await p.save())).toBe(false);
});

test("a tie rule the organizer picks is sent", async () => {
  const p = await page("next");
  p.$('[data-ties="share"]').click();
  expect((await p.save()).ties).toBe("share");
});

test("the mark is on the first PDF page only", () => {
  const doc = new PdfDoc(); doc.para("one"); doc.newPage(); doc.para("two");
  const out = new TextDecoder("latin1").decode(doc.build());
  expect(out.split("0.043 0.165 0.42 rg").length - 1).toBe(1);
  expect(out.indexOf("0.043 0.165 0.42 rg")).toBeLessThan(out.indexOf("(two)"));
});
