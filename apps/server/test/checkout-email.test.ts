// Project CORP_TAMBOLA. Date 2027-01-02. Owner rule: any real e-mail address (gmail, yahoo and so on) is accepted;
// only the shape of the address is checked. Runs the local server with TAMBOLA_DEV=0 (the only mode that used to refuse).
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const port = 20000 + Math.floor(Math.random() * 20000);
const dir = mkdtempSync(join(tmpdir(), "tb-mail-"));
let proc: ReturnType<typeof Bun.spawn>;

beforeAll(async () => {
  proc = Bun.spawn([process.execPath, "run", join(import.meta.dir, "../src/index.ts")], {
    env: { ...process.env, PORT: String(port), TAMBOLA_DEV: "0", TAMBOLA_DATA: dir, TAMBOLA_DB: join(dir, "t.db") },
    stdout: "ignore", stderr: "inherit",
  });
  for (let i = 0; i < 500; i++) {
    try { if ((await fetch(`http://localhost:${port}/api/health`)).ok) return; } catch { /* not up yet */ }
    await Bun.sleep(100);
  }
  throw new Error("server did not start");
}, 60_000);

afterAll(async () => {
  proc.kill();
  await proc.exited;
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold the database file */ }
});

const checkout = async (email: string) => {
  const r = await fetch(`http://localhost:${port}/api/checkout`, { method: "POST", body: JSON.stringify({ email }) });
  return { status: r.status, error: ((await r.json()) as { error?: string }).error };
};

test("free e-mail providers pass the e-mail check", async () => {
  for (const host of ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com", "icloud.com", "proton.me", "aol.com", "example.org"]) {
    // no organization name is sent, so reaching that message proves the address was accepted
    expect(await checkout(`someone@${host}`)).toEqual({ status: 400, error: "Enter your organization name." });
  }
});

test("a badly shaped address is still refused", async () => {
  for (const bad of ["", "someone", "someone@gmail", "@gmail.com", "some one@gmail.com", "a@@gmail.com"]) {
    expect(await checkout(bad)).toEqual({ status: 400, error: "Enter a valid e-mail address." });
  }
});
