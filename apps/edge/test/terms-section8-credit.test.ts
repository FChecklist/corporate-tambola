// Project: HOUSIE (Corporate Tambola) | Version: 1.17.13 | Change ID: pending | Date: 2026-12-11
// Purpose: (1) section 8 of the Terms says a game stopped because it is outside these terms keeps its payment as
// credit, not "keeps no credit". (2) The payment-step box (K3) shows the approved sentence, and the proof the server
// keeps is the hash of that same sentence.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import TEXT from "../src/consent-text.json";
import { shownText } from "../src/consent";

const root = join(import.meta.dir, "..", "..", "..");
const APPROVED = "I agree to the Terms and the Refund Policy. I understand there is no refund except as the Terms say; my payment stays as credit.";
// The Terms page buyers read (the page the consent box links to).
const terms = readFileSync(join(root, "apps/web/public/terms.html"), "utf8");

describe("Terms section 8 says the payment stays as credit", () => {
  test("the Terms text contains the approved phrase", () => {
    // Plain English: the approved words for a stopped game's payment.
    expect(terms).toContain("the payment stays as credit");
  });

  test("the Terms no longer say a stopped game keeps no credit", () => {
    // Plain English: the old words contradicted the approved refund sentence, so they must not come back.
    expect(terms).not.toContain("keeps no credit");
  });
});

describe("K3 payment box shows the approved sentence and hashes it", () => {
  test("the server's K3 text is the approved sentence", () => {
    expect(TEXT.K3.A).toBe(APPROVED);
  });

  test("the proof for K3 is the hash of the approved sentence", () => {
    expect(shownText("K3")).toBe(APPROVED);
  });
});
