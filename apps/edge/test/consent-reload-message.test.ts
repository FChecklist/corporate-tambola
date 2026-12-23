// Project CORP_TAMBOLA (needs_confirmation), Housie 1.17.19, change CHG-CORP-20261223-TICKBOX-2. Date 23 Dec 2026.
// Purpose: the server's answer to a request that carries no consent payload (only an out-of-date page can send one now) says
// "This page is out of date. Please reload it and try again." and never asks for a tick (tracker row REG-S0299, owner answer A).
// What must NOT change: the HTTP status (400), the code ("consent-required"), the other fields, and what a good request records.
// FALSIFIED BY: putting back "Please tick the box to continue." (or any "tick" wording) in consentMissing, or changing its status or code.
// This file failed on 6b6455e2 (master with Housie 1.17.18) and passes after.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CONSENT_VERSION, MISSING_CONSENT_MESSAGE, STALE_PAGE_MESSAGE, boxesOf, consentMissing, type ConsentKind } from "../src/consent";

const KINDS: ConsentKind[] = ["K1", "K2", "K3", "K4", "K5", "K6"];

test("no consent payload, or a box missing: 400, code consent-required, the reload sentence word for word, never 'tick'", async () => {
  for (const kind of KINDS) {
    for (const body of [{}, { consent: { v: CONSENT_VERSION, boxes: [] } }, { consent: null }]) {
      const r = consentMissing(body, kind);
      expect(r).not.toBeNull();
      expect(r!.status).toBe(400);
      const b = (await r!.json()) as any;
      expect(b).toEqual({ error: "This page is out of date. Please reload it and try again.", code: "consent-required", kind, version: CONSENT_VERSION });
      expect(/tick/i.test(b.error)).toBe(false);
    }
  }
  expect(MISSING_CONSENT_MESSAGE).toBe("This page is out of date. Please reload it and try again.");
});

test("unchanged: the old-version answer, and a complete payload is still accepted (what is recorded does not change)", async () => {
  expect(STALE_PAGE_MESSAGE).toBe("This page is out of date. Please reload it and try again. Sorry for the trouble.");
  const old = consentMissing({ consent: { v: "2026-10-15", boxes: boxesOf("K4") } }, "K4");
  expect(old!.status).toBe(400);
  expect(await old!.json()).toEqual({ error: STALE_PAGE_MESSAGE, code: "consent-required", stale: true, kind: "K4", version: CONSENT_VERSION });
  for (const kind of KINDS) expect([kind, consentMissing({ consent: { v: CONSENT_VERSION, boxes: boxesOf(kind) } }, kind)]).toEqual([kind, null]);
  // the record itself: the same columns and values as before (version, boxes, hash of the shown text); the source line is pinned here
  const src = readFileSync(join(import.meta.dir, "../src/consent.ts"), "utf8");
  expect(src).toContain(".bind(newId(), o.subject, o.kind, o.ref, CONSENT_VERSION, boxesOf(o.kind).join(\",\"), await wordingHash(o.kind), o.now).run();");
  expect(src).not.toContain("Please tick the box to continue.");
});
