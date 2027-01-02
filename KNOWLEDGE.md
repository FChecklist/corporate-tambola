# Corporate Housie (Tambola): knowledge file

**1.17.33** (29 Dec 2026, not deployed by this change): The list of people waiting to come in now says "Nobody is left out." An invoice now says "GST is not applicable".

**Version 1.17.55** (2 Jan 2027, not deployed by this change): On a phone, the game name in the top bar is no longer cut off. On the demo page the word Video shows once, and no start time shows before you press Run Demo.

**Version 1.17.54** (2 Jan 2027, not deployed by this change): The warning in the box that opens when you press Claim with no prize is now dark and easy to read.

**Version 1.17.53** (2 Jan 2027, not deployed by this change): The red Yes button in the confirm boxes (end the game, delete data) shows again.

**Version 1.17.52** (2 Jan 2027, not deployed by this change): Sign in again now brings you back to your game.

**Version 1.17.51** (2 Jan 2027, not deployed by this change): The mobile number box at Publish now says it is required. If your sign-in has run out, a message says so with a Sign in again button. A button that is saving shows Working and cannot be pressed twice.

**Version 1.17.50** (2 Jan 2027, not deployed by this change): The game name at the top of the ticket page is no longer cut off on a phone.

**Version 1.17.49** (2 Jan 2027, not deployed by this change): The waiting list swipes sideways on a phone.

**Version 1.17.48** (2 Jan 2027, not deployed by this change): Set-up steps have Back and Next; a saved draft is no longer overwritten by older answers.

**Version 1.17.47** (2 Jan 2027, not deployed by this change): The ID list can be loaded from a CSV file.

**Version 1.17.46** (2 Jan 2027, not deployed by this change): A draft game opened again shows its saved details, so saving no longer replaces them with blank or default answers.

**Version 1.17.45** (2 Jan 2027, not deployed by this change): The public pages ask before navigation data is collected; the bot check script is allowed by the page policy.

**Version 1.17.44** (31 Dec 2026, not deployed by this change): Reliability and safety fixes to winners, e-mails, the demo link and server secret checks; old checkout code removed.

**Version 1.17.43** (31 Dec 2026, not deployed by this change): The More tools button no longer covers headings or other text on the page.

**Version 1.17.42** (30 Dec 2026, not deployed by this change): The delete button on the new dashboard asks before it deletes. A finished game's report e-mail is sent before its participant data can be deleted by hand. The e-mail that says participant data was deleted is sent again if it does not go the first time. See `apps/edge/src/deletion.ts`.

**Version 1.17.41** (29 Dec 2026, not deployed by this change): Narrower access to participant details.

**Version 1.17.40** (29 Dec 2026, not deployed by this change): The report e-mail and the PDF describe prizes according to the rules of the game they are about.

**Version 1.17.39** (29 Dec 2026, not deployed by this change): Claim pauses are handled more reliably. Internal housekeeping of the counters that limit repeated requests. The counters that limit repeated requests from one network start again once when this release goes out.

**Version 1.17.38** (29 Dec 2026, not deployed by this change): A game on legal hold is now kept when the Organizer asks to delete it, closes the account or confirms deletion by e-mail. The person is told it is on hold and nothing is deleted. The records of the country, network prefix and program a Host, Co-host or AI link was used from are now deleted after 365 days, also while the link still works. The Organizer's and Host's AI assistant link has a read-only help that answers how-to questions. The game pages now say that Housie and Bingo are won by pressing Claim, and that a Lucky Draw needs no claim. The join screen and the Claim button say it too.

**Version 1.17.37** (29 Dec 2026, not deployed by this change): The Trust page now says what is kept of a winner: participant data is auto-deleted within 24 hours after the game, except a winner's joining details, which are kept for 365 days with the prize record. The AI assistant can show the payment page address with the amount to pay for a published game that is not yet paid. The organizer opens it and pays; the AI never pays. The fact about what guests and Co-hosts give now matches what the game asks for. The legal and Trust pages now say they were drafted with AI and reviewed by the management of IT Services by Rajat Agarwal. The Is this you? check no longer sends back any part of a listed person's name.

**Version 1.17.35** (29 Dec 2026, not deployed by this change): When an Organizer adds a list of IDs, the screen now shows the sentence that is recorded: I am allowed to use these IDs for this game. The people have been told.

**1.17.34** (29 Dec 2026, not deployed by this change): The Co-host page of a paid game no longer says it is waiting for payment. The game report PDF shows when a played game started and how many numbers were called. Prizes for one ticket of a two-ticket game show readable names. The Ready check ticks "Prizes chosen" for games set up with the prize planner. The small mark at the top of pages is easier to read on dark backgrounds. The pricing pages no longer mark one size as "Most chosen". The game report PDF shows the rupee sign.

Before that: Version **1.17.33** (28 Dec 2026, not deployed by this change; the waiting list says nobody is left out; invoice tax line wording).

Before that: Version **1.17.32** (28 Dec 2026, not deployed by this change; new games by invitation and ID only, fixed winners, Sign out on the server).

- Where things are: `KNOWLEDGE-MAP.md`, `docs/`, `CHANGELOG.md`.
- Release number: `version.json`, `package.json`, the top entry of `apps/edge/src/releases.json` and of `pages/changes.json`.
- Customer-facing list of changes: `pages/changes.json`, served at `/changes`.
- The legal document is on the home site; `pages/build.mjs` redirects the old legal addresses to it.
