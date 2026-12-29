// Project CORP_TAMBOLA, Housie 1.17.40, 29 Dec 2026. Change CHG-CORP_TAMBOLA-20261229-S4ROWS.
// Purpose: the report words follow the rules the game was made under (owner28.ts).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { ORGANIZER_SAY_TEXT } from "../src/report-layout";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

describe("report wording by game", () => {
  test("the earlier-game sentence is the one the organizer console already shows", () => {
    expect(read("../../web/public/zc.js")).toContain(ORGANIZER_SAY_TEXT);
  });
  test("the e-mail and the PDF choose the sentence from winnerFixed, which follows the game's age", () => {
    expect(read("../src/lifecycle.ts")).toContain("winnerFixed: owner28On(e)");
    expect(read("../src/lifecycle.ts")).toContain("d.winnerFixed === false ? ORGANIZER_SAY_TEXT : ");
    expect(read("../src/report-layout.ts")).toContain("d.winnerFixed === false ? ORGANIZER_SAY_TEXT : ");
  });
  test("the built PDF code carries the sentence", () => {
    expect(read("../../web/public/reportgen.js")).toContain(ORGANIZER_SAY_TEXT);
  });
});
