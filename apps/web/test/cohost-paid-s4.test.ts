// REG-S0487: the Co-host page of a paid game must not say it is waiting for payment (the server sends price and paid together).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

test("the Co-host story checks paid before price", () => {
  const zc = readFileSync(new URL("../public/zc.js", import.meta.url), "utf8");
  expect(zc).toContain('if (!c.paid && c.price != null) { const st = ZG.story({ ...base, state: "unpaid" })');
});
