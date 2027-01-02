// Step 4 of the new set-up screens offers only colours the server accepts (four of the six offered before were refused).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BRAND_COLORS, validateCfg } from "../../../packages/beacon/src/config";

const src = readFileSync(join(import.meta.dir, "../public/pack/zc-flow.js"), "utf8");
const offered: string[] = JSON.parse(/const BRAND_COLORS = (\[[^\]]*\])/.exec(src)![1]!);

test("the colours on step 4 are exactly the server's colours, and each one saves", () => {
  expect(offered).toEqual([...BRAND_COLORS]);
  for (const color of offered) expect(validateCfg({ tickets: 1, brand: { name: "Acme", color } }).ok).toBe(true);
});
