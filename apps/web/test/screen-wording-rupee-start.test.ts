// Screen wording: rupee sign on voucher amounts (REG-S1363), a publish note that matches how the game starts (REG-S1209), "you" voice (REG-S0209).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (f: string) => readFileSync(join(import.meta.dir, "../public", f), "utf8");
const zc = read("zc.js");

test("voucher prizes use the rupee sign, never Rs", () => {
  expect(zc).not.toMatch(/voucher", "Rs"/);
  expect(zc).toContain('["voucher", "Gift voucher", "₹",');
});

test("the publish note depends on how the game starts", () => {
  expect(zc).toContain('(S.f.start === "manual" ? "You press Start, from the start time on." : "The game starts on time by itself.")');
});

test("the saved list heading speaks to the organizer as you", () => {
  expect(read("console.js")).toContain(">Your saved list</h2>");
});
