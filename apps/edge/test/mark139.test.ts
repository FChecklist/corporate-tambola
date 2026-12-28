// Guard: the small mark "१३९" is on every page, once, with the approved look (owner order, 25 Nov 2026).
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../../..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const MARK = `<div class="mark139 notranslate" lang="hi" translate="no" aria-hidden="true"><span>१३९</span></div>`;
const CSS = `.mark139{position:absolute;top:0;left:0;right:0;margin:0;padding:1px 0 0;text-align:center;line-height:1;pointer-events:none;user-select:none;z-index:2147483647;font-family:"Noto Sans Devanagari","Mukta","Nirmala UI","Mangal","Kohinoor Devanagari","Devanagari Sangam MN",sans-serif;font-size:6px;font-weight:700;color:#0B2A6B}
.mark139 span{display:inline-block;border-bottom:.5px solid #7A1010;padding-bottom:.5px;padding-left:3px;padding-right:3px;background:#FFFAF2;border-radius:2px}`;
const norm = (s: string) => s.replace(/\r\n/g, "\n");
const count = (s: string, needle: string) => s.split(needle).length - 1;

const PUB = "apps/web/public";
const walkHtml = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === "node_modules" ? [] : walkHtml(`${d}/${e.name}`)) : e.name.endsWith(".html") ? [`${d}/${e.name}`] : []);
const STATIC = walkHtml(PUB); // every html page, in every folder (the generated trust.html too: tools/make-trust.ts)
const CSS_IN_APP_CSS = new Set([`${PUB}/z.html`, `${PUB}/zc.html`]); // their policy is style-src 'self': the CSS comes from app.css
// Pages built in code: file -> how many page templates it holds (e-mails are not pages: brand.ts, report-email.ts).
const BUILT: Record<string, number> = {
  "apps/edge/src/admin.ts": 1, "apps/edge/src/people.ts": 2, "apps/edge/src/v2-certs.ts": 1, "apps/edge/src/trust-page.ts": 1, "packages/billing/src/index.ts": 1,
};

describe("mark 139: the approved text", () => {
  test("shared source holds exactly the approved markup and CSS", () => {
    const s = norm(read("apps/edge/src/mark139.ts"));
    expect(s).toContain(CSS); expect(s).toContain(MARK);
  });
  test("the approved numbers are in the CSS", () => {
    for (const t of ["#0B2A6B", "#7A1010", "font-size:6px", "font-weight:700", ".5px solid", "padding-bottom:.5px", "pointer-events:none", "user-select:none", "position:absolute"]) expect(CSS).toContain(t);
    expect(MARK).toContain("१३९"); // १३९
  });
});

describe("mark 139: Devanagari only, never Latin digits (owner ruling, 2 Dec 2026: the same form as the home site)", () => {
  const DEV = "१३९"; // the three Devanagari digits one, three, nine
  const markTexts = (s: string) => [...norm(s).matchAll(/class="mark139[^"]*"[^>]*>\s*<span>([^<]*)<\/span>/g)].map((m) => m[1]!);
  test("every mark on every static page is the three Devanagari digits, lang hi, first in the body", () => {
    for (const f of STATIC) { const t = markTexts(read(f)); expect([f, t]).toEqual([f, [DEV]]); }
  });
  test("the built pages, the shared source and the style sheet hold no mark with Latin digits", () => {
    for (const f of [...Object.keys(BUILT), "apps/edge/src/mark139.ts", `${PUB}/app.css`]) for (const t of markTexts(read(f))) expect([f, t]).toEqual([f, DEV]);
    expect(MARK).toContain(`lang="hi"`); expect(MARK).toContain(`<span>${DEV}</span>`); expect(MARK).not.toMatch(/<span>[^<]*[0-9][^<]*<\/span>/);
  });
  test("no picture or text form of the mark uses Latin 139 (svg text, image text)", () => {
    const svgs = readdirSync(join(ROOT, PUB), { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith(".svg")).map((e) => e.name);
    expect(svgs.length).toBeGreaterThan(0);
    for (const n of svgs) expect([n, />\s*139\s*</.test(read(`${PUB}/${n}`))]).toEqual([n, false]);
  });
  test("the checker catches a Latin mark (planted text)", () => {
    expect(markTexts('<body><div class="mark139 notranslate" lang="hi" translate="no" aria-hidden="true"><span>139</span></div>')).toEqual(["139"]);
    expect(markTexts(MARK)).toEqual([DEV]);
  });
});

describe("mark 139: every static page", () => {
  test("there are pages to check", () => { expect(STATIC.length).toBeGreaterThan(40); });
  for (const f of STATIC) {
    test(f, () => {
      const s = norm(read(f));
      expect(count(s, 'class="mark139 notranslate"')).toBe(1); expect(count(s, 'class="mark139')).toBe(1);
      expect(count(s, MARK)).toBe(1);
      const body = /<body[^>]*>/.exec(s)![0];
      expect(s).toContain(body + MARK); // first child of <body>
      if (CSS_IN_APP_CSS.has(f)) { expect(count(s, ".mark139")).toBe(0); expect(s).toContain('href="/app.css"'); }
      else expect(count(s, CSS)).toBe(1);
    });
  }
  test("app.css carries the CSS once (for the pages with no inline style)", () => { expect(count(norm(read(`${PUB}/app.css`)), CSS)).toBe(1); });
});

describe("mark 139: pages built in code", () => {
  for (const [f, n] of Object.entries(BUILT)) {
    test(f, () => {
      const s = norm(read(f));
      if (f.startsWith("packages/")) { expect(count(s, CSS)).toBe(1); expect(count(s, MARK)).toBe(1); }
      else { expect(count(s, "${MARK139_HTML}")).toBe(n); expect(count(s, "${MARK139_CSS}")).toBe(n); expect(s).toContain('from "./mark139"'); }
    });
  }
  test("no other source builds a whole page unnoticed (e-mails are the only ones left out)", () => {
    const left = new Set(["apps/edge/src/brand.ts", "apps/edge/src/report-email.ts", "apps/edge/src/mark139.ts"]);
    const found: string[] = [];
    const walk = (d: string) => { for (const e of readdirSync(join(ROOT, d), { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "test") continue;
      const p = `${d}/${e.name}`;
      if (e.isDirectory()) walk(p); else if (/\.(ts|mjs|js)$/.test(e.name) && /<!doctype html/i.test(read(p))) found.push(p);
    } };
    walk("apps/edge/src"); walk("packages"); walk("pages/functions"); walk("apps/cron/src");
    expect(found.filter((p) => !(p in BUILT) && !left.has(p))).toEqual([]);
  });
  test("the invoice fragment shown on the payment-done screen (which has its own mark) strips the mark, on the fragment path", () => {
    expect(count(read("apps/edge/src/payments.ts"), 'class="mark139[^"]*"')).toBe(1);
  });
});

// ---- 2 Dec 2026, final owner ruling: the mark is a STATIC SYMBOL, only Devanagari, on every product, in e-mails as well as on pages ----
import { pageHtml, plainToHtml } from "../src/brand";
import { MARK139_MAIL, withMailMark } from "../src/mark139";
import { aiLinkMail, coHostLinkMail, draftReminderMail, helpDeskPublishedMail, hostLinkMail, newUseAlertMail, signInMail } from "../src/mails";

const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xff10]; // Latin, Arabic-Indic, Persian, Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, Thai, full-width
const triple = (z: number) => String.fromCodePoint(z + 1, z + 3, z + 9);
const DEVA = triple(0x966), OTHERS = ZEROS.filter((z) => z !== 0x966).map(triple); // the only allowed form, and every other way of writing the same three digits
/** The text inside the mark of an e-mail or a page. */
const marks = (s: string) => [...norm(s).matchAll(/class="(?:mark139|notranslate)[^"]*"[^>]*>\s*<span[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]!);
const mailMarkOk = (html: string): boolean => {
  const i = html.indexOf(DEVA); if (i < 0) return false;
  const tag = html.slice(Math.max(0, html.lastIndexOf("<div", i)), i);
  return tag.includes('translate="no"') && tag.includes('class="notranslate"') && tag.includes('lang="hi"') && /text-align:center/.test(tag) && /font-size:6px/.test(tag) && html.slice(0, html.lastIndexOf("<div", i)).indexOf('data-brand="header"') < 0 && OTHERS.every((o) => !html.includes(o));
};

describe("mark 139: the e-mail templates (final owner ruling, 2 Dec 2026)", () => {
  const O = "https://housie.corporatetambola.com";
  const MAILS: [string, string][] = [
    ["pageHtml (the wrapper every e-mail uses)", pageHtml("t", "<tr><td>x</td></tr>", O)],
    ["plainToHtml (reminders, invoice, report notes)", plainToHtml("t", "Hello there", O)],
    ["signInMail", signInMail(O, "123456", "tok").html],
    ["aiLinkMail", aiLinkMail(O, "ctk_abc", "start", Date.now() + 86_400_000).html],
    ["coHostLinkMail", coHostLinkMail(O, "ctk_abc", "boss@acme.com", Date.now() + 86_400_000).html],
    ["hostLinkMail", hostLinkMail(O, "ctk_abc", "Asha", "EV1").html],
    ["helpDeskPublishedMail", helpDeskPublishedMail(O, { eid: "EV1", aiHostKey: "ctk_abc", expiresMs: Date.now() + 86_400_000 }).html],
    ["newUseAlertMail", newUseAlertMail({ when: "now", country: "India", program: "x", kind: "AI", origin: O }).html],
    ["draftReminderMail", draftReminderMail(O, { eid: "EV1", hours: 24, startMs: Date.now() + 86_400_000 }).html],
  ];
  for (const [name, html] of MAILS) {
    test(name, () => {
      expect(count(html, DEVA)).toBe(1);
      expect(mailMarkOk(html)).toBe(true);
      expect(html.indexOf(MARK139_MAIL)).toBeGreaterThan(-1);
      expect(html.indexOf(MARK139_MAIL)).toBeLessThan(html.indexOf('data-brand="header"')); // at the very top, above the header row
    });
  }
  test("a mail whose builder skipped the wrapper still gets the mark when it is sent (safety net), and is not marked twice", () => {
    const bare = "<html><body><p>Hi</p></body></html>";
    expect(mailMarkOk(withMailMark(bare))).toBe(true); expect(count(withMailMark(bare), DEVA)).toBe(1);
    expect(count(withMailMark(withMailMark(bare)), DEVA)).toBe(1);
    expect(mailMarkOk(withMailMark("<p>no body tag</p>"))).toBe(true);
  });
  test("the report e-mail and every send path carry the mark in the source", () => {
    const r = norm(read("apps/edge/src/report-email.ts")); expect(count(r, "${MARK139_MAIL}")).toBe(1); expect(r).toContain('from "./mark139"');
    const b = norm(read("apps/edge/src/brand.ts")); expect(count(b, "${MARK139_MAIL}")).toBe(1);
    const p = norm(read("apps/edge/src/mail.ts")); expect(count(p, "withMailMark(")).toBe(2); // sendMail and sendReportMail
  });
  test("the checker itself fails a mail with no mark, with Latin digits and with another script (planted strings)", () => {
    expect(mailMarkOk("<body><div>nothing</div></body>")).toBe(false);
    expect(mailMarkOk(MARK139_MAIL.replace(DEVA, "139"))).toBe(false);
    for (const o of OTHERS) expect(mailMarkOk(MARK139_MAIL + o)).toBe(false);
    expect(mailMarkOk(MARK139_MAIL.replace('translate="no"', ""))).toBe(false);
    expect(mailMarkOk(MARK139_MAIL.replace(' class="notranslate"', ""))).toBe(false);
    expect(mailMarkOk(MARK139_MAIL)).toBe(true);
  });
});

describe("mark 139: only Devanagari, in no other script, on every page and mail; never in a language file", () => {
  test("no page, built page, e-mail template or style sheet writes the mark in Latin or in another script", () => {
    for (const f of [...STATIC, ...Object.keys(BUILT), "apps/edge/src/mark139.ts", "apps/edge/src/brand.ts", "apps/edge/src/report-email.ts", `${PUB}/app.css`]) {
      for (const t of marks(read(f))) expect([f, t]).toEqual([f, DEVA]);
      const body = read(f).replace(/<\/?[a-z][^>]*>/gi, " ");
      for (const o of OTHERS) expect([f, body.includes(`>${o}<`)]).toEqual([f, false]);
    }
  });
  test("every page mark carries translate=no, class notranslate and lang hi", () => {
    for (const f of STATIC) { const s = norm(read(f)); expect([f, s.includes('class="mark139 notranslate" lang="hi" translate="no"')]).toEqual([f, true]); }
  });
  test("the mark appears in no translation or dictionary file, in any script, and the language walker leaves fixed symbols alone", () => {
    const dir = `${PUB}/lang`; const langs = readdirSync(join(ROOT, dir)).filter((n) => n.endsWith(".js"));
    expect(langs.length).toBeGreaterThanOrEqual(2);
    for (const n of langs) {
      const s = read(`${dir}/${n}`);
      expect([n, s.includes(DEVA)]).toEqual([n, false]);
      for (const m of s.matchAll(/"((?:[^"\\]|\\.)*)"/g)) { const v = m[1]!.trim(); expect([n, v, v === "139" || OTHERS.includes(v)]).toEqual([n, v, false]); }
    }
    const ui = read(`${dir}/ui.js`); expect(ui).toContain('getAttribute("translate") === "no"'); expect(ui).toContain('classList.contains("notranslate")');
  });
  test("the language walker really skips a fixed symbol (run with a tiny fake page)", () => {
    const calls: string[] = []; // a text node inside translate="no" must not be handed to the dictionary
    const src = read(`${PUB}/lang/ui.js`);
    const mk = (nodeName: string, attrs: Record<string, string>, parent: any, nodeType = 1) => ({ nodeType, nodeName, parentNode: parent, getAttribute: (a: string) => attrs[a] ?? null, hasAttribute: (a: string) => a in attrs, classList: { contains: (c: string) => (attrs.class ?? "").split(" ").includes(c) }, firstChild: null as any, nextSibling: null as any, nodeValue: "" as string });
    const body = mk("BODY", {}, null); const div = mk("DIV", { translate: "no", class: "mark139 notranslate" }, body); const txt: any = mk("#text", {}, div, 3); txt.nodeValue = "Hello"; div.firstChild = txt; body.firstChild = div;
    const other: any = mk("P", {}, body); const t2: any = mk("#text", {}, other, 3); t2.nodeValue = "Hello"; other.firstChild = t2; div.nextSibling = other;
    const w: any = { localStorage: { getItem: () => "xx", setItem() {} }, document: { documentElement: {}, body, readyState: "complete", addEventListener() {} }, location: { reload() {} }, MutationObserver: undefined };
    w.window = w; new Function("window", "document", "localStorage", "location", "MutationObserver", src)(w, w.document, w.localStorage, w.location, undefined);
    w.CTLang.add("xx", "Test", { ui: { Hello: "Namaste" } }); w.CTLang.apply(body);
    calls.push(txt.nodeValue, t2.nodeValue);
    expect(calls).toEqual(["Hello", "Namaste"]); // the plain text changed, the fixed symbol's text did not
  });
});

// Audit gaps of PR 49: the mark must be FIRST in the html of a mail, and be the first line of the TEXT part (and of the copy kept in the outbox); digits somewhere in the body must not count as "already marked".
import { afterEach, beforeEach } from "bun:test";
import { makeD1 } from "./d1-sqlite";
import { sendMail, sendReportMail, sentReports } from "../src/mail";
import { type PayEnv } from "../src/payments";
import { MARK139_TEXT, withTextMark } from "../src/mark139";
describe("mark 139: first place in html and text of every e-mail", () => {
  const afterBody = (h: string) => h.slice(h.search(/<body[^>]*>/i) + /<body[^>]*>/i.exec(h)![0].length);
  test("withMailMark puts the mark first after the body tag; a late mark is moved up; digits in the text do not count as marked", () => {
    for (const h of ["<html><body><p>Hi</p></body></html>", `<html><body style="x"><p></p>${MARK139_MAIL}</body></html>`, `<html><body><p>Order ${DEVA}</p></body></html>`]) {
      const out = withMailMark(h); expect(afterBody(out).startsWith(MARK139_MAIL)).toBe(true); expect(count(out, MARK139_MAIL)).toBe(1); expect(withMailMark(out)).toBe(out);
    }
  });
  test("a mail with no body tag gets the mark in front", () => { expect(withMailMark(`<p>x</p>${MARK139_MAIL}`).startsWith(MARK139_MAIL)).toBe(true); });
  test("every e-mail template has the mark as the first thing in its body", () => {
    const O = "https://housie.corporatetambola.com";
    for (const h of [pageHtml("t", "<tr><td>x</td></tr>", O), plainToHtml("t", "Hello", O), signInMail(O, "123456", "tok").html, draftReminderMail(O, { eid: "EV1", hours: 24, startMs: Date.now() + 86_400_000 }).html])
      expect(afterBody(h).trimStart().startsWith(MARK139_MAIL)).toBe(true);
  });
  test("withTextMark: Devanagari mark on its own first line, once", () => {
    expect(MARK139_TEXT).toBe(DEVA);
    const t = withTextMark("Hello"); expect(t.split("\n")[0]).toBe(DEVA); expect(withTextMark(t)).toBe(t);
    expect(withTextMark(`Order ${DEVA} here`).split("\n")[0]).toBe(DEVA); // digits further down do not stand in for the first line
  });
  describe("sent mails", () => {
    let env: PayEnv; let raw: ReturnType<typeof makeD1>["raw"]; const realFetch = globalThis.fetch;
    beforeEach(() => { const d = makeD1(); raw = d.raw; env = { DB: d.db, ORGANIZER_SECRET: "plat", RUNNER_KEY: "test-runner-key-test-runner-key-test0000", DAILY_WRITE_BUDGET: "100000", PUBLIC_ORIGIN: "https://tambola.test" } as PayEnv; });
    afterEach(() => { (globalThis as any).fetch = realFetch; });
    test("the stored outbox text of a mail with no mail key starts with the mark", async () => {
      await sendMail(env, env.DB as any, "a@acme.com", "Hello", "Plain body.", Date.now());
      const body = (raw.prepare("SELECT body FROM outbox").get() as any).body as string; expect(body.split("\n")[0]).toBe(DEVA);
    });
    test("the text and the html sent to the mail service both start with the mark", async () => {
      let sent: any = null; env = { ...env, RESEND_API_KEY: "re_test" } as PayEnv;
      (globalThis as any).fetch = async (_u: string, init: any) => { sent = JSON.parse(init.body); return new Response("{}", { status: 200 }); };
      expect(await sendMail(env, env.DB as any, "a@acme.com", "Hello", "Plain body.", Date.now())).toBe(true);
      expect(sent.text.split("\n")[0]).toBe(DEVA); expect(afterBody(sent.html).trimStart().startsWith(MARK139_MAIL)).toBe(true);
      sent = null; (globalThis as any).fetch = async (_u: string, init: any) => { sent = JSON.parse(init.body); return new Response("{}", { status: 200 }); };
      expect(await sendReportMail(env, "a@acme.com", "Report", "Report body.", [{ filename: "r.pdf", content: new Uint8Array([1]) }])).toBe(true);
      expect(sent.text.split("\n")[0]).toBe(DEVA); expect(afterBody(sent.html).trimStart().startsWith(MARK139_MAIL)).toBe(true);
    });
  });
});
