# Release 1.16.0 (2 Dec 2026): Housie through the console, free path

- Console path: console sign-in (`/api/console/session`), hand-off (`/api/console/handoff`), `signin.html`, then Housie's own organizer screens. The console never shows a game itself.
- Settings: `CONSOLE_PUBKEYS` (public) and `PAY_VIA_CONSOLE = "0"` in `pages/wrangler.toml`. `PUBLIC_ORIGIN` is not set in that file; if it is ever set on the Pages project it must be exactly `https://housie.corporatetambola.com`.
- Free means a free (demo) game of up to 10 people: `config.demo`. The console's free try makes one.
- Check after deploy: `GET /api/console/capabilities` answers `ok` with `origin` equal to the address above; `GET /api/status/health` has `go_live.free_only` true and no problems.
- Rollback: remove the two settings and deploy again (the console routes answer 404 again); the page changes act only on a console hand-off.
- Keys: the console takes only a key it made (creator `c:` person or `r:` role). A hand-off after the game ends gives a read-only results key (`console-report`) for the report period. Payment: with `PAY_VIA_CONSOLE` "0" the signed payable route shows nothing and the paid-notice route refuses.
- Live from deploy: setting `CONSOLE_PUBKEYS` makes the console's invitation mails and signed payable and paid-notice routes answer. `PUBLIC_ORIGIN` is not set in `pages/wrangler.toml`.
- Limits: see the Known limits in `CHANGELOG.md` for 1.16.0.
