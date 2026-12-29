# Corporate Housie (Tambola): knowledge file

Central theme (29 Dec 2026): see KNOWLEDGE.md in FChecklist/corporate-home.

**1.17.33** (29 Dec 2026, not deployed by this change): The list of people waiting to come in now says "Nobody is left out." An invoice now says "GST is not applicable".

**Version 1.17.36** (29 Dec 2026, not deployed by this change): In the last step before publishing, every line of the check now has a Change link that opens the step where that answer was given. No price, key, payment, mode or TEST_MODE change. No D1 migration. REG-S1421.

**Version 1.17.35** (29 Dec 2026, not deployed by this change): When an Organizer adds a list of IDs, the screen now shows the sentence that is recorded: I am allowed to use these IDs for this game. The people have been told.

**1.17.34** (29 Dec 2026, not deployed by this change): The Co-host page of a paid game no longer says it is waiting for payment. The game report PDF shows when a played game started and how many numbers were called. Prizes for one ticket of a two-ticket game show readable names. The Ready check ticks "Prizes chosen" for games set up with the prize planner. The small mark at the top of pages is easier to read on dark backgrounds. The pricing pages no longer mark one size as "Most chosen". The game report PDF shows the rupee sign.

Before that: Version **1.17.33** (28 Dec 2026, not deployed by this change; the waiting list says nobody is left out; invoice tax line wording).

Before that: Version **1.17.32** (28 Dec 2026, not deployed by this change; new games by invitation and ID only, fixed winners, Sign out on the server).

- Where things are: `KNOWLEDGE-MAP.md`, `docs/`, `CHANGELOG.md`.
- Release number: `version.json`, `package.json`, the top entry of `apps/edge/src/releases.json` and of `pages/changes.json`.
- Customer-facing list of changes: `pages/changes.json`, served at `/changes`.
- The legal document is on the home site; `pages/build.mjs` redirects the old legal addresses to it.
