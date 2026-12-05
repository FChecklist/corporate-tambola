# Release 1.17.6 (5 Dec 2026): audit Lows after 1.17.5

- Source: ops-register `audit-reports/2026-12-05/housie-1175-A.md` (L1, L2) and `housie-1175-B.md` BOSS addendum (H175-L1, H175-L2).
- H175-L1 CSP: `pages/build.mjs` CSP and PAYCSP and `apps/web/public/_headers` (/pay.html, /pay) no longer list any razorpay.com host in script-src, connect-src or frame-src. Checked first: no page or script loads checkout.js since 1.17.5, and the browser never calls Razorpay (orders are server-side). `itservices-rajat-agarwal.pages.dev` stays in frame-src (pay.js / paylink.js show the IT Services record page).
- H175-L2 Trust page: the row "checkout.razorpay.com, api.razorpay.com: Payment through Razorpay" is now "console.corporatetambola.com: Payment is made only in the console, kindly handled by Moneypenny, IT Services by Rajat Agarwal and Razorpay. Participants never pay." (trust.html and trust-page.ts).
- Audit A L1 pay-mode locks: `payViaConsoleOn(env)` in pay.ts = `PAY_VIA_CONSOLE !== undefined && !== "0"`, the same rule as `placeOrder`. Used by `ownOrderRefusal`, `/api/payments/status` (`viaConsole`) and `payViaConsoleBlock` (console-adapter.ts). A mistyped value (e.g. "true") now refuses with 410 and reports `viaConsole: true`; unset or "0" unchanged (rollback path).
- Service-worker cache unchanged (`ct-game-v51`): no cached script changed.
- Tests: `apps/edge/test/lows-1-17-6.test.ts`. Rollback: deploy 1.17.5 again (87ab860).
