// Project CORP_TAMBOLA, Housie. Change CHG-CORP_TAMBOLA-20261230-S4ERASE (30 Dec 2026). "Delete all participant data" on the new dashboard asks before it deletes.
// FALSIFIED BY: a delete sent on one tap, or nothing sent after a yes.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { PRIZE_HOUSES } from "../../../packages/beacon/src/config";

const src = ["zc-flow-game.js", "pack/zc-flow.js", "zc-flow-tambola.js"].map((f) => readFileSync(join(import.meta.dir, "../public", f), "utf8")).join("\n");
const tick = () => new Promise((r) => setTimeout(r, 80));

test("No sends nothing; Yes sends the delete once", async () => {
  const win: any = new Window({ url: "http://localhost/zc.html?flow=new&e=EABCDEF" });
  win.document.body.innerHTML = '<main id="app"></main>';
  win.ZG = { roundAt: (ms: number) => Math.floor(ms / 3000), PRIZE_HOUSES };
  const sent: string[] = [];
  const fakeFetch = async (url: string, o: any = {}) => { if (o.method === "POST") sent.push(url); return { ok: true, json: async () => ({ ok: true }) }; };
  new Function("window", "document", "location", "fetch", "MutationObserver", src)(win, win.document, win.location, fakeFetch, win.MutationObserver);
  const s = win.ZFLOW.state; s.eid = "EABCDEF"; s.info = { published: true, paid: true, startMs: Date.now() - 3_600_000 }; s.raw = { completed: true, paid: true, startMs: s.info.startMs, gameMinutes: 60 };
  for (const k of [1, 2, 3, 4, 5]) s.done[k] = true; s.view = "dash"; win.ZFLOW.draw(); await tick(); win.ZFLOW.draw(); await tick();
  const asked: string[] = [];
  win.confirm = (m: string) => { asked.push(m); return false; };
  win.document.getElementById("zt-delete").click(); await tick();
  expect(asked.length).toBe(1);
  expect(sent.filter((u) => u.endsWith("/erase"))).toEqual([]);
  win.confirm = () => true;
  win.document.getElementById("zt-delete").click(); await tick();
  expect(sent.filter((u) => u.endsWith("/erase")).length).toBe(1);
});
