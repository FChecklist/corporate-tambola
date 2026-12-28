// Cloudflare Pages middleware: the old *.pages.dev address redirects page requests (301) to the real address; /api/* keeps working as before.
// 1.17.7: /pay and /pricing get the visitor's currency by IP (meta tb-cur) and a per-request CSP nonce (apps/edge/src/visitor-currency.ts).
import { oldPayPageRedirect } from "../../apps/edge/src/console-pay";
import { domainRedirect } from "../../apps/edge/src/domain-redirect";
import { BRAND } from "../../apps/edge/src/brand";
import { withSearchHeaders } from "../../apps/edge/src/search-visibility";
import { decoratePricePage, newNonce, PRICE_PAGE } from "../../apps/edge/src/visitor-currency";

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
  withSearchHeaders(ctx.request, await handle(ctx), ctx.env.PUBLIC_ORIGIN || BRAND.defaultOrigin);
