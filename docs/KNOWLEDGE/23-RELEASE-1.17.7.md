# Release 1.17.7 (6 Dec 2026)

Owner rules: India -> INR, rest of the world -> US$, by IP; the host can switch. One price list (TB.PACKS, 8 sizes). Shown as "US$", never "USD"; no GST line on US$. Payment only console -> Moneypenny -> IT Services -> Razorpay.

## What changed
- Currency by IP: `apps/edge/src/visitor-currency.ts`, called from `pages/functions/_middleware.ts` for /pay and /pricing only. `request.cf.country` first, then `CF-IPCountry`. IN -> INR; any other country -> USD; unknown, XX, T1 -> INR. Written into the page as `<meta name="tb-cur" content="INR|USD">` (no inline script).
- Switch: `apps/web/public/cur.js` (`window.TBCUR`). localStorage `tb-cur` wins over the IP guess. Pricing page: both columns stay in the HTML; the chosen currency hides the other column.
- /pay (payment via the console): the card lists the 8 sizes in the chosen currency from `TB.PACKS`, and "Open my console" links to `<console>/?currency=INR|USD`. Note: the console's pay step today reads the host's choice from its own session switch (`zf-paycur`) and its `/pay/quote?currency=`; reading `?currency=` from the console address is a console-side follow-up.
- CSP nonce: Cloudflare's zone injects one inline JavaScript Detections script into every HTML page; our script-src blocked it. Cloudflare copies a nonce found in the CSP response header onto that script, so /pay and /pricing now get a fresh nonce per request (not cached). Other pages are unchanged (the script stays blocked there, harmless).
- Flag reader: `apps/edge/src/pay-flag.ts` `payViaConsoleOn` = written and not "0". Used everywhere the flag is read (pay.ts, worker.ts status + ledger C, lifecycle.ts credit tick, cancel.ts, console-origin.ts goLiveState, console-adapter.ts payOff). A typo such as "true" now means "console" everywhere (before: own checkout refused but console told nothing payable).
