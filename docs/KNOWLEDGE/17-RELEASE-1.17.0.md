# Release 1.17.0 (2 Dec 2026): Housie follows the Corporate Games standard

- Name Corporate Housie (Tambola) everywhere a visitor reads it; one free line, "Free up to 10 people", opening the console; no we/our/us, erase, engagement, Rs or 100,000 on the static pages; three games in every list, all through the console; three cups on the price pages; own Terms link in the agreement line; 44 px buttons; reduced-motion guard.
- Mark 139 at the top centre of every page (owner order of 25 Nov 2026): markup, CSS and guard test come from PR #41, which this release replaces (guard: `apps/edge/test/mark139.test.ts`; the shared source for worker pages is `apps/edge/src/mark139.ts`).
- Only India as the place (owner ruling X8): no page, legal page, `llms.txt`, Trust page, mail or invoice source shows a street, building, town, state or pin code; kept by the X8 block of `apps/web/test/games-standard-1-17-0.test.ts`. The live site shows the old text until deploy.
- Not changed: payment code (OFF), checkout price list, organizer/player app strings, logo files, the two PDFs. See CHANGELOG 1.17.0 "Not done".
- Check after deploy: `/version.json` says 1.17.0; the agreement link opens `/terms#terms`; the menu entry "Free up to 10 people" opens the console; `/gamesbar.js?v=6` lists three games.
- Rollback: deploy 1.16.1 again.
