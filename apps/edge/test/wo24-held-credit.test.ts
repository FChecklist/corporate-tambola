// WO-24 audit: credit this game holds cannot be spent here, so no mail, page or help text may promise it. An old "authorized" payment leaves a note.
import { describe, expect, spyOn, test } from "bun:test";
import { createHmac } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as worker from "./with-terms";
import { creditFromPayment, creditTick, mailCreditCreated } from "../src/credit";
import { HELD_CREDIT_LINE } from "../src/console-words";
import { makeD1 } from "./d1-sqlite";

const ROOT = join(import.meta.dir, "../../..");
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");
const T = Date.UTC(2026, 9, 1, 10, 0, 0), DAY = 86_400_000;

describe("held credit is never promised as spendable", () => {
  test("the sources carry no promise to spend it", () => {
    const skip = /(releases\.json|MANIFEST\.json|reportgen\.js)$/;
    const files = ["apps/edge/src", "apps/web/public", "packages/billing/src", "tools/legal", "tools/make-legal-pages.mjs"].flatMap((d) =>
      d.endsWith(".mjs") ? [d] : (readdirSync(join(ROOT, d), { recursive: true }) as string[]).map((n) => d + "/" + n.replace(/\\/g, "/")).filter((n) => /\.(ts|js|mjs|json|html|txt|md)$/.test(n) && !skip.test(n)));
    expect(files).toContain("apps/edge/src/worker.ts");
    const promise = /Use it for your next game|Use it for this game|Use my credit<|choose "Use my credit"|taps Use my credit|credit for the next game|credit for the organizer's next game|credit for your next game for|credit is offered first|Pay step offers it first|cancelled game (can pay|pays) for/;
    expect(files.filter((f) => promise.test(read(f)))).toEqual([]);
    expect(read("apps/web/public/terms.html")).toContain("cannot be used to pay for another game here");
    expect(read("apps/web/public/zc.js")).toContain(HELD_CREDIT_LINE);
  });
  test("the help offers no payment link to copy", () => {
    expect(read("apps/web/public/zc.js")).not.toMatch(/Copy payment link\\" makes|Send them the payment link|send the payment link to someone else/);
  });
  test("the new-credit, late-payment and lapse-reminder e-mails say it cannot be spent", async () => {
    const d = makeD1();
    const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", PUBLIC_ORIGIN: "https://tambola.test" };
    await worker.handle(new Request("http://x/api/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "boss@acme.com" }) }), env, T);
    const org = (d.raw.prepare("SELECT org FROM organizer_email").get() as any).org as string;
    d.raw.prepare("DELETE FROM outbox").run();
    d.raw.prepare("INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)").run(`contact/G1`, JSON.stringify({ email: "boss@acme.com" }));
    for (const [i, why] of (["cancel", "late"] as const).entries()) {
      const c = (await creditFromPayment(env.DB, { id: "pay_" + i, amount: 100, currency: "INR", paid_ms: T }, org, "G1", T, why))!;
      await mailCreditCreated(env, c, { id: "G1", org }, why, T);
    }
    await creditTick(env, T + 340 * DAY);
    const mails = d.raw.prepare("SELECT body FROM outbox").all() as { body: string }[];
    expect(mails.length).toBeGreaterThanOrEqual(3);
    for (const m of mails) { expect(m.body).toContain(HELD_CREDIT_LINE); expect(m.body).not.toMatch(/Use my credit|your next game/); }
  });
  test("an authorized, uncaptured old payment is logged", async () => {
    const d = makeD1();
    const env: any = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "1000000", RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "sek", RAZORPAY_WEBHOOK_SECRET: "whsec" };
    await worker.handle(new Request("http://x/api/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "boss@acme.com" }) }), env, T);
    const raw = JSON.stringify({ event: "payment.authorized", payload: { payment: { entity: { id: "pay_gw1", order_id: "order_old_1", amount: 100, currency: "INR" } } } });
    d.raw.prepare("INSERT INTO payment(id,email,pack,currency,amount,tax,rzp_order_id,status,created_ms,meta) VALUES('pay_old1','a@b.co',100,'INR',1,0,'order_old_1','created',?,'{}')").run(T);
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    await worker.handle(new Request("http://x/api/payments/webhook", { method: "POST", headers: { "x-razorpay-signature": createHmac("sha256", "whsec").update(raw).digest("hex"), "x-razorpay-event-id": "ev1" }, body: raw }), env, T);
    expect(warn.mock.calls.flat().join(" ")).toContain("authorized, not captured: pay_old1");
    warn.mockRestore();
    expect((d.raw.prepare("SELECT outcome FROM webhook_log ORDER BY id DESC LIMIT 1").get() as any).outcome).toContain("authorized, not captured");
  });
});
