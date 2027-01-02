// Cloudflare Pages middleware: the old *.pages.dev address redirects page requests (301) to the real address; /api/* keeps working as before.
// 1.17.7: /pay and /pricing get the visitor's currency by IP (meta tb-cur) and a per-request CSP nonce (apps/edge/src/visitor-currency.ts).
import { oldPayPageRedirect } from "../../apps/edge/src/console-pay";
import { domainRedirect } from "../../apps/edge/src/domain-redirect";
import { BRAND } from "../../apps/edge/src/brand";
import { withSearchHeaders } from "../../apps/edge/src/search-visibility";
import { decoratePricePage, newNonce, PRICE_PAGE } from "../../apps/edge/src/visitor-currency";

// Live check 30 Dec 2026: Cloudflare adds its own bot-check script to each page and the security policy blocked it. It puts the policy's one-time code (nonce)
// on that script, so every page gets a fresh one. Nothing else in the policy changes. The page is not stored, so an old code is never reused.
export function withBotCheckNonce(req: Request, res: Response): Response {
  const csp = res.headers.get("Content-Security-Policy");
  if (req.method !== "GET" || res.status !== 200 || !csp || csp.includes("'nonce-") || !/text\/html/i.test(res.headers.get("content-type") || "")) return res;
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const out = new Response(res.body, res);
  const tok = `'nonce-${nonce}'`;
  out.headers.set("Content-Security-Policy", /(^|;)\s*script-src\s/.test(csp) ? csp.replace(/((?:^|;)\s*script-src\s+)/, `$1${tok} `) : csp.replace(/;?\s*$/, `; script-src 'self' ${tok}`));
  out.headers.set("Cache-Control", "private, no-store");
  out.headers.delete("ETag");
  out.headers.delete("Last-Modified");
  return out;
}

const handle = async (ctx: { request: Request; env: any; next: () => Promise<Response> }) => {
  const r = domainRedirect(ctx.request, ctx.env.PUBLIC_ORIGIN || BRAND.defaultOrigin);
  if (r) return r;
  const old = oldPayPageRedirect(ctx.request, ctx.env); // WO-24: the payment pages are gone; their old addresses go to the console
  if (old) return old;
  const res = await ctx.next();
  if (!PRICE_PAGE.test(new URL(ctx.request.url).pathname)) return res;
  try { return await decoratePricePage(ctx.request, res, newNonce()); } catch { return res; }
};

// 28 Dec 2026 (REG-S1389): every answer leaves here hidden from search engines unless it is one of the named public pages.
export const onRequest = async (ctx: { request: Request; env: any; next: () => Promise<Response> }) =>
  withSearchHeaders(ctx.request, withBotCheckNonce(ctx.request, await handle(ctx)), ctx.env.PUBLIC_ORIGIN || BRAND.defaultOrigin);
