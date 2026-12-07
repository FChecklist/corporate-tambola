// 1.17.7 (owner, 6 Dec 2026): the pricing and pay pages show prices in the visitor's currency, picked by IP: India -> INR, the rest of the world -> US$
// (unknown -> INR). The visitor can switch; the choice is kept in this browser (cur.js). The only price list stays TB.PACKS / packages/shared/src/pricing.ts.
// Also: Cloudflare's JavaScript Detections script is put into every HTML page by the zone as one inline <script>; with our script-src (no 'unsafe-inline')
// the browser blocked it (the "inline footer script on /pay" Low). Cloudflare adds the nonce it finds in the CSP response header to the script it injects,
// so these pages get a fresh nonce per request. No inline script of our own is added: the currency travels in a <meta> tag.

export type Cur = "INR" | "USD";

/** IN -> INR; any real country -> USD; unknown, XX (none) or T1 (Tor) -> INR. 1.17.11 (UAT): a code that is not two letters, such as "A1" (Cloudflare "anonymous proxy / unknown"), is unknown -> INR, the same rule as the console (functions/_lib/pay-core.ts). */
export function currencyByCountry(country: string | null | undefined): Cur {
  const c = String(country || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c) || c === "XX" || c === "T1") return "INR";
  return c === "IN" ? "INR" : "USD";
}

/** request.cf.country first (Cloudflare's own field), else the CF-IPCountry header. */
export function countryOf(req: Request): string {
  const cf = (req as unknown as { cf?: { country?: unknown } }).cf;
  if (cf && typeof cf.country === "string" && cf.country) return cf.country;
  return req.headers.get("CF-IPCountry") || "";
}

/** The pages that show prices and get the currency meta + nonce. */
export const PRICE_PAGE = /^\/(pay|pricing)(\.html)?$/;

/** Adds 'nonce-<n>' to script-src (and to default-src's place if script-src is missing). Nothing else in the policy changes. */
export function cspWithNonce(csp: string, nonce: string): string {
  const tok = `'nonce-${nonce}'`;
  if (/(^|;)\s*script-src\s/.test(csp)) return csp.replace(/((?:^|;)\s*script-src\s+)/, `$1${tok} `);
  return csp.replace(/;?\s*$/, `; script-src 'self' ${tok}`);
}

/** Puts <meta name="tb-cur" content="INR|USD"> right after <head ...>. */
export function withCurrencyMeta(html: string, cur: Cur): string {
  const meta = `<meta name="tb-cur" content="${cur}">`;
  return /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (m) => m + meta) : meta + html;
}

/** The middleware step for /pay and /pricing: same page, the visitor's currency in a meta tag, a per-request nonce in the CSP, never cached. */
export async function decoratePricePage(req: Request, res: Response, nonce: string): Promise<Response> {
  const url = new URL(req.url);
  if (req.method !== "GET" || !PRICE_PAGE.test(url.pathname) || res.status !== 200 || !/text\/html/i.test(res.headers.get("content-type") || "")) return res;
  const html = withCurrencyMeta(await res.text(), currencyByCountry(countryOf(req)));
  const out = new Response(html, { status: res.status, statusText: res.statusText, headers: res.headers });
  const csp = out.headers.get("Content-Security-Policy");
  if (csp) out.headers.set("Content-Security-Policy", cspWithNonce(csp, nonce));
  out.headers.set("Cache-Control", "private, no-store");
  out.headers.delete("ETag");
  out.headers.append("Vary", "CF-IPCountry");
  return out;
}

export const newNonce = (): string => { const b = new Uint8Array(16); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/[^A-Za-z0-9]/g, ""); };
