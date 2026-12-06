// 1.17.8 (RCA ops-register audit-reports/2026-12-06/handoff-identity-rca.md): /api/whoami names only the account's own sign-up address (orgmail/<org>), never a game's contact e-mail.
// FALSIFIED BY: orgEmail falling back to contact/<eid> for whoami (worker.ts, sealedOnly).
import { expect, test } from "bun:test";
import { newWorld, roundAt, T } from "../../web/test/harness";

test("whoami: an account with no orgmail but a game contact e-mail gets no email; with orgmail it gets that one", async () => {
  const w = newWorld({ DATA_KEY: "test-data-key" });
  const s = await w.json(await w.api("POST", "/api/start", { email: "boss@acme.com" }));
  expect((await w.api("POST", "/api/z", { id: "WHO-1", startRound: roundAt(T) + 1200, callSeconds: 12, cap: 10 }, s.token)).status).toBe(200);
  const org = (w.world.raw.prepare("SELECT org FROM engagement WHERE id='WHO-1'").get() as any).org as string;
  const first = await w.json(await w.api("GET", "/api/whoami", undefined, s.token));
  expect(first.kind).toBe("master");
  w.world.raw.prepare("DELETE FROM kv WHERE k=?").run(`orgmail/${org}`);
  w.world.raw.prepare("INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run("contact/WHO-1", JSON.stringify({ email: "test.organizer250@example.com", phone: "9876543210" }));
  const who = await w.json(await w.api("GET", "/api/whoami", undefined, s.token));
  expect(who).toEqual({ kind: "master" });
  expect(JSON.stringify(who)).not.toContain("test.organizer250");
});
