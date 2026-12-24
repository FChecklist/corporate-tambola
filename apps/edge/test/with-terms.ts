// Test helper: calls the real Worker, but first does what a person does on the page: ticks the boxes the action needs (consent.ts).
// The server refuses every one of these actions without the ticks (consent.test.ts uses the REAL handle and proves it), so the older tests use this wrapper
// instead of repeating `consent: {...}` in hundreds of requests. A request that already carries `consent` is passed on untouched.
// A Co-host key also has to have accepted the role before it can do anything; the wrapper records that tick the first time such a key is used.
import { handle as realHandle } from "./old-order";
import { type Env } from "../src/worker";
import { CONSENT_VERSION, boxesOf, recordConsent, type ConsentKind } from "../src/consent";

export const consentFor = (kind: ConsentKind) => ({ v: CONSENT_VERSION, boxes: boxesOf(kind) });

function kindFor(method: string, path: string, body: any): ConsentKind | null {
  if (method !== "POST") return null;
  if (path === "/api/start") return "K2";
  if (path === "/api/auth/google") return body?.intent === "host" ? "K5" : body?.intent === "signup" ? "K2" : null;
  if (path === "/api/checkout" || path === "/api/payments/test" || path === "/api/payments/paytest" || /^\/api\/paylink\/[0-9a-f]{48}\/checkout$/.test(path)) return "K3";
  if (path === "/api/host/setup/email" || path === "/api/org/role/accept") return "K5";
  if (/^\/api\/z\/[A-Za-z0-9_-]{4,40}\/publish$/.test(path)) return "K1";
  if (/^\/api\/z\/[A-Za-z0-9_-]{4,40}\/join$/.test(path)) return "K4";
  if (/^\/api\/z\/[A-Za-z0-9_-]{4,40}\/(roster|people)$/.test(path)) return "K6";
  return null;
}
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");

export async function handle(req: Request, env: Env, now?: number): Promise<Response> {
  const path = new URL(req.url).pathname;
  const key = req.headers.get("x-organizer");
  if (key && env.DB) { // a Co-host who has "accepted" before using the console
    const kh = await sha("key|" + key);
    const row = await env.DB.prepare("SELECT kind FROM organizer_key WHERE hash=? AND revoked=0").bind(kh).first<{ kind: string }>().catch(() => null);
    if (row?.kind === "cohost") {
      const subject = "c:" + kh.slice(0, 16);
      if (!(await env.DB.prepare("SELECT 1 AS x FROM consent_log WHERE subject=? AND kind='K5' AND version=?").bind(subject, CONSENT_VERSION).first())) await recordConsent(env.DB, { subject, kind: "K5", ref: null, now: now ?? Date.now() });
    }
  }
  if (req.method === "POST") {
    const text = await req.clone().text();
    let b: any = null; try { b = JSON.parse(text); } catch { b = null; }
    // Housie 1.17.21 (WO-11, D-25): a new game is an ID game unless its creator says otherwise. The older tests were written when the default was the mobile number and they
    // join with a number, so the wrapper keeps their meaning by saying "mobile" for them. A test that wants the new default says nothing and calls the real handle (privacy-wo11.test.ts).
    if (path === "/api/z" && b && typeof b === "object" && !Array.isArray(b) && b.verify === undefined) {
      const headers = new Headers(req.headers); headers.delete("content-length");
      return handle(new Request(req.url, { method: req.method, headers, body: JSON.stringify({ ...b, verify: "mobile" }) }), env, now);
    }
    const k = kindFor(req.method, path, b);
    if (k && b && typeof b === "object" && !Array.isArray(b) && !b.consent) {
      const headers = new Headers(req.headers); headers.delete("content-length");
      return phoneCall(new Request(req.url, { method: req.method, headers, body: JSON.stringify({ ...b, consent: consentFor(k) }) }), env, now);
    }
  }
  return phoneCall(req, env, now);
}

// A real phone sends its device id with the join (one ticket, one device) and with every claim, Bogey, vote and game-over call that acts for that ticket.
// The test phones keep the device each ticket joined with, and send the same one later, so the device check sees a phone that holds the ticket.
// A request that carries its own device is passed on untouched (a test can still send another phone's device on purpose).
const ticketDevices = new Map<string, string>();
const PHONE_ROUTE = /^\/api\/z\/([A-Za-z0-9_-]{4,40})\/(join|claims|bogey|vote|over)$/;
async function phoneCall(req: Request, env: Env, now?: number): Promise<Response> {
  const m = req.method === "POST" ? PHONE_ROUTE.exec(new URL(req.url).pathname) : null;
  if (!m) return realHandle(req, env, now);
  const [, eid, kind] = m as RegExpExecArray;
  let b: any = null; try { b = JSON.parse(await req.clone().text()); } catch { b = null; }
  if (!b || typeof b !== "object" || Array.isArray(b)) return realHandle(req, env, now);
  if (kind === "join") {
    const res = await realHandle(req, env, now);
    if (res.ok && typeof b.device === "string") { try { const d = await res.clone().json(); if (d && typeof d.pid === "string") ticketDevices.set(eid + "|" + d.pid, b.device); } catch { /* not a ticket answer */ } }
    return res;
  }
  const dev = typeof b.pid === "string" ? ticketDevices.get(eid + "|" + b.pid) : undefined;
  if (!dev || "device" in b) return realHandle(req, env, now); // an explicit device key (even null) is the test's own choice
  const headers = new Headers(req.headers); headers.delete("content-length");
  return realHandle(new Request(req.url, { method: "POST", headers, body: JSON.stringify({ ...b, device: dev }) }), env, now);
}

