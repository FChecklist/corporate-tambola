# Release 1.17.1 (4 Dec 2026): payment is made in the console

- `PAY_VIA_CONSOLE` is "1" in `pages/wrangler.toml`. An organizer pays in the console with credits; a short buy opens the secure payment window (Razorpay) of IT Services by Rajat Agarwal; the console then sends this game a signed paid notice.
- The game's own pay, credit and proforma routes answer 410 "Payments for this game are made in your console."; the pay screen says so and links to the console.
- Not changed: prices, price table, refund wording, seller name, `CONSOLE_PUBKEYS`.
- Check after deploy: `/version.json` says 1.17.1; `/api/status/health` ok; `/api/payments/status` has `viaConsole: true`.
- Rollback: set `PAY_VIA_CONSOLE = "0"` (free path only) or deploy 1.17.0 again.
