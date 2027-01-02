// Sign in again returns the organizer to the same game (audit of step 12, defect 1).
// zc-mode.js adds flow=new or flow=old to organizer addresses; the return address check must accept it and nothing else new.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const line = /function nextAfterSignIn\(\).*return nx; \}/.exec(readFileSync(join(import.meta.dir, "../public/site.js"), "utf8"))![0];
const next = (stored: string) =>
  new Function("sessionStorage", line + " return nextAfterSignIn();")({ getItem: () => stored, removeItem() {} }) as string;

test("the organizer goes back to the same game", () => {
  for (const a of ["/zc.html?flow=new&e=AbCd1234", "/zc.html?flow=old&e=AbCd1234", "/zc.html?e=AbCd1234&flow=new", "/zc?flow=new&e=AbCd1234", "/zc.html?flow=new", "/zc.html?e=AbCd1234", "/zc.html?quick=1&cap=50&flow=old"])
    expect(next(a)).toBe(a);
});

test("other addresses are still refused", () => {
  for (const a of ["https://example.com/zc.html?flow=new", "//example.com", "/zc.html?flow=other&e=AbCd1234", "/zc.html?flow=new&x=1", "/zc.html?flow=new&flow=old&e=AbCd1234", "/other.html?flow=new"])
    expect(next(a)).toBe("/zc.html");
});
