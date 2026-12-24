// WO-24 / HSE-05: the ONE address a person is sent to when a game is to be paid for. This site has no payment page of its own.
export const consolePayUrl = (env: unknown): string => String((env as { CONSOLE_ORIGIN?: string } | null | undefined)?.CONSOLE_ORIGIN || "https://console.corporatetambola.com").replace(/\/+$/, "") + "/";
/** Addresses of the removed payment pages. Old mails and bookmarks still hold them, so they are sent on to the console (pages/functions/_middleware.ts). */
export const OLD_PAY_PAGE = /^\/(pay|paylink|paytest)(\.html)?\/?$/;
export const oldPayPageRedirect = (req: Request, env: unknown): Response | null =>
  OLD_PAY_PAGE.test(new URL(req.url).pathname) ? new Response(null, { status: 302, headers: { location: consolePayUrl(env), "cache-control": "no-store" } }) : null;
