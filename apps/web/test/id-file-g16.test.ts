// G-16: a CSV of IDs can be read on the new screens. Test IDs only; nothing is sent.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";

const PUB = join(import.meta.dir, "../public");
const src = ["consent.js", "zc-flow-game.js", "pack/zc-flow.js"].map((f) => readFileSync(join(PUB, f), "utf8")).join("\n");
const win: any = new Window({ url: "http://localhost/zc.html?flow=new" });
win.document.body.innerHTML = '<main id="app"></main>';
const fetchNone = async () => new Response("{}", { headers: { "content-type": "application/json" } });
new Function("window", "document", "location", "fetch", "sessionStorage", "crypto", src)(win, win.document, win.location, fetchNone, win.sessionStorage, (globalThis as any).crypto);
const read = win.ZFLOW.idsFromFile;

test("first column only, heading, quotes, blank rows and a byte-order mark are handled", () => {
  expect(read('\uFEFFEmployee ID,Team\r\nA-1101,Sales\r\n"A-1102",HR\r\n\r\nA-1103;x\n')).toEqual(["A-1101", "A-1102", "A-1103"]);
});
test("a list with no heading keeps its first row", () => {
  expect(read("E001\nE002")).toEqual(["E001", "E002"]);
});
