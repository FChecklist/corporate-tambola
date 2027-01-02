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

test("the ID column by its heading, heading, quotes, blank rows and a byte-order mark are handled", () => {
  expect(read('\uFEFFEmployee ID,Team\r\nA-1101,Sales\r\n"A-1102",HR\r\n\r\nA-1103,x\n')).toEqual(["A-1101", "A-1102", "A-1103"]);
});
test("a list with no heading keeps its first row", () => {
  expect(read("E001\nE002")).toEqual(["E001", "E002"]);
});

test("the ID column is chosen by its heading, wherever it stands", () => {
  expect(read("Name,Employee ID\nAsha Rao,E001\nVikram Shah,E002")).toEqual(["E001", "E002"]);
  expect(read("Sr No,Employee ID\n1,E001\n2,E002\n3,E003")).toEqual(["E001", "E002", "E003"]);
  expect(read("S.No;Name;Emp. ID *\n1;Asha;0042")).toEqual(["0042"]);
  expect(read("Name\tVendor Code\nAsha\tV-7")).toEqual(["V-7"]);
  expect(read('"Name","Employee, Associate, Vendor or Member ID"\n"Rao, Asha",E001')).toEqual(["E001"]);
  expect(read("ID,Employee ID\n1,E001")).toEqual(["E001"]);
  expect(read("Name,ID\nAsha,E001")).toEqual(["E001"]);
});
test("a file with more columns and no clear ID column is refused", () => {
  expect(read("Asha,E001\nVikram,E002")).toBeNull();
  expect(read("1,E001\n2,E002")).toBeNull();
  expect(read("Sr No,Name\n1,Asha")).toBeNull();
  expect(read("Employee ID,Vendor ID\nE1,V1")).toBeNull();
  expect(read("Name,Team Code\nAsha,T1")).toBeNull();
  expect(read("Employee ID\nE001,Asha")).toEqual(["E001"]);
});
test("single-column files keep working; a column of names or serial numbers is refused", () => {
  expect(read("Employee ID\nE001\nE002")).toEqual(["E001", "E002"]);
  expect(read("Code,,\r\nE001,,\r\n")).toEqual(["E001"]);
  expect(read("A-1101\n")).toEqual(["A-1101"]);
  expect(read("")).toEqual([]);
  expect(read("Name\nAsha Rao")).toBeNull();
  expect(read("Sr No\n1\n2")).toBeNull();
});
test("on the screen an unclear file loads nothing and says why in plain words", async () => {
  const F = win.ZFLOW;
  F.state.packs = []; F.who.upTo = 10; F.who.paste = true; F.who.pasted = "";
  const box = win.document.createElement("div");
  F.registry[2](box);
  const pick = box.querySelector("#zf-file");
  const choose = async (text: string) => {
    Object.defineProperty(pick, "files", { configurable: true, value: [{ name: "a.csv", size: text.length, text: async () => text }] });
    pick.dispatchEvent(new win.Event("change"));
    await new Promise((r) => setTimeout(r, 0));
  };
  await choose("Asha,E001");
  const said = box.querySelector("#zf-paste-msg").textContent;
  expect(said).toContain("The ID column is not clear");
  expect(said).not.toMatch(/\b(we|our|us)\b/i);
  expect(box.querySelector("#zf-paste").value).toBe("");
  await choose("Name,Employee ID\nAsha,E001");
  expect(box.querySelector("#zf-paste").value).toBe("E001");
});
