# Release 1.16.0 (1 Dec 2026): Housie through the console, free path

- Console path: console sign-in (`/api/console/session`), hand-off (`/api/console/handoff`), `signin.html`, then Housie's own organizer screens. The console never shows a game itself.
- Settings: `CONSOLE_PUBKEYS` (public) and `PAY_VIA_CONSOLE = "0"` in `pages/wrangler.toml`. `PUBLIC_ORIGIN`, if set on the Pages project, must be the address the console uses for Housie (`https://housie.corporatetambola.com`).
- Free means a free (demo) game of up to 10 people: `config.demo`. The console's free try makes one.
- Check after deploy: `GET /api/console/capabilities` answers `ok` with `origin` equal to the address above; `GET /api/status/health` has `go_live.free_only` true and no problems.
- Rollback: remove the two settings and deploy again (the console routes answer 404 again); the page changes act only on a console hand-off.
- Limits: see the Known limits in `CHANGELOG.md` for 1.16.0.
