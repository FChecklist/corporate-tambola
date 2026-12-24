// 1.17.4 round 4, audit D2: with PAY_VIA_CONSOLE=1 the automatic "Payment pending" reminder (worker.ts remindUnpaid) must not send the Organizer to
// "Copy payment link", a finance team or a 7-day link (those answer 410 with the flag on); it points the Organizer to pay in the console, with the console's address.
// With the flag off the old reminder stays word for word (wp06-finance-link.test.ts pins it too).
// FALSIFIED BY: a flag-on reminder with the pay page link, "Copy payment link", "finance" or "7 days"; a flag-off reminder that lost them.
import { beforeEach, describe, expect, test } from "bun:test";
import { withDevice } from "./device";
import { type Env, remindUnpaid } from "../src/worker";
import { handle } from "./with-terms";
import type { PayEnv } from "../src/payments";
import { makeD1 } from "./d1-sqlite";

const T = Date.UTC(2026, 9, 8, 10, 0, 0), H = 3_600_000;
let env: PayEnv; let raw: ReturnType<typeof makeD1>["raw"];
const roundAt = (ms: number) => Math.floor((ms / 1000 - 1692803367) / 3) + 1;
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}, now = T) =>
  handle(new Request("http://x" + path, { method, headers: { "content-type": "application/json", "cf-connecting-ip": "1.1.1.1", ...headers }, body: withDevice(method, path, body) }), env as Env, now);
beforeEach(() => {
  const d = makeD1(); raw = d.raw;
  env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "100000", PUBLIC_ORIGIN: "https://tambola.test" } as PayEnv;
});
async function organizer() { const j = await (await call("POST", "/api/start", { email: "boss@acme.com" })).json() as any; return { "x-organizer": j.token as string }; }
/** an unpaid, published game that starts 30 hours after T, published 3 hours before T */
async function unpaid(h: Record<string, string>, id: string) {
  expect((await call("POST", "/api/z", { id, startRound: roundAt(T + 30 * H), callSeconds: 6, cap: 100, name: "Diwali Tambola" }, h, T - 3 * H)).status).toBe(200);
  expect((await call("POST", `/api/z/${id}/publish`, { email: "boss@acme.com", phone: "98765 43210" }, h, T - 3 * H)).status).toBe(200);
}
const reminders = () => raw.prepare("SELECT subject, body FROM outbox WHERE to_addr='boss@acme.com' AND subject LIKE '%Payment pending for your game%'").all() as { subject: string; body: string }[];

describe("D2: the payment-pending reminder with payments in the console", () => {
  test("flag on: one reminder, pointing the Organizer to pay in the console (its address); no pay page, no Copy payment link, no finance team, no 7 days", async () => {
    (env as any).PAY_VIA_CONSOLE = "1"; (env as any).CONSOLE_ORIGIN = "https://console.test/";
    const h = await organizer(); await unpaid(h, "CON-R1");
    await remindUnpaid(env as Env, T);
    const m = reminders();
    expect(m.length).toBe(1);
    expect(m[0]!.subject).toContain("Payment pending for your game CON-R1");
    expect(m[0]!.body).toContain("The Organizer pays in the console: https://console.test/");
    expect(m[0]!.body).toContain("a game that is not paid for does not begin");
    expect(m[0]!.body).not.toMatch(/Copy payment link|finance|7 days|pay\.html|Pay now/i);
  });
  test("flag off: the old reminder, word for word (pay page, Copy payment link, finance team, 7 days)", async () => {
    const h = await organizer(); await unpaid(h, "CON-R2");
    await remindUnpaid(env as Env, T);
    const m = reminders();
    expect(m.length).toBe(1);
    expect(m[0]!.body).toContain("Pay now (about 2 minutes): https://tambola.test/pay.html?e=CON-R2");
    expect(m[0]!.body).toContain('tap "Copy payment link" and send them that link');
    expect(m[0]!.body).toContain("It works until the game is paid, for 7 days, or until the game starts if that is later.");
    expect(m[0]!.body).not.toContain("pays in the console");
  });
});
