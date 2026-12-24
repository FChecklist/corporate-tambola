// WP-06 TA15 (gap plan 2026-10-29, finance reader): "Forwarded Pay now says 'Please sign in first'; the link ran out."
//  - the payment-pending reminder tells the organizer how to give finance a link that needs no sign-in
//  - that payment link stays good until the game starts (at least the old 7 days), so it cannot run out before the game
//  - the page a finance person lands on without a sign-in says where the no-sign-in link comes from
import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { withDevice } from "./device";
import { type Env, remindUnpaid } from "../src/worker";
import { handle } from "./with-terms";
import type { PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";
import * as PL from "../src/paylink";
const PAYLINK_MIN_MS = (PL as any).PAYLINK_MIN_MS, payLinkExpiry = (PL as any).payLinkExpiry as (now: number, startMs: number) => number;

const T = Date.UTC(2026, 9, 8, 10, 0, 0), H = 3_600_000, DAY = 24 * H;
const PUB = join(import.meta.dir, "..", "..", "web", "public");
const rd = (f: string) => readFileSync(join(PUB, f), "utf8");
let env: PayEnv; let raw: ReturnType<typeof makeD1>["raw"];
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", "cf-connecting-ip": "1.1.1.1", ...headers }, body: withDevice(method, path, body) }), env as Env, now);
beforeEach(() => {
  const d = makeD1(); raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "100000", PUBLIC_ORIGIN: "https://tambola.test" } as PayEnv;
});
async function organizer() { const j = await (await call("POST", "/api/start", { email: "boss@acme.com" })).json() as any; return { "x-organizer": j.token as string }; }
/** An unpaid, published game that starts `startH` hours after T, published 3 hours before T. */
async function unpaid(h: Record<string, string>, id: string, startH: number) {
  expect((await call("POST", "/api/z", { id, startRound: roundAt(T + startH * H), callSeconds: 6, cap: 100, name: "Diwali Tambola" }, h, T - 3 * H)).status).toBe(200);
  expect((await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, h, T - 3 * H)).status).toBe(200);
}

describe("TA15: the payment-pending reminder", () => {
});

describe("TA15: the payment link lasts until the game starts", () => {
});

describe("TA15: the words on screen match", () => {
});
