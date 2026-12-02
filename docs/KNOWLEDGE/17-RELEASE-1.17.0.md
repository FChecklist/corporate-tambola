# Release 1.17.0 (2 Dec 2026): Housie follows the Corporate Games standard

- Name Corporate Housie (Tambola) everywhere a visitor reads it; one free line, "Free up to 10 people", opening the console; no we/our/us, erase, engagement, Rs or 100,000 on the static pages; three games in every list, all through the console; three cups on the price pages; own Terms link in the agreement line; 44 px buttons; reduced-motion guard.
- Not changed: payment code (OFF), checkout price list, organizer/player app strings, logo files, the two PDFs. See CHANGELOG 1.17.0 "Not done".
- Check after deploy: `/version.json` says 1.17.0; the agreement link opens `/terms#terms`; the menu entry "Free up to 10 people" opens the console; `/gamesbar.js?v=6` lists three games.
- Rollback: deploy 1.16.1 again.
