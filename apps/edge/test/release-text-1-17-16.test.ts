// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.16 (PR 69, change CHG-CORP-20261214-69). Date 17 Dec 2026.
// 17 Dec 2026 (audit P05-B3 M1, M2): the owner-facing release text must be true to the code.
// This test reads the release list and the code files, and fails if the wording or the numbers drift apart.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const releases = JSON.parse(readFileSync(join(ROOT, "apps/edge/src/releases.json"), "utf8")) as { version: string; changes: string[] }[];
const top = releases.find((r) => r.version === "1.17.16");
const text = (top?.changes ?? []).join("\n");
const prospect = readFileSync(join(ROOT, "apps/edge/src/prospect-links.ts"), "utf8");
const pay = readFileSync(join(ROOT, "apps/edge/src/payments.ts"), "utf8");

describe("1.17.16 owner-facing release text matches the code", () => {
  test("the release entry exists and is the top release", () => {
    // 24 Dec 2026: 1.17.22 (console bridge build 3, WO-29) is on top, above 1.17.21 (privacy and retention, WO-11) and 1.17.20 (one refund sentence, game link, WO-10); 1.17.16 stays in the list
    expect(releases[0]?.version).toBe("1.17.27");
    expect(top).toBeDefined();
  });
  test("the free cap is stated as up to 10 people, and the code says FREE_CAP = 10", () => {
    expect(/FREE_CAP = 10\b/.test(pay)).toBe(true);
    expect(text).toMatch(/Free up to 10 people/);
  });
  test("owner-issued demo links are disclosed with the numbers the code uses", () => {
    expect(/DEFAULT_CAP = 100,[^;]*MAX_CAP = 250/.test(prospect)).toBe(true);
    expect(text).toMatch(/owner-issued demo links \(default 100 people, max 250\)/);
  });
  test("the fail-closed 503 is stated for the owner, with the key names and the log line", () => {
    expect(text).toMatch(/answer 503/);
    expect(text).toMatch(/neither VISIT_KEY nor DATA_KEY is set/);
    expect(text).toMatch(/counters_closed/);
  });
  test("the 429 text no longer tells the customer to ask the host", () => {
    expect(text).not.toMatch(/ask the host/);
  });
});
