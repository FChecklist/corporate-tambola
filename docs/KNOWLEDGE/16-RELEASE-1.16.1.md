# Release 1.16.1 (2 Dec 2026): games strip through the console

- The strip at the top of every public page: Bingo and Lucky Draw open `console.corporatetambola.com` with `?from=housie&visit=first&demo=<game>`. Tambola is this site and stays marked. No other change.
- Check after deploy: `GET /gamesbar.js` shows the two console links; click Bingo and Lucky Draw in the strip.
- Rollback: deploy 1.16.0 again.
