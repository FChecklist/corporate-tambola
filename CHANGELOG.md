# Changelog (Corporate Tambola)

Newest first. The owner-only release list the site reads is `apps/edge/src/releases.json`; this file adds the PR and audit lines the version standard asks for (marketing-ledger/plans/VERSION-AND-KNOWLEDGE-STANDARD-2026-11-20.md). Earlier releases (1.0.0 to 1.9.0) are in `releases.json`.

## 1.17.55 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or database change.

- On a phone, the game name in the top bar is no longer cut off. On the demo page the word Video shows once, and no start time shows before you press Run Demo.

## 1.17.54 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or database change.

- The warning in the box that opens when you press Claim with no prize is now dark and easy to read.

## 1.17.53 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or database change.

- The red Yes button in the confirm boxes (end the game, delete data) shows again.

## 1.17.52 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or database change. Audited change: sign-in return address.

- Sign in again now brings you back to your game.

## 1.17.51 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or database change. Audited change: plan step 12 organizer screens.

- The mobile number box at Publish now says it is required.
- If your sign-in has run out, a message says so with a Sign in again button.
- A button that is saving shows Working and cannot be pressed twice.

## 1.17.50 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20270102-HEADNAME.

- On a phone, the full game name now shows at the top of the ticket page beside the Sound button.

## 1.17.49 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20270102-WAITPHONE.

- On a phone, the organizer can swipe the waiting list sideways to reach the Let in and Not now buttons.

## 1.17.48 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20270102-REL8.

- Every set-up step has Back and Next. (PR 139, G-06)
- A reloaded page no longer saves older answers over a newer saved game, and the prize plan shows again after a refresh. (PR 148, G-02)
- The set-up step offers only brand colours that can be saved. (PR 151)
- The organizer can let waiting guests in and add an ID list on the set-up screen. (PR 150)
- Opening Housie from the console no longer says the link has run out on the first open. (PR 153)

## 1.17.47 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20270102-REL6.

- The ID list can be loaded from a CSV file. (PR 140, G-16)
- The example e-mail address in the ID list box is now a personal-style example. (PR 146)

## 1.17.46 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20270102-REL3.

- A draft game opened again shows its saved details, so saving no longer replaces them with blank or default answers. (PR 123, G-02)
- The public pages match the organizer and join screens of today. (PR 136, G-04)
- The join screen shows the ID box first. (PR 137, G-09)
- The report link is described correctly: it stops 19 hours after the game. (PR 138, G-11)
- A prize line no longer starts with a stray colon. (PR 141, G-19 part)
- Step 1 of setting up a game shows fewer occasion choices first, with More occasions for the rest. (PR 144, G-07 part)
- Organizers can tell another HR team about the game from their own WhatsApp or e-mail. (PR 142, wording approved by the owner on 2 Jan 2027)

## 1.17.45 - 2 Jan 2027

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20270102-REL1.

- The public pages ask once, with OK or No, thanks, before navigation data is collected. Nothing is recorded before OK.
- The hosting company's automatic bot check is no longer blocked by the page security rules.

## 1.17.44 - 31 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261231-REL2.

- A winner reported on a number that has not been called yet is not counted.
- When two results arrive at the same moment, the records follow the one marked as settled.
- Stronger protection against reminder and report e-mails being sent twice, and against a demo link being used twice.
- Removed old checkout code that was no longer used.

## 1.17.43 - 31 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261231-REL1.

- The More tools button no longer covers headings or other text on the page.

## 1.17.42 - 30 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261230-S4ERASE.

- The delete button on the new dashboard asks before it deletes.
- A finished game's report e-mail is sent before its participant data can be deleted by hand.
- The e-mail that says participant data was deleted is sent again if it does not go the first time.

## 1.17.41 - 29 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261229-S4GUEST.

- Narrower access to participant details.

## 1.17.40 - 29 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261229-S4ROWS.

- The report e-mail and the PDF describe prizes according to the rules of the game they are about.
- Page and speed measurements now respect Global Privacy Control and Do Not Track. (CHG-CORP_TAMBOLA-20261229-S4GPC)

## 1.17.39 - 29 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261229-S4SWEEP.

- Claim pauses are handled more reliably.
- Internal housekeeping of the counters that limit repeated requests.
- The counters that limit repeated requests from one network start again once when this release goes out.
- The go-live checklist says what is current and what is unverified.

## 1.17.38 - 29 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261229-S4QUEUE.

- A game on legal hold is now kept when the Organizer asks to delete it, closes the account or confirms deletion by e-mail. The person is told it is on hold and nothing is deleted.
- The records of the country, network prefix and program a Host, Co-host or AI link was used from are now deleted after 365 days, also while the link still works.
- The Organizer's and Host's AI assistant link has a read-only help that answers how-to questions.
- The game pages now say that Housie and Bingo are won by pressing Claim, and that a Lucky Draw needs no claim. The join screen and the Claim button say it too.

## 1.17.37 - 29 Dec 2026

Not deployed by this change. No price, key, payment setting, mode or TEST_MODE change. No D1 migration. Change id CHG-CORP_TAMBOLA-20261229-HSS4TRUST.

- The visitor code on the public pages now lasts at most one year from the day it was made, then a new one is made.
- The legal and Trust pages now say they were drafted with AI and reviewed by the management of IT Services by Rajat Agarwal.
- The Is this you? check no longer sends back any part of a listed person's name.
- The Trust page now says what is kept of a winner: participant data is auto-deleted within 24 hours after the game, except a winner's joining details, which are kept for 365 days with the prize record.
- The AI assistant can show the payment page address with the amount to pay for a published game that is not yet paid. The organizer opens it and pays; the AI never pays.
- The fact about what guests and Co-hosts give now matches what the game asks for.

## 1.17.36 - 29 Dec 2026

Not deployed by this change. No price, key, payment, mode or TEST_MODE change. No D1 migration. REG-S1421. Change id CHG-CORP_TAMBOLA-20261229-HSS4LEFT.

- In the last step before publishing, every line of the check now has a Change link that opens the step where that answer was given.

## 1.17.35 - 29 Dec 2026

Not deployed by this change. No price, key, payment, mode or TEST_MODE change. No D1 migration.

- When an Organizer adds a list of IDs, the screen now shows the sentence that is recorded: I am allowed to use these IDs for this game. The people have been told. (REG-S0429, consent version 2026-12-29-id.)

## 1.17.34 - 29 Dec 2026

Not deployed by this change. No price, key, payment, mode or TEST_MODE change. No D1 migration.

- The Co-host page of a paid game no longer says it is waiting for payment.
- The game report PDF shows when a played game started and how many numbers were called.
- Prizes for one ticket of a two-ticket game show readable names.
- The Ready check ticks "Prizes chosen" for games set up with the prize planner.
- The small mark at the top of pages is easier to read on dark backgrounds.
- The pricing pages no longer mark one size as "Most chosen".
- The game report PDF shows the rupee sign.
- The Trust and Contact pages now promise a reply within 7 days, the same as the Terms.

## 1.17.33 - 28 Dec 2026

Not deployed by this change. No price, key, payment, mode or TEST_MODE change. No D1 migration.

- The list of people waiting to come in now says "Nobody is left out."
- An invoice now says "GST is not applicable".

## 1.17.32 - 28 Dec 2026

Not deployed by this change. No switch, price, key or payment setting change. No D1 migration.

- Set-up step 4 has an optional team name and a choice of Retro or Modern ticket look. Participants can still change the look on their own phone.
- The logo file is labelled Corporate Housie (Tambola).
- New games are by invitation: people give their ID only. Someone who is not on the list also types a name and a location, and waits for a yes.
- In new games nobody can change a winner. A Host's claim note no longer holds a prize.
- Sign out now also cancels that sign-in on our server.
- A new demo game that is made a real game by payment follows the same invitation and ID rules. A mobile number alone does not join an ID game.
- The organizer is told when a chosen prize cannot be awarded.
- Mobile numbers from any country: type + and the country code for a number outside India.
- For the team: owner decisions of 28 Dec (REG-S0213, S0217, S0311, S0313, S0425, S0458, S1315, S1420, S1444, S0942, S0944 (default A applied), GLB-01 to GLB-06). New rules apply to games created from 2026-12-28 20:00 IST. Rules: `apps/edge/src/owner28.ts` (test `apps/edge/test/owner28.test.ts`). The report e-mail is not retried after its link has stopped working.

## 1.17.31 - 28 Dec 2026

Not deployed by this change. No switch, price, key or payment setting change. No D1 migration.

- Search engines can now find the public pages of this site. Game links, participant, organizer and payment pages stay hidden.
- The mobile number is now shown only on the Contact page.
- At Publish, the warning turns red when the start time has already passed.
- Cancelled payments: the pages now say they come back as Moneypenny Credits, valid for 365 days; a wrong or double charge is refunded in full. Wording only; no change to how payments work.
- For the team: REG-S1389, S1360, S1381, S1421. The list of pages that may be found is in `apps/edge/src/search-visibility.ts`; every other page stays noindex (test: `apps/edge/test/search-visibility.test.ts`). Owner answer of 28 Dec 2026 ("Let them be found") replaces the private-site order of 1 Nov 2026.

## 1.17.30 - 28 Dec 2026

Not deployed by this change. No switch, price, key or payment setting change. No D1 migration.

- You start the game is for games of up to 2,000 people. A larger game starts by itself. Games already made keep their Start button.
- Unlucky is no longer offered for new games. Games already made keep it.
- A new game made from an old one copies the settings. Co-hosts the old game still holds come with new links. It no longer copies the people list.
- On a second phone the message asks you to check with the Organizer, who has a Move to this phone button.
- You can change your name between joining and the opening of check-in.
- A free game paid up to more than 2,000 people starts by itself; if its start time has passed, it starts about two minutes after the payment.
- For the team: Phase 1 batch 2 (REG-S0239, S0449, S0639, S1303, S1316, S1320, S1416, S1437).

## 1.17.29 - 28 Dec 2026

Not deployed by this change. No switch, price, key or payment setting change.

- After audit: the Trust and partner terms pages stay on this site; every public page shows the version and the What's new link; /changes carries the mark.
- A late check-in cannot change the name after the first number; the name box shows the saved name and saving keeps the location.
- The footer links to the ₹1 test payment on the IT Services page. A link only: no price, key or payment setting changed.
- A participant can add or change the optional name until the first number is called.
- The footer of each page links to the new What's new page.
- Terms and privacy links open the one legal document for all Corporate Games sites.
- Screens, mails and reports say participant and game link.
- For the team: Phase 1 batch 1 (REG-S0303, S0449, S0465, S0494, S0513, S0639, S0944, S0957, S0960, S1316, S1416, S0486).

### Also in 1.17.29 (merged earlier)
- When a payment for a free game's bigger size cannot be applied, the owner is e-mailed once and the order is kept for review. A game ended early takes no upgrade payment from that moment. No schema, secret or price change.
- A game that has ended takes no payment, and the screens say only what is true now about bigger sizes.
- A published free game (up to 10 people) can now be made bigger with any paid size from the price list (100 up). The Organizer picks the size in step 8 and pays in the console; the size changes only after the payment is confirmed. Needs the console change on branch `fix/CORP_TAMBOLA-free-game-upgrade`. No price, payment switch or database schema change.

### Also in 1.17.29 (logo title)

- Logo badge (`logo.svg`, `logo-mark.svg`): the title and accessible label now read "Corporate Housie (Tambola)". Artwork unchanged. Not deployed.

## 1.17.28 - 2026-12-25 - Tie rule choice on the Prizes step

- Prizes step: the organizer chooses how people who finish on the same number are handled, and saving prizes keeps the game's own rule (D-22; REG-S0323).
- Prizes step: a message says why nothing was saved when the game's number of tickets arrives late (REG-S0962).
- The report PDF carries the १३९ mark at the top of its first page (REG-S0303).
- Releases 0.1.0 to 1.9.0 are listed at the end of this file (REG-S0550).

## 1.17.27 - 2026-12-25 - Full ID name in messages and a tip on the number calling screen

Date: 25 Dec 2026. Not deployed. No new migration or secret.

- Server messages and help about the ID say "Employee, Associate, Vendor or Member ID" (REG-S0449, REG-S1316).
- The help about a personal link says "Your own link".
- While numbers are called by a person, the screen suggests keeping the page open and in front (REG-S1201, REG-S1684, REG-S1686).
- The knowledge map no longer names a variable that is not in the code.
- Phone cache `ct-game-v62`.

## 1.17.26 - 2026-12-25 - Prizes saving and screen wording fixes

Date: 25 Dec 2026. Not deployed. No new migration or secret.

- The Prizes step saves only when the number of tickets per participant is known.
- The partner page says who the payment goes to.
- The rupee sign, the note about how a game starts and the saved-list heading are corrected.
- PRs #96, #97 and #98 (REG-S0960, REG-S0963, P1-PAYEE, REG-S1363, REG-S1209, REG-S0209).
- Phone cache `ct-game-v61`.

## 1.17.25 - The "what do you hold about me" answer, the list-already-deleted message and the page-generator sources say that details of winners are kept 365 days.
- The report PDF, the report e-mails and the report-link message say that details of winners are kept 365 days.
- Every page, help, brochure and AI text that says participant details are deleted within 24 hours now states that winners' details are kept 365 days. The certificate note no longer says a winner's name is deleted within 24 hours.
- After the audit: the join screens and Terms 3.1 to 3.3 also cover e-mail ID games, joining by mobile number, and winners' details kept 365 days, as does the brochure. `TERMS_VERSION` is not changed.
- 2026-12-24 - Wording matches what the game does (deploy conditions)

Date: 24 Dec 2026. Not deployed. No switch, price, payment or server change.

- Join screen (`z.js`) and invite screens (`zc.js`, `pack/zc-flow.js`): a winner's ID is kept 365 days in the winners' record; the old lines promised deletion of every ID within 24 hours.
- Terms 3.2: "Taking part with an ID asks for no mobile number and no e-mail address." The old line said none was taken or kept, but the server still accepts them from a non-standard client. `TERMS_VERSION` is not changed.
- `brochure.pdf` rebuilt from `brochure.html` with `tools/make-brochure.mjs`; it no longer says that refunds are not given. A test now reads the refund sentence in the PDF.
- Phone cache `ct-game-v60`.

## WO-24 audit - 2026-12-24 - Held credit is no longer offered for spending

These are part of PR #93 (merge fb35ad8c, audited head 594c0aef). Not deployed.

- WO-24 / HSE-05: Housie's own Razorpay checkout is removed; payment goes only through the console. The `/pay`, `/paylink` and `/paytest` pages redirect to the console; the pay-link, proforma, payment-test, verify and receipt routes and the Razorpay order creation are deleted. The Razorpay webhook, issued invoices and credit notes, and all database tables stay.
- Mails, pages, help and AI texts say: This credit cannot be used to pay for another game here. To ask about an unused credit, write to hello@corporatetambola.com. The Pay step shows the credit without a button to spend it. Credit records are unchanged; no refund is promised.
- Terms 2.3 says the same. The Terms page date moves to 2026-12-24; the consent version (`TERMS_VERSION`) stays `2026-11-01`, as in 1.17.9, so existing users are not blocked.

## 1.17.24 - 2026-12-24 - A claim hold waits for every claim (REG-S1203 audit findings 2 and 3)

Date: 24 Dec 2026. Not deployed. No switch (`CLAIM_HOLD`, `PAY_VIA_CONSOLE`), price or payment change.

- The hold lists each claim it waits for and matches each to its own decision: its ticket is among the winners of that house, every position of the house is taken, or its own false claim was recorded after it. Another claim's or prize's decision no longer counts. Several claims in one request are all waited for.
- A second claim kept beside the first (D-22) is waited for too: it joins an open hold, or opens a new one if the earlier hold has closed.
- Bounds kept: 60 s per hold, 500 holds per game, one extra claim per slot. Calls resume between holds. Organizer Pause / Resume is unchanged; it does not end a claim hold.
- A hold stored before this change has no claim list and simply runs to its 60 s cap.

## 1.17.23 - 2026-12-24 - Tied winners on the last number; a false claim no longer blocks the honest one (WO-25)

Date: 24 Dec 2026. Not deployed. Work order WO-25; decision D-22 (owner answer A). Tracker rows: REG-S0322, REG-S1205, REG-S1713. Change CHG-CORP-20261224-WO25.

**What changed for you**
- "share" only, Super Bumper only: two or more claims on the 90th number now take the open Super Bumper positions one after the other (the public tie-break of "next"); the last open position is shared by everyone left. One claim on the 90th number still wins only the 1st.
- A stored claim is never changed. A later claim of the same ticket and house for another call is kept beside it (at most one more), and the one that names the real call counts, in either order. A repeat changes nothing; a late claim is still refused; an extra claim opens no new claim hold.
- "next" stays the default for new games and "share" stays the organizer's choice; no change there. No switch, price or payment change.

## 1.17.22 - 2026-12-24 - Console bridge build 3 copied in (WO-29): invitation limits, roles deleted with the game

Date: 24 Dec 2026. Not deployed. Work order WO-29; decision D-23 (owner answer A). Tracker rows: REG-S0920, REG-S0967, REG-S1019, REG-S1158. Change CHG-CORP-20261224-WO29. Console commit copied: FChecklist/corporate-console `claude/master-console-complete-882589` at 756266133e89579d8205c2fe3b2750c1a960e0ba (console PRs 40, 41 and 43; console 0.5.2 to 0.5.5).

**What changed for you**
- `apps/edge/src/console-bridge/` is the console's bridge build 3, copied byte for byte with the console's `tools/vendor-bridge.mjs` (no local edit; `--check` says identical). Changed files: `bridge.ts`, `schema.ts`, `MANIFEST.json`; the contract kit in `apps/edge/test/console-contract/` was already identical. What build 3 does: role-invitation allowances (DRAFT numbers 5 live Hosts and 5 live Co-hosts per game, 20 per game, 30 per organizer per day, 3 per mailbox per day, waiting for the owner's words), one plain form of an invitation address, a hand-off only for keys the console made (and, for a game that is over, only the Organizer's results page), a 503 "unavailable" that takes back an invitation whose mail could not be sent, `/api/console/payable` and `/paid` only when the game's pay switch says "1", and `eraseRoles`.
- The game's own delete step (lifecycle.ts `deleteEngagementRows`: the 365-day delete and the TEST clean-up) calls `eraseRoles` first: the game's Host and Co-host rows (with their sealed e-mail addresses), its hand-off links and its invitation counter go with the game, and their keys stop.
- console-adapter.ts `payFlag`: "1" exactly when the game's one reader (pay-flag.ts `payViaConsoleOn`) says the console takes the payment. With the site's value "0" both pay routes of the bridge now answer the ordinary 404 (before: "nothing payable" and a refused paid notice). The switch is unchanged.
- `sendRoleInvite` is unchanged: it already throws only when no mail left (pay.ts `sendMail` catches every write after the provider took the mail), as the console's rule for every game asks. A code note and a test pin it.
- Unchanged: every payment switch (PAY_VIA_CONSOLE stays "0" on the site), price, claim hold, TEST_MODE and live setting; no phone file changed, so the phone cache name stays ct-game-v57.

**For the team**
- New migration `apps/edge/migrations/0035_console_invite_count.sql` (the bridge also makes the table itself); `migrations.test.ts` lists it.
- Tests: `apps/edge/test/wo29-bridge-revendor.test.ts` (new: the copied hashes; "sends, then fails to log: does not throw"; not sent and not logged gives 503 and every allowance back; the delete step removes the game's role rows; payFlag). `apps/web/test/console-audit-fixes.test.ts` test 3 now expects the bridge's 404 with the switch at "0".

## 1.17.21 - 2026-12-24 - Privacy and retention: ID only by default, ID-only winner record, the prize change reaches the report

Date: 24 Dec 2026. Not deployed. Work order WO-11; decisions D-02, D-09, D-15, D-25 (owner answer A). Tracker rows: AUD-HSE-01, AUD-HSE-06, REG-S0291, REG-S0312, REG-S0315 (fixed in code); AUD-HSE-02 (the code note is fixed; the report e-mail sentence "You cannot choose or change a winner" waits for the owner's words); REG-S0442 (already true, pinned by customer-strings.test.ts); REG-S0318, REG-S1256 and the report-mail promise sentences wait for the owner's words (drafts in the pull request). Change CHG-CORP-20261224-WO11.

**What changed for you**
- A new game made without saying how people get in is an ID game (packages/beacon/src/config.ts `NEW_GAME_VERIFY`, worker.ts create route). The console already did this; a game made through the API (an AI helper, a script) asked for a mobile number before. Older games keep their stored setting; an organizer can still choose another way explicitly.
- In an ID game the winner's prize record keeps the ID only (no name or number copied from the people list), and the winner confirms with the Confirm button alone (winners.ts, z.js). The record stays 365 days. The organizer's report prints the winner's ID where it printed the name (no number), and the older console screen shows "Ticket N" and the ID instead of "Participant" (lifecycle.ts `baseData`, zc.js; audit MED-2). A winner of an ID game with no ID on record (joined by a personal link or a mobile number) is known by the ticket number only.
- When the organizer or a Host moves a prize to another ticket that claimed it (or to nobody), the winners record, the prize lines of the saved game log and the live report follow, so the report, the game log page and the certificates name the right ticket (winners.ts `moveStatements`, gamelog.ts `prizeLinesOf`; AUD-HSE-01, audit of PR 88 MAJ-1). The prize keeps the number and time it was won at; the report shows "-" instead of "phones" for it. The whole change is one database batch: a failed write changes nothing and a retry keeps the number and time; two changes at once leave one winner (audit MED-1). The claim lines of a saved log ("prize taken") are not recomputed after the game.
- Unchanged: every payment switch, price, claim hold, TEST_MODE and live setting; the report e-mail text; the consent sentences the server keeps as proof; legal pages.

**For the team**
- Code notes corrected: winners.ts header (the organizer or a Host can move a prize, AUD-HSE-02), consent.ts header and z.js join note (no tick boxes, AUD-HSE-06), lifecycle.ts header (a link is e-mailed, no PDF attached, REG-S0312; the D-15 retention table).
- `apps/edge/test/privacy-wo11.test.ts` (new). The test wrapper `with-terms.ts` sends `verify: "mobile"` for older tests that create a game without saying, because they join with a number; three tests that call the real handler say it themselves. The in-memory test database (`d1-sqlite.ts`) now runs a batch all or nothing, as D1 does; statements a test wraps itself keep the older one-by-one run.
- The phone cache name is ct-game-v57 (z.js and zc.js changed). Follows 1.17.20 (WO-10, PR 89), which was merged first.

## 1.17.20 - 2026-12-23 - One refund sentence everywhere, the game link, and two small wording follow-ups

Date: 23 Dec 2026. Not deployed. Work order WO-10 (owner answers A on D-05, D-06, D-07, D-12, D-14, D-16, D-19, 23 Dec 2026). Change CHG-CORP-20261223-WO10. Tracker rows: REG-S0205, REG-S0499, REG-S1142, REG-S1357, REG-S1369, REG-S1740, P1-REFUND-8, P1-REFUND-ONE, REG-S1000, REG-S0444, REG-S0455, REG-S1355, REG-S0494, REG-S0907, REG-S1360, REG-S1335, REG-S1336, REG-S1322, P1-CONTACT (outcome per row in the pull request).

**What changed for you**
- One refund sentence, word for word, in every place that states the refund rule: "A cancelled or unused amount stays with the game as credit for 365 days; a wrong or double charge is refunded in full." It is in the console help ("Is there a refund?"), the About texts of steps 7 and 8, the cancel question, the credit box, the "make it a real game" box, the cancelled banner of the dashboard, Terms 2.3 (its first paragraph, which said "within 365 days of payment"), the home page, the organizer guide, the brochure page, the pay page, page 2 of every invoice, the credit and cancel e-mails, the AI texts (fact 9, the function map, the AI manual, the AI manifest) and the Trust page. With console payments the same sentence replaces the 5 Dec "Moneypenny Credits" sentence.
- The link people open to play is called the game link (it was the guest link) in the console, the AI texts, the reminder mails and the pages.
- A Co-host who has not taken the role yet hears "Please open your Co-host link and press Continue to take the role first." (it said "Please tick the box to continue."). Same status and code.
- Two blunt lines are softer: "Your browser did not open the new tab." and "when only invited people should play".
- Removed: three never-shown texts about an old staff-only tick box in zc.js, and their allow-list lines in the guard test.
- Unchanged: prices (the 3 December table, cups of 100, 250 and 500, See all sizes), payment code and switches, the recorded consent sentences (K3 keeps its words), the court seat "New Delhi, India" (only in the Terms), the betting line of 8.1, the retention texts (work order WO-11), the dates a paid game can be moved to.

**For the team**
- `apps/web/test/wo10-copy-legal-1-17-20.test.ts` (new) pins the sentence on every page, mail and AI text, no old refund wording, "Free up to 10 people" as the only free offer, the price table, the seat text, the game link and the removed staff-only texts. `apps/edge/test/consent.test.ts` pins the Co-host sentence on both gates.
- The phone cache name is ct-game-v56.
- `apps/web/public/brochure.pdf` and `organizer-manual.pdf` are not rebuilt here (owner question in the pull request).

## 1.17.19 - 2026-12-23 - No tick wording left: the help says what a guest does, and the server asks to reload an old page

Date: 23 Dec 2026. Not deployed. Tracker rows: REG-S0299 (R99, no tick boxes or agree buttons; only a Terms link) and REG-S0482 (guard only). Change CHG-CORP-20261223-TICKBOX-2. Follows the independent audit of PR 85 (1.17.18): Medium 1 and Medium 3, and owner answer A to the third open question of 1.17.18.

**What changed for you**
- Console help "What does a person do with it?": a guest now "reads the one-line note and presses the button" (it said "tick the two boxes and press Join"; the join page has no boxes since 1.17.18).
- The server's answer to a request from an out-of-date page says "This page is out of date. Please reload it and try again." instead of "Please tick the box to continue." Same answer code (consent-required), same status; what is recorded is unchanged. The join page already shows a Reload this page button for that answer.
- The help under a greyed-out button no longer says "tick the agreement" (no box needs a tick, so it could not appear).
- Unchanged: the payment agreement (K3), the consent sentences the server keeps as proof, the Help Desk "By tapping Allow you agree" line, choice boxes, prices, refunds, legal pages and switches. The Co-host role gate keeps its old server text for now (owner question in the pull request).

**For the team**
- `apps/web/test/no-tickbox-confirmations.test.ts`: the choice allow-list is per control (marker inside the control's own tag or object, one marker per control, one control per marker); unquoted `type=checkbox`, `role="checkbox"`/`role="switch"` and any other "checkbox" use that is not a read are caught; agree wording is case-insensitive and includes "you agree", "agree to", "I acknowledge" and Accept/Agree/Allow buttons; a new check fails on any tick wording in shown text outside the exact listed sentences about a listed choice box; console Start, End game and Delete everyone run in happy-dom and must send nothing before their own button.
- `apps/edge/test/consent-reload-message.test.ts` (new) pins the server sentence, status, code and fields.
- The phone cache name is ct-game-v55, so returning phones fetch the new files.

## 1.17.18 - 2026-12-23 - No tick boxes to confirm: a plain line, and one Continue button where you must go on

Date: 23 Dec 2026. Not deployed. Tracker rows: REG-S0299 (R99, no tick boxes or agree buttons; only a Terms link) and REG-S0482 (the pause boxes, 24 px, are gone). Change CHG-CORP-20261223-TICKBOX.

**What changed for you**
- Owner decision A of 23 Dec 2026: the rule "No tick boxes or agree buttons anywhere; only a Terms link" covers the confirmation boxes in the console and the join pages. Each one is now a plain line; where you must acknowledge before going on, there is ONE button labelled Continue.
- Start the game (console): the two boxes ("Everyone I want has been admitted", "I understand that after the first 60 seconds ...") are one line that speaks to you. Press Continue, then Start game now.
- End the game and Delete everyone you have saved (console): the tick box is gone; the question says it in words ("This ends the game for everyone", "This cannot be undone") and its own red button confirms.
- Check-in on the phone: the boxes "This name is correct" and "This mobile number is correct" are one line; pressing Submit confirms both (the request still says so, as the server requires).
- Pause the game (console and organizer board): the "Understood: ..." box is a plain bold line; Yes pauses.
- Cancel a game: still three steps; step 2 has a plain "Cancelling cannot be undone" line and a Continue button instead of the "Understood" box and Submit.
- Co-host: the role is taken with a Continue button instead of "Accept the Co-host role".
- Join page: the first step says "Read the note" instead of "Tick the boxes"; the sign-in and sign-up notes no longer mention a box.
- Unchanged: what the server accepts and records, the payment agreement sentence (K3), the consent sentences the server keeps as proof, prices, refunds, legal pages and switches. Choice boxes (pick people, pick prizes, Prize given) stay; that is an owner question.

**For the team**
- `apps/web/test/no-tickbox-confirmations.test.ts` scans every shipped page and script for tick-box controls (only listed choice boxes pass), agree wording (only the payment consent and the never-shown recorded sentences pass) and "tick the box" instructions. Tests that pinned the old boxes now pin the new lines and buttons.
- The phone cache name is ct-game-v54, so returning phones fetch the new files.

## 1.17.17 - 2026-12-22 - The e-mail and page stamps print lowercase am/pm, except on the payment pages

Date: 22 Dec 2026.

**What changed for you**
- The e-mail and page stamps in IST print lowercase am and pm, except on the payment pages.
- Other web-page time changes in this release are in the code, not itemised in these notes.
- The payment page keeps capital AM and PM, including the restart time in the confirmation line. The restart time on the payment page now shows India time with IST, instead of the browser's own clock.
- No prices, payments or settings change.

**For the team**
- Code-only detail of the time changes is not itemised in these notes; see the pull request.

## 1.17.16 - 2026-12-17 - Housie: per-network daily allowances for claims, votes and game-over reports

Date: 17 Dec 2026 (the day this version was finished; it is set again on the day of deploy). The decisions of 14, 16 and 17 Dec 2026 are in this one version.

**What changed for you**
- Players: a new message when a network has used up its daily allowance (see below). Nothing else on the player screen changes.
- Organizers: no change to settings, prizes or payments.
- Security (route review D2): the claim, vote and game-over writes had only the shared daily write budget, so one script could use it up and block joins. Each network (one exact address) now has its own daily allowance for each route, per UTC day:
  - claims: 2000 counted rows;
  - vote: the larger of 1000 counted rows and 40 rows per seat of the game (so a 10-seat game has 1000, a 30-seat game 1200, a 100-seat game 4000);
  - game-over reports: 300 posts.
- Over the allowance the answer is HTTP 429, code busy, with the text "Daily limit reached from this network; try again after midnight UTC.", and Retry-After is the real number of seconds until 00:00 UTC (not a fixed 600). The customer message is in the guide: it says the allowance starts again at midnight UTC (5:30 am India time). The claims answer also says whether the claim was recorded ("Your claim was NOT recorded." or how many were recorded).
- Late claim at a full allowance: a claim that is already late can never be stored, so it gets the 409 "claim-late" answer, even when the network is full (a late claim at a full allowance used to get the 429; now it does not).
- Charges: a request refused by the 429 is never charged. A claims POST is charged row by row, inside the POST, so the allowance is checked against the real count for every row (a POST cannot store past the cap; this was a 5-row overshoot before this fix). A vote POST is charged per counted row (up to 3 per POST). A vote refused with 503 after counting rows is charged per counted row. A game-over report is charged when a new one is written.
- The cap is soft. It is checked before each row, so one POST cannot pass it. Concurrent posts that are in flight at the same moment can still overshoot by the rows they carry (up to 3 per vote POST and 7 per claims POST, per concurrent post). The charge is one atomic statement per row.
- Scope: the allowance caps one address. A script that changes addresses is not stopped by it; the shared daily write budget remains the only limit across addresses. IPv6 is keyed by the exact address, not its /64 prefix (not fixed in this release). A request with no connecting address falls back to one shared bucket.
- Seats per address: the join limit is 1500 joins a day per address. A 10-phone, 5-round, 7-house game on one address makes 350 vote rows: all pass (the 1000 base). Ties add 10 rows per tie; at most 100 winners per house (MAX_WINNERS_PER_HOUSE) are possible. A 100-seat game on one address needs about 3500 rows (100 phones x 5 rounds x 7 houses) and is allowed 4000.
- Counters are per route, day and network, not per game: several games on one address share one allowance for each route. Several free games on one address share the 2000 claim rows of that address.
- Day boundary: UTC (counters reset at 00:00 UTC, 05:30 IST).
- Purge: the per-network counters are kept for two days and purged by the daily sweep in passes of 2000 keys; docs/RETENTION.md lists them.
- Not capped: the master console bridge (server to server, with its own key); bogey and check-in.
- Free up to 10 people. FREE_LAUNCH=1 lets a game of up to 10 people publish without a purchase (FREE_CAP = 10 in apps/edge/src/pay.ts; owner decision 17 Dec 2026: "housie is free for demo upto 10 people, not for 100"). Larger demo games come only from owner-issued demo links (apps/edge/src/prospect-links.ts: default 100 people, max 250; a Rs 0 link gives a pack of its size). Any other bigger game needs a paid pack. Without FREE_LAUNCH=1 a game without a purchase is not free to publish. The demo game is also at most 10 people, and the public page says "Free up to 10 people". A free game gets no paid floor from its pack; its vote allowance is the base 1000 rows (10 seats).
- Fail closed (16 Dec 2026): the claim, vote and game-over routes answer 503 when neither VISIT_KEY nor DATA_KEY is set, instead of letting writes through uncounted. The answer names no key. ALLOW_UNKEYED_COUNTERS=1 is a tests-only opt-out. It is ignored when STRICT_KEYS=1 or ENVIRONMENT=production is set (17 Dec 2026), so a live Worker stays closed even with the flag by mistake.
- Production target: NOT re-checked in this change. apps/edge/wrangler.toml (name corporate-tambola-edge) is a template; an earlier wrangler lookup of that name found no Worker. Whether VISIT_KEY, DATA_KEY or STRICT_KEYS are set on the live site is unverified, and so is the live value of FREE_LAUNCH. No secret value was read or changed. The owner check after deploy (docs/compliance/KEY_RUNBOOK.md) settles it.

**Scope of this release, beyond the allowances (each affects all games)**
- Per-ticket claim bound: one stored claim per ticket for each pattern key and round, using the game's own tickets setting (1 to 3). A claim beyond the bound is skipped (not stored, not charged). house, house@1 and house@2 count as one house: maximum 3 tickets x 20 base houses x 5 rounds = 300 rows per person. Test: claims-per-ticket-bound.test.ts.
- Paid floors: a bought pack raises its office's allowances (claims = pack x 300; vote = pack x 60; over = pack x 3; a 50-seat pack: claims 15000 and vote 3000; a 100-seat pack: vote 6000). A FREE_LAUNCH game gets no floor from its pack. Test: claims-paid-floor-route.test.ts.
- Late-claim ordering: a repeat of a stored claim is answered as stored before the late-claim answer and the full-network check. Test: claims-late-repeat.test.ts.
- Claim hold: a stored claim starts the claim hold as before; the hold is not started by a refused request.
- Purge: the daily sweep covers the per-network counters (wlim/) and the other per-network keys (start/, linkfail/, plim/, jlim/, jbm/) in passes of 2000 keys. Test: retention-wlim.test.ts.

**Known and stated, not changed**
- IPv6 keyed by exact address (above).
- The vote gate runs before the repeat check: a repeat sent from a full network is answered busy, not as already stored (known; not changed). On claims, the repeat check comes first.
- Baseline for the vote allowance: 10 phones, 5 rounds, 7 houses, one winner per house = 350 rows (votes-stall-10x5x7.test.ts). Each winning result is voted by all 10 phones.
- Repository has no VERSION file: the version is kept in releases.json, CHANGELOG.md and package.json.
- No service worker cache bump in this release: offline.html is not changed here.
- Release time: releases.json does not carry a releasedAtIST key for 1.17.16. The release checks do not require it; the deploy step fills the release time. No time is written here.

**Tests (new or changed)**
- apps/edge/test/write-caps-d2.test.ts, claims-per-ticket-bound.test.ts, claims-paid-floor-route.test.ts, claims-late-repeat.test.ts, claims-network-key.test.ts (new), vote-503-charge.test.ts, vote-seat-floor.test.ts (new: 10, 30 and 100 seats), votes-stall-10x5x7.test.ts (350 rows pass; 1001st refused), keys.test.ts, ai-link-counter-guard.test.ts, retention-wlim.test.ts (new), release-1-11-2.test.ts (top release 1.17.16; time limit 120 s, was 30 s), worker.test.ts (large engagement: 400-person fixture, 120 s limit; see below).
- apps/web/test/daily-limit-guide.test.ts (new): the customer message for the daily-limit 429, the claim not-recorded 429 and the busy 503.
- Retry-After is asserted for the claims 429 (claims-network-key.test.ts), the vote 429 (vote-503-charge.test.ts) and the over 429 (write-caps-d2.test.ts). Each restores the real allowances after each test.
- Timing (deterministic, 17 Dec 2026): worker.test.ts large-engagement test uses a 400-person fixture (not 10,000) with a 120 s limit, so it does not depend on the laptop's speed. The Bogey test in apps/web/test/realhousie-pages.test.ts no longer returns early when no stale number is found; it asserts one exists.

**Project and change**
- Project CORP_TAMBOLA (needs_confirmation). Change CHG-CORP-20261214-69.
- Version 1.17.16: work opened 14 Dec 2026; the release date is 17 Dec 2026 in releases.json and this heading. The release time is set at deploy. Not merged and not deployed.

## 1.17.15 - 2026-12-12 - Housie: a ticket's claims, bogeys, votes and game-over report need the ticket's own phone

**What changed for you**
- Players: no change to the screen. The game-over report from a phone now sends that phone's device id. Before this it was refused for games made after the check-in rule.
- Organizers: no change to settings, prizes or payments.
- Security (review finding D1, high): the ticket number is public, so a claim, a bogey, a vote or a game-over report could be sent for someone else's ticket. Now each of these must come from the phone that holds the ticket. Games made before the check-in rule are checked only when their ticket kept a device; the rest play as before.
- Owner decision item (tolerance for old cached scripts): a phone still running the previous script (cached up to 4 hours) sends the game-over report without a device. Until it refreshes, that report is refused, as it already is today for games made after the check-in rule. Recommended: no extra allowance, removed in the next release. Recorded in the registry as a decision item; the audits and the deploy have not run yet.

**Files:** apps/edge/src/checkin.ts, apps/edge/src/winners.ts, apps/edge/src/lifecycle.ts, apps/edge/src/worker.ts, apps/edge/src/releases.json, apps/edge/test/ticket-device-d1.test.ts, apps/web/public/z.js, apps/web/public/zsw.js (cache ct-game-v52), package.json.
**Audits and deploy:** unverified until the two audits PASS on the exact head and the coordinator deploys.

## 1.17.14 - 2026-12-11 - Release checks find each release by its version number

**What changed for you**
- No change for players, organizers or payments. The release checks for 1.11.1 and 1.11.2 now find their entry by version number, not by position, so a newer release added at the top cannot make them read the wrong entry.
- K3 payment box, Terms row: kept as it is, no wording change (decided 11 Dec 2026 by the coordinator under the owner-delegated release decision). The consent version (`TERMS_VERSION`, `apps/edge/src/brand.ts:8`) stays `2026-11-01`, and the Terms page is dated `2026-12-06` (`apps/web/public/terms.html:54`); neither changes, so existing users are not blocked.
- Terms section 2.3 credit wording changed on 2026-12-11 (`apps/web/public/terms.html`, "the payment stays as credit"). The Terms version did not change: `TERMS_VERSION` stays `2026-11-01` (`apps/edge/src/brand.ts:8`) and the Terms page reads `2026-12-06` (`apps/web/public/terms.html:54`). This is the owner's keep decision; no version bump.
- Files: apps/edge/test/release-1-11-2.test.ts; package.json; apps/edge/src/releases.json.

## 1.17.13 - 2026-12-11 - Terms 2.3 says the payment stays as credit; the payment box shows the agreed refund sentence

**What changed for you**
- Section 2.3 of the Terms ("Credit instead of a refund"; it points to section 8 for a game stopped because it is outside these terms) now says "the payment stays as credit", the same words as the agreed refund sentence. File: `apps/web/public/terms.html`.
- The payment box (K3) shows the agreed sentence "I agree to the Terms and the Refund Policy. I understand there is no refund except as the Terms say; my payment stays as credit." The server records a fingerprint (sha256) of that same sentence. Files: `apps/web/public/consent.js`, `apps/edge/src/consent.ts` (`shownText`, `wordingHash`), `apps/edge/src/consent-text.json`.
- No price, payment-flow or refund change.

**Still open**
- Earlier K3 records keep the old fingerprint (the generic notice line).
- The Terms page date (`data-version` on terms.html, `2026-12-06`) and the consent version (`TERMS_VERSION` in `apps/edge/src/brand.ts:8`, `2026-11-01`) are both not changed here. The owner should decide whether this text change needs a new Terms version; that decision is not made in this release.

## 1.17.12 - 2026-12-10

Fix: the claim hold kept only the last 20 holds on the server (`apps/edge/src/claimhold.ts`), and the phone-side reader kept only 40 (`packages/beacon/src/control.ts` `cleanHolds`). With more holds the oldest were lost, so a phone could show numbers different from the server. The old caps (20 on the server, 40 on the phone) are replaced by one limit of 500 holds per game, the same on both. Test: `apps/edge/test/claim-hold-keep-all-1-17-12.test.ts`. Not deployed yet.

## 1.17.11 - 2026-12-07

**Live status (added 7 Dec 2026, docs only):** LIVE since 7 Dec 2026 about 18:30 IST. Cloudflare Pages deploy `5958a622-82c5-49e3-94c8-15f023b2b08d`, rollback `68a39cdd-293b-4280-b862-e257bd79911e` (1.17.10). Live `/version.json` reads 1.17.11, commit `efa4eb1535ad` (PR #59, merge `17e8b1d`). Two independent PASS audits on that head plus a replica re-test PASS (ops-register audit-reports/2026-12-07/bugfix-batch-deploy.md).
UAT bug-fix batch (owner order 7 Dec 2026, from the 1M UAT run `ops-register/UAT-1M-2026-12-07`; no price, payment-flow or game-rule change; hide-only items stay hidden). Branch `release/1.17.11`, built on master 649ec9b (live 1.17.10).
- `pages/build.mjs`: `/ai-prompt` (and `/ai-prompt.html`) now get the page security headers (CSP, nosniff, and the rest); it had none.
- F4, `pack/zc-flow.js` `statusOf`: a game is "paid" only when the server says so. The info answer now carries `paid: true` for the organizer side and for a Co-host (`worker.ts`, next to `unpaid`), and the page shows "Published and paid" only on that word; a missing flag shows "payment pending" instead of paid.
- Wording: `ai-go.ts` and `ai-link.ts` say `US$` where they said `USD` (assistant replies and the size list). Code identifiers, API currency codes and Razorpay fields are untouched. Not changed: the invoice-note sentence in `packages/billing` and the owner-only price-adjust form (they name the currency code; owner question).
- `visitor-currency.ts`: a country code that is not two letters (for example `A1`) is unknown and gives INR, the same as the console (`functions/_lib/pay-core.ts`).
- `landing.css`: the "More about how it works" link is at least 24 px tall (WCAG 2.2 AA 2.5.8). `owner-visits.html`: the visitor-id box is no wider than a 360 px phone.
- `zc.js` quick setup: the Occasion list shows only Office party, Employee and family party, and Others; the other four are hidden, not removed (Hidden by owner order. Do not unhide until the owner approves.).
- Tests: `apps/web/test/release-1-17-11.test.ts` (9 tests, each falsified then restored); fixtures that stood for a paid game now say `paid: true` (`zc-flow-live`, `zc-flow-status-team`); `release-1-11-2` index and version bumped; `pages.test.ts` occasion chip expectation unchanged (hidden chips stay in the page).
- Not done, on purpose: `partner.html` names Razorpay without the payee. The approved footer sentence is "Paid online through Razorpay to IT Services by Rajat Agarwal."; the owner's suggested "payment partner" wording is not in the repo, so the sentence was left alone and reported.

## 1.17.10 - 2026-12-06

**Live status (added 7 Dec 2026, docs only):** LIVE from 6 Dec 2026 about 23:35 IST to 7 Dec 2026 about 18:30 IST. Deploy `68a39cdd`, rollback `6554c7ee` (1.17.9), commit `69d457b986bc` (PR #58); superseded live by 1.17.11.
Owner order (6 Dec 2026): in the NEW 5-step flow keep "Prizes for your team" exactly as is (Auto: plan the prizes from budget, Manual: you set each prize yourself, 1 / 2 ticket pills) and hide ONLY the "3 tickets for each participant" pill. Branch `release/1.17.10`, built on master 315b3b0 (live 1.17.9 = 0a7a195). Numbering check: next after 1.17.9; history has no 1.17.1 (never released) and two version-history rows for 1.17.8 (a duplicate in the register, not in releases).
- `zc-flow-prizes.js`: the pill for 3 tickets carries `hidden` and `display:none` (code comment: Hidden by owner order. Do not unhide until the owner approves.). It stays in the page and in the logic, so a game saved with 3 tickets loads as 3 and keeps 3 when saved again.
- Tests: `apps/web/test/tickets-three-flow.test.ts` (two new tests); the earlier 3-ticket tests still pass (clicking the hidden pill in a test is still possible, nobody can click it on screen).
- Not changed: Auto / Manual, prices, payment, the old flow (flow=old), the engine, the worker.

## 1.17.9 - 2026-12-06

**Live status (added 7 Dec 2026, docs only):** LIVE from 6 Dec 2026 19:37 IST (deployed 14:07 UTC) to about 23:35 IST. Deploy `6554c7ee`, rollback `9fdfcbda-5fcb-47a7-8c0c-e254439b759c` (1.17.8), commit `0a7a195de822`; superseded live by 1.17.10.
Simpler organizer create page (owner order 6 Dec 2026: UI only, options hidden not removed, defaults unchanged) and R41 copy. Branch `release/1.17.9`, built on 1.17.8 (master 27915ad). Notes: docs/KNOWLEDGE/25-RELEASE-1.17.9.md.
- `zc.js` (previous 10-step screens): Create a new game block at the top of the console page; hides "Keep calling all numbers", the claim-time question, 3 tickets, Simple and Rich prize cards, the Super Bumper House, the speed / who-calls / start choices and who-can-join in step 2, all brand-moment choices except three On/Off rows, the Host box (collapsed, "Skip, I will host myself"), everything in step 6 except the guest link and Copy, and the extras in step 7. Classic prize card is now read-only: Early Five, Four Corners, Top Line, Middle Line, Last Line, First and Second Full House, 1 winner each. Occasion list shows Office party, Employee and family party, Others.
- `zc.css`: hides the About-this-step boxes and the (i) help buttons.
- `index.html`, `terms.html`: Moneypenny Credits, same currency, 365 days (R41, copy only).
- Not changed: prices, payment, steps 8 to 10, engine, worker.
- Owner-ordered default change (6 Dec): choosing Classic sets ties to the existing engine mode `share` (all correct claims on one number win that prize); no engine change. Brand moments: the in-between row is the existing single evenly placed moment (not tied to a prize). Terms page version 2026-12-06 (the consent version in consent.js is unchanged). The new 5-step flow (pack/zc-flow.js) is not changed.

## 1.17.8 - 2026-12-06
Console hand-off identity fix (RCA ops-register audit-reports/2026-12-06/handoff-identity-rca.md). Branch `release/1.17.8`, built on 1.17.7 (348612e). Notes: docs/KNOWLEDGE/24-RELEASE-1.17.8.md.
- `keep.js`: `ctz-email` and `ctz-phone` are tab-only in a console tab (never read from or written to the device); `signin.js` hand-off clears `ctz-email`, `ctz-phone`, `ctz-login-email` from the tab.
- `zc.js` bootstrap: in a console tab the header uses `wh.email` only (no `ctz-login-email`/`ctz-email` fallback) and the contact e-mail prefills only from the verified whoami e-mail; `pack/zc-flow.js` step 5 does the same.
- `worker.ts` `orgEmail(env, org, sealedOnly)`: `/api/whoami` returns only `orgmail/<org>`, never a game's contact e-mail (mails keep the old fallback).
- Unchanged: prices, payment flow, PAY_VIA_CONSOLE, brand.
- Tests: `apps/web/test/console-handoff.test.ts` (stale device e-mail), `apps/edge/test/whoami-email-1-17-8.test.ts` (new); release pins moved by one entry.

## 1.17.7 - 2026-12-06
Currency by IP (INR + US$) and the audit Lows carried from 1.17.6 (A1176-L1, the blocked inline script on /pay). Branch `housie-1.17.7-currency`, built on 1.17.6 (master 6019a6d). Notes: docs/KNOWLEDGE/23-RELEASE-1.17.7.md.
- `apps/edge/src/visitor-currency.ts` (new) + `pages/functions/_middleware.ts`: /pay and /pricing get `<meta name="tb-cur">` from `request.cf.country`, else `CF-IPCountry` (IN -> INR, other country -> USD, unknown/XX/T1 -> INR), a per-request CSP nonce in script-src (Cloudflare adds it to its injected JavaScript Detections script, which the CSP used to block), `Cache-Control: private, no-store`.
- `apps/web/public/cur.js` (new): INR / US$ switch, remembered in localStorage `tb-cur`; the pricing tables show only the chosen column (both stay in the page without script). Pricing header reads "Price abroad (US$)" (no "USD" shown).
- `pay.js`: the console card lists the 8 sizes from `TB.PACKS` in the chosen currency (no GST line) and the button opens the console with `?currency=INR|USD`.
- `apps/edge/src/pay-flag.ts` (new): the one `payViaConsoleOn` reader (written and not "0"), now used by worker.ts (status page, ledger C tick), lifecycle.ts (credit tick), cancel.ts, console-origin.ts (goLiveState) and console-adapter.ts `payOff`.
- Unchanged: PAY_VIA_CONSOLE, own-order routes 410, no razorpay in the CSP, the refund sentence, the free flow up to 10, prices, seller.
- Tests: `apps/edge/test/currency-1-17-7.test.ts`, `apps/web/test/cur-1-17-7.test.ts` (new); release pins moved by one entry.
- Fix round (audits A/B, 6 Dec): the organizer prize-currency dropdowns (`pack/zc-flow.js`, `zc-flow-prizes.js`) show "US$", not "$ USD" (value stays "USD"); `console-adapter.ts` `payViaConsoleBlock` and `pay.ts` `placeOrder` now read the flag through `payViaConsoleOn` (no inline read left). Tests: `apps/web/test/no-usd-label-1-17-7.test.ts`, `apps/edge/test/pay-flag-sites-1-17-7.test.ts` (new).

## 1.17.6 - 2026-12-05
Audit Lows from 1.17.5 (H175-L1, H175-L2). Branch `housie-1.17.6-lows`, built on 1.17.5 (87ab860). Notes: docs/KNOWLEDGE/22-RELEASE-1.17.6.md.
- CSP: `checkout.razorpay.com`, `api.razorpay.com`, `lumberjack.razorpay.com` removed from `pages/build.mjs` (CSP, PAYCSP) and `apps/web/public/_headers` (/pay.html, /pay). The IT Services frame stays.
- Trust page (`trust.html`, `trust-page.ts`): the payment row names the console, Moneypenny, IT Services by Rajat Agarwal and Razorpay.
- Edge: `payViaConsoleOn` (pay.ts) = written and not "0"; used by `ownOrderRefusal`, `/api/payments/status` `viaConsole`, and the same rule in `payViaConsoleBlock` (console-adapter.ts). Unset flag = old path (rollback), unchanged.
- Tests: `apps/edge/test/lows-1-17-6.test.ts` (new); `no-participant-payment.test.ts` now asserts no razorpay.com in build.mjs; release test pins moved by one entry.

## 1.17.5 - 2026-12-05
Main button goes to the console; the site no longer opens its own checkout (owner rule: every game only through console). Branch `housie-1.17.5-console-only`, built on 1.17.4 (f90f104). Notes: docs/KNOWLEDGE/21-RELEASE-1.17.5.md.
- Home page: `#payBtn` "Create your Corporate Housie (Tambola)" is a link to the console (same address as the hero "Free up to 10 people"); the price card's "Create your game" and "Start your demo game" too. `site.js` `OWN_FLOW = false`: the own sign-up and order sheets cannot open from the page (code kept for the switched-off path).
- `common.js`: the Razorpay checkout loader is removed; `TB.pay` opens a window only inside the IT Services page (hop), otherwise nothing. Service-worker cache v51.
- Edge: with `PAY_VIA_CONSOLE=1`, `payRoute` refuses every own-order route with 410 and the console address before anything is written or called; `placeOrder` fails closed on any switch value other than "0".
- Faults: LIVE-PAY-RECHECK G3/G4; register A-NEW-0101, S0201, S0228, S0456, S0631, A-NEW-0601/0602, S1005.
- Tests: `apps/web/test/console-only-1-17-5.test.ts`, `apps/edge/test/own-order-refused-1-17-5.test.ts` (fail on f90f104, pass after); `pages.test.ts` and `stale-common-js.test.ts` switch `OWN_FLOW` on for their own run. Audits: to be added after they run.

## 1.17.4 - 2026-12-05
Owner orders of 5 Dec 2026: better occasion options (online meets and parties, nothing picked by default), and a mark beside every organizer/host question: dark blue "Completed" or maroon "Please recheck" with what to fix. Branch `housie-1.17.4-occasions`, built on 1.17.3 (525e9c4). Notes: docs/KNOWLEDGE/20-RELEASE-1.17.4.md.
- Occasions: Employee online meet, Employee and their family online party, Vendor online meet, Customer online party, Office online party, New Year online party, Others (you can name it).
- Marks on every question in steps 1-4 of the organizer page and step 1 of the new flow; the step heading says how many answers to recheck.
- Tests updated to the new occasions; audits and live tests: to be added after they run.
### Fix round 1 (after audit housie-1174-A, AUDIT: FAIL on 6118309)
- F0: `idiotproof-steps-1-2.test.ts` picks an occasion (3 tests); `idiotproof-steps-3-4.test.ts` "the red refusal goes as soon as a prize is ticked" passes again through F2.
- F1: every step 1-4 check now marks its own question: an empty day or time (also a game made "like this one": both marked, "2 to recheck"), each moment check of step 4 (link not https, not a YouTube link, one-letter message, seconds out of range: on that moment, focus on its box), openings over 120 s (on "Before the game starts"), too many things during the game (on "During the game"). A 400 refusal from the server about one answer marks that question; 409, 500 and no connection stay a message only.
- F2: "Tick at least one prize" is marked on "Tick the prizes"; ticking or unticking a prize, or choosing a bundle, clears it; nothing is marked on "How many winners?".
- F2b: a size above the paid pack is marked on "How many people at most?" (visible), focus on the chosen size; that question also shows "Completed".
- F3/F4: the typed date and the day chips are one question (and the typed time and the time chips): changing either clears the cross; tapping the chosen chip again does not. A past date marks the day; a passed time today marks the time.
- F3b/F11 (new flow): "Completed" only for what the last successful Save sent and while unchanged; never before Save, never after a refused Save; the heading says "N to recheck"; typing the name clears the cross; focus goes to the wrong control; a 400 about the start marks the day-and-time question.
- F5: no cross follows the person into another game (reset on Back, Open, new game, clone, sign-in switch).
- F6/F7: typing clears the cross at once (the box keeps its focus, text and cursor); after a failed Save the focus is put on the wrong control after the last redraw, so it stays (chip questions too).
- F8: each line under a question is drawn once, with a unique id. F9: "Others" with no name is marked on the name ("Please type a name for your game."), nothing is saved, and the old "Saved. Your game has no name yet" note is gone; a game named exactly "Other" keeps its name. F12: the AI link's last occasion reads "Others (you can name it)"; key `other` and code `EVENT` unchanged.
- F10 not changed: the quick-make screen (`?quickform=1`) keeps its one error box; no page links to it any more.
- Dark mode (new flow): the line under a question is #F4B6BF on the dark step (10:1).
- Pack: Housie's occasion list moved out of the shared `pack/zc-flow.js` into Housie's own `zc-flow-game.js` (`occasions`, `otherLabel`, `occasionDefault`); without them the pack uses the console's list.
- Tests: `apps/web/test/question-marks-1-17-4-r1.test.ts`, `apps/web/test/zc-flow-marks-1-17-4.test.ts`, `apps/edge/test/occasion-menu-1-17-4.test.ts` (each test fails on 6118309, passes after).
- Paid path folded in: the 1.17.1 pay-on change (bfa4aa8, owner "switch on paid path", 4 Dec 2026; never audited or released on its own) is in this release: PAY_VIA_CONSOLE = "1", pay screen says payment is made in the console, service-worker cache v50.
### Fix round 2 (after audit housie-1174-B, AUDIT: FAIL on b6a1db1)
- B1: the comment in `zc-flow-game.js` is reworded; `no-internal-notes.test.ts` passes.
- B2: with payments through the console (`PAY_VIA_CONSOLE=1`) only the Organizer pays, in the console. The organizer screens read `/api/payments/status`; then there is no "Copy payment link", no "Use my credit" and no Pay button; the Organizer sees "The Organizer pays in the console." with "Open my console"; a Host or Co-host sees "The Organizer pays for this game in the console.". Guide, help, About, step tables, role cards, pending strip, story line and the payment-due alert say the same. With `PAY_VIA_CONSOLE=0` every screen is as before.
- I3: new flow, a day more than 30 days ahead puts the keyboard in the day box.
- B3 (known item for the console, money logic not changed): a game paid in the console has credit amount 0 here, so a cancel gives no credit on this side; that is for the console / Moneypenny. The help no longer promises credit when the flag is on.
- Tests: `apps/web/test/pay-via-console-zc-1-17-4.test.ts`, I3 test in `apps/web/test/zc-flow-marks-1-17-4.test.ts` (fail on b6a1db1, pass after).
### Fix round 3 (after audit housie-1174-C, AUDIT: FAIL on 00ba211)
- C1: the new-flow dashboard (`pack/zc-flow.js`, the default /zc screens) reads `/api/payments/status`: with the flag on, no Pay now, no Copy payment link and no "share the link, 7 days" print; the Organizer sees the console line and "Open my console", a Host or Co-host the sentence only. Same for the rehearsal "pay first" note. MANIFEST hash and note updated.
- C2: free game, "Need more than 10 people?": with the flag on, no "Choose N people and pay" for anyone; the Organizer gets the console button, a Host the sentence only.
- C3/C7 (owner decision, 5 Dec 2026): with the flag on, the refund sentence is "If you cancel a paid game before it starts, your payment comes back as Moneypenny Credits, valid for 365 days. Unused credits end at the end of the 365th day." in the help, About 7, the cancel panel, the "can no longer be moved" line, "Your credit", the free-game block and the cancelled-game line. One switch (`CONSOLE_CREDIT_WORDS`) and one sentence (`CON_CREDIT`) in zc.js. Flag off: the old words. The console returns the credit (built in the console repo, not here).
- C4: the AI map's Pay entry says only the Organizer pays, in the console, when payments are made there. C5: one "Completed" per question.
- Tests: `zc-flow-dashboard.test.ts`, `pay-via-console-zc-1-17-4.test.ts`, `question-marks-1-17-4-r1.test.ts`, `apps/edge/test/ai-functions-pay-1-17-4.test.ts` (new cases fail on 00ba211, pass after).
- Owner ruling 5 Dec 2026 (payment SOP and refund): any website or product -> console -> Moneypenny -> IT Services by Rajat Agarwal -> Razorpay; a refund is Moneypenny Credits valid 365 days, ending at the end of the 365th day; with PAY_VIA_CONSOLE=1 Housie keeps no credit of its own and the console gives the credit back on a cancel before the start (console branch console-cancel-credit, being built). Notes: docs/KNOWLEDGE/20-RELEASE-1.17.4.md.

### Fix round 4 (console 0.4.7 cancel credit, and audit housie-1174-D, AUDIT: FAIL on 5e302d4; flag on only, flag off unchanged)
- Item 1 / D1: a game paid through the console (payment meta.via "console", id "GAME-...") and cancelled before its start cannot be moved: `reopenGame` answers 409 `console-credit` "This game's payment came back as Moneypenny Credits. Please create a new game and use the credits."; the summary and cancel preview say `canReschedule: false, consoleCredit: true`, so `zc.js` shows that line with no date box and no Move button.
- Item 2 / D4: `creditFromPayment` makes no Housie credit from a console payment; the cancel preview, the cancel answer and the cancel e-mail use the owner's sentence (`MONEYPENNY_CREDIT_LINE`, now in `apps/edge/src/console-words.ts`).
- Item 3: `pack/zc-flow.js` cancelled banner gives the owner's sentence with the flag on (MANIFEST hash updated). The console pack was not copied.
- D2: the "Payment pending" reminder (`remindUnpaid`) with the flag on has no pay page link, no Copy payment link, no finance team, no 7 days: "The Organizer pays in the console: <console address>".
- D3: the 10 facts (8 and 9, so the Trust page and llms.txt), the function map (Cancel a game, Use credit), the AI link manual, the paste prompt (also `ai-prompt.html`) and the AI manifest are true in both states: "If GET /api/payments/status says viaConsole: true ..." with the owner's sentence. Two front-door rules moved below the 10 facts so the first 7,000 characters still hold every fact.
- D5: the pay page's sign-in card says "The Organizer pays for this game in the console" with the flag on, the old payment-link line with it off, nothing until the server answers.
- D6: if `/api/payments/status` cannot be read (network error or non-2xx), `zc.js` and `pack/zc-flow.js` fail closed: no Pay, Copy payment link, Use my credit or console button, and "We could not check how this game is paid. Please try again in a moment."; an older server that answers without the switch keeps the old screens.
- Tests (each new one fails on 5e302d4): edge `console-cancel-credit-1-17-4.test.ts`, `console-words-ai-1-17-4.test.ts`, `pay-via-console-remind-1-17-4.test.ts`; web `console-cancel-move-zc-1-17-4.test.ts`, `zc-flow-console-round4-1-17-4.test.ts`, `pay-signin-console-1-17-4.test.ts`. Flag-off tests in each pin the old behaviour.
- Wording (BOSS decision, 5 Dec 2026, the 4 Dec naming rule: the product is "Moneypenny Credits"): the owner sentence is now "If you cancel a paid game before it starts, your payment comes back as Moneypenny Credits, valid for 365 days. Unused credits end at the end of the 365th day." and the move refusal "This game's payment came back as Moneypenny Credits. Please create a new game and use the credits." Wording only, one commit on top of 80e7a39.

### Fix round 5 (after audit housie-1174-E, AUDIT: FAIL on 80e7a39)
- E1/E9: a cancelled game with a console payment can never be moved back, whatever PAY_VIA_CONSOLE says (the roll-back switch "0" included); only the words follow the flag. Own-checkout games move as before.
- E2: new dashboard: no pay buttons before /api/payments/status answers; 8-second limit, then the try-again line.
- E3: shorter console words in facts 8 and 9, the switch named once in the fact rules: with the real origin all 10 facts fit the first 7,000 characters and /start is under 8,000.
- E4: tickets-three-flow fixture picks an occasion (9/9). Correction: its 7 failures came from 1.17.4, not from live, as round 4 wrongly said.
- E5: old screens: neutral help/About/(i) words while the switch is unknown, 8-second limit on the status call; flag on, the step 8 (i) questions no longer mention a payment link.
- E6: pay.js treats a non-OK or switch-less status answer as unknown and fails closed.
- E8: "The system is still checking how this game is paid. Please try again in a moment."
- Tests (each new or changed assertion fails on 1da911a = 80e7a39 plus the wording commit): edge `console-cancel-credit-1-17-4` (flag-off block now expects 409, plus an own-checkout game that still moves), `console-words-ai-1-17-4` (+ real-origin front door); web `zc-flow-console-round4-1-17-4` (+ slow and hung status), `console-cancel-move-zc-1-17-4` (+ 503 JSON words, hung status, flag-on (i) questions), `pay-signin-console-1-17-4` (+ 503 signed out and signed in), `tickets-three-flow` (fixture).
### Fix round 6 (after audit housie-1174-F, AUDIT: FAIL on 04c260f)
- fix round 6: PAY_TRY wording third person (audit F F1): "The system is still checking how this game is paid. Please try again in a moment." in zc.js, pack/zc-flow.js and pay.js; TRY text in the 3 web tests updated to match.
## 1.17.3 - 2026-12-04
Owner order of 4 Dec 2026 evening: "switch on claim pause and test false claims" and "deploy claim pause once both audits pass". Branch `housie-1.17.3-claim-hold`, built on 1.17.2 (ede2ee7, whose commits are not rewritten). Live is 1.17.0. No payment flag or payment code is touched. Not pushed, not deployed.
### Release record (added 5 Dec 2026, docs only)
- Audits: OnePlus chold-A PASS and chold-B PASS, both on head 3a9d3d0 (reports kept in ops-register audit-reports/2026-12-05/).
- Merged: PR #50, merge e34503f.
- Deployed 5 Dec 2026 about 05:00 IST: Cloudflare Pages deploy a672773b; rollback deploy 7caefbb5 (1.17.2). Live /version.json says 1.17.3.
- Live tests on 1.17.3 (10 players, 3 sending false claims): auto start + auto calls PASS (0 winner rows from false claims, 0 server errors); manual start + auto calls PASS (same); manual start + Host calls under test.
- Open findings: F10 publish box wording for a manual-start game; F11 copied game code; F12 "Payment pending" flash after publishing a free game; F13 Host "Next number" button sticks until reload.

### Result: the claim pause is switched on
- `CLAIM_HOLD = "1"` is in `[vars]` of `pages/wrangler.toml` (owner order quoted above, in a comment there and in the pin in `release-1-11-2.test.ts`). The pause was ordered on 1 Nov 2026 and built in 1.4.4 behind that setting; it has never run live. It ends by itself (60 s), never stops a game for good, is not used when a Host calls the numbers or above 2,000 people, works with auto and manual start, and leaves the Organizer's own Pause and Resume as they were.
- The first 1.17.3 commit (4305b7b) held it back because the big screen, the number board, the game log page, the organizer console and the server's game log worked out the call times without the holds, so after one hold they showed other numbers than the phones. That is fixed in this commit.
### Fixed (the five readers)
- `apps/web/public/big.js`, `board.js`, `zc.js` (the organizer console) and `gamelog.js` pass the stored holds (`cf.holds`, read through `ZG.cleanHolds`, the same list and the same cleaning the phones use) to `resolveControl`. `apps/edge/src/gamelog.ts` passes `storedHolds` and writes them into the saved game log (`schedule.holds`, absent when there were none), which `gamelog.js` reads. `apps/edge/src/modes.ts` also calls `resolveControl` but only to read `goRound` (the Start press), which a hold cannot move: unchanged.
- During a hold these screens say "A claim is being checked" and offer nothing to resume (a hold is nobody's pause): the big screen banner and story line, the board's banner and story line, the console's banner and story line. The console's and the board's Pause / Resume buttons follow the Organizer's own pause only. The game log no longer lists a hold in "paused by".
- `packages/beacon/src/control.ts`: new `claimHoldNow` (true when a hold, and no Organizer pause, covers a round; never in Host-call mode). `story.ts`: the shared wording `CLAIM_HOLD_STORY` / `CLAIM_HOLD_BANNER`. `zgame-browser.ts` exports `cleanHolds`, `claimHoldNow` and the wording. `apps/web/public/zgame.js` was NOT rebuilt: it is older than `more-games.ts` (the owner's "other three games are hidden" ruling), so a rebuild would also have cut the game log's "More games" list from 6 to 3 and broken `story-pages.test.ts`, which still expects 6. Instead the same four exports were added to the end of the committed bundle by hand (`cleanHolds`, `claimHoldNow`, the two wordings; nothing else in the file changed), and a test (`claim-hold-modes-1-17-3.test.ts`, last block) runs the shipped bundle and checks it answers like the source. A later rebuild gives the same four exports; deciding about the "More games" list is a separate item.
### Changed earlier in 1.17.3 (4305b7b)
- `apps/edge/src/worker.ts` (claims): writing the hold is wrapped in try/catch, so a database error cannot fail a claim that is already stored or skip the claim signal.
- `apps/web/public/z.js` (the player's page): during a claim hold the chip, story line and banner say "Claim being checked ... carries on by itself", not "Paused by the Organizer ... press Resume".
### Tests
- `apps/web/test/gameday-pages.test.ts`: the `test.failing` is gone. One test per screen (big screen, number board, organizer console, game log), each with and without a hold, proving the screen shows exactly the numbers the phones show; one test for the words during a hold (no "paused by the Organizer", no Resume) and that a real Organizer pause is still a pause.
- `apps/edge/test/claim-hold-modes-1-17-3.test.ts`: now pins `CLAIM_HOLD = "1"` and keeps the guard that it is only allowed while all five readers pass the holds. `release-1-11-2.test.ts` pins the flag on, quoting the owner order.
- Planted breaks (one per screen fix, one on the flag) were each shown to fail and reverted; see REPORT2.md.
### Not changed
- The hold's rules (`claimhold.ts`), the 60 second cap, the claim window, the winners rules, payment flags and payment code, spend and traffic limits. Known limits of the pause (one false claim from a changed client can hold the game up to 60 s; a ticket can open at most one hold per house per round) are in the release notes and REPORT.md.
### Version
- `package.json`, `apps/edge/src/releases.json`, this file and `docs/KNOWLEDGE/19-RELEASE-1.17.3.md` say 1.17.3.

## 1.17.2 - 2026-12-04
Fixes from the owner's live four-mode test of 4 Dec 2026 (live is 1.17.0). Branch `housie-1.17.2-fixes`, built on 90b927b. No payment flag or payment code is touched (the separate branch `housie-1.17.1-pay-on` owns that). No spend or traffic limit was changed. Not deployed.
### Fixed
- F4 brand colours: the new organizer screen (Step 4) offered six swatches of its own; four of them were not on the server's list, so saving gave "Pick one of the brand colours from the list." Now `zc-flow-tambola.js` (loaded after the shared pack, which is not edited) draws the swatches from the server's one list: `BRAND_COLORS` in `packages/beacon/src/config.ts`, sent in the public `GET /api/z/ai-manifest` as `choices.brand_colors` (`worker.ts`). Until the list arrives, or if it cannot be read, only the two colours both lists always shared are offered. Test: `apps/web/test/brand-colours-1-17-2.test.ts` (the swatches on the page equal the server list, and each one is saved with a 200).
- F3 dashboard after Publish: the shared pack read the game once, with no retry, so one lost or busy answer left the Game ID bar on "Saved as a draft", the dashboard step shut and a reload on the first-step wizard. `zc-flow-tambola.js` now reads `GET /api/z/{id}/info` again (up to six tries) after Publish and on reload until the server answers, takes published (no `draft`) and paid (no `unpaid`) from that answer, and opens the dashboard. Test: `apps/web/test/dashboard-server-state-1-17-2.test.ts` (refused reads on reload, a Publish whose answer is lost, a game paid meanwhile, and a real draft that stays a draft). Not reproduced on the plain path: with a working connection the old code already opened the dashboard; the cause of the owner's case is therefore the lost or refused answer, which this covers, and is not proved from live data.
- F1 "Add to your list" with 100 IDs: the page already sends the IDs in one request; the server then wrote the ID-to-person index of each ID as its own database call (100 calls in a row, about 15 seconds). `people.ts` now writes them in batches of 50. Test: `apps/edge/test/people-batch-1-17-2.test.ts` (database calls do not grow with the number of IDs; every ID still joins).
- F7 `GET /api/z/{id}/cv` HTTP 500: the route answers before everything else and had no error handling, so any database error (D1 turning requests away, a lost connection) went out as a bare 500. `cvFast` now answers the last number it knew (up to 30 s old, not cached) or a clean 503 "busy" with Retry-After, whatever fails. Test: `apps/edge/test/cv-never-500-1-17-2.test.ts`. The 503 busy answers on seats, claims and results are the existing, deliberate overload answer; no limit was raised.
### Checked, no change to the rules
- F8 second Super Bumper House never awarded in a 250-player game (2 tickets, 14 prizes, game ends when all are won): by the agreed rule (BUSINESS-LOGIC G10; `game.ts` settleAll, `phone-runtime.ts` claim) a prize is won only by a claim that names the true completion call and reaches the store before the next number; ordinal 2 goes to the NEXT distinct completion call that was claimed in time, so if no one pressed Claim in time, or a claim got a 503 during the overload, it stays open to the 90th number. Test pinning the rule: `packages/beacon/test/super-bumper-claim-rule-1-17-2.test.ts`. To confirm for that game, read its `claim` rows for pattern `full2`.
### Version
- `package.json`, `apps/edge/src/releases.json`, this file and `docs/KNOWLEDGE/18-RELEASE-1.17.2.md` say 1.17.2; `release-1-11-2.test.ts` follows (the list moved down by one).

## 1.17.0 - 2026-12-02
Owner rulings of 2 Dec 2026 (BOSS-PROMPT section 12, X1-X7) applied to Housie. Branch `feat/games-standard-1-17-0-2026-12-02`. Ops-register rows: G-1, G-2, G-3, G-4, G-8, G-9, G-10, B-F2. No payment code changed; payment stays OFF.
### Added / changed
- G-1: `consent.js` links the agreement line to this game's own `/terms` (it pointed at the home site's Terms, `home.corporatetambola.com/terms`, which belongs to the home site and is not this game's agreement); the three sections of `terms.html` got anchors `#terms`, `#privacy`, `#game-rules`.
- G-2: "Corporate Tambola" became "Corporate Housie (Tambola)" in page titles, og/twitter tags, JSON-LD, manifest, llms.txt, trust page, legal pages, e-mail brand (`brand.ts`), capabilities `gameName` (`console-adapter.ts`), the games strip and "More games". Not changed: `logo*.svg` (pinned by hash to the brand kit), the two PDFs, owner-only screens (`admin.ts`, `analytics-core.ts`), wrangler names, old release notes.
- G-3: five free-wording variants replaced by "Free up to 10 people"; menu entry 2, hero button and footer links open `console.corporatetambola.com/?from=housie&visit=first&demo=tambola`.
- G-4: the "100,000 participants" sentence is gone from the Terms.
- G-8: `we/our/us`, `erase`, `engagement`, `Rs`, "You must check yours", the age line and "not allowed" rewritten on the static pages (index, about, brochure, contact, fair, helpdesk, guide, partner, partner terms, pricing, trust, terms, 404, llms.txt, trust page facts).
- G-9: `.btn`, `.btn.ghost`, `.btn.sm` are 44 px high; `app.css` has a `prefers-reduced-motion` block; `gamesbar.js?v=6` on every page.
- B-F2: footer and home-page lists show only Housie (Tambola), Bingo, Lucky Draw, each through the console; "tell us you want it" removed; the shared bar (canonical v6) replaces the 1.7 KB bar.
- G-10: pricing page shows three cups from the one price table (Small up to 100 = 2,399 / Medium up to 250 = 3,499, Most chosen / Large up to 500 = 4,699) and a "See all sizes" link to the other sizes; brochure, home page, partner example and llms.txt quote the same table amounts.
- Mark 139 (owner order of 25 Nov 2026): the mark `१३९`, 6 px bold, is the first child of `<body>` on every page: every html file under `apps/web/public` (also `pack/`) and every page the worker or the billing package builds (`admin.ts`, `people.ts`, `v2-certs.ts`, `trust-page.ts`, `packages/billing`). Markup, CSS and the guard test `apps/edge/test/mark139.test.ts` are taken over from the open PR #41 (`p1/mark-139-2026-11-25`), which this release makes redundant; `zsw.js` cache number raised so saved copies get the mark. Owner ruling of 2 Dec 2026: the mark is Devanagari on every site, `<div class="mark139 notranslate" lang="hi" translate="no" aria-hidden="true"><span>१३९</span></div>`, first element of `<body>`, 6 px bold, same CSS; this release already carries exactly that form on every page and built page (no Latin 139 anywhere), and `mark139.test.ts` now also requires it and fails on Latin digits in any mark, in the shared source, in `app.css` or in an svg text (checked: planting Latin 139 on `about.html` and in `mark139.ts` made it fail; restored). `og-tambola.png` is a picture and was not changed. FINAL owner ruling of 2 Dec 2026 (the mark is a STATIC SYMBOL, only Devanagari, never Latin or any other script, on every page and in every e-mail): every page mark is now `<div class="mark139 notranslate" lang="hi" translate="no" aria-hidden="true"><span>१३९</span></div>`; every e-mail carries a small centred १३९ at the very top with inline styles and `lang="hi" translate="no" class="notranslate"` (`MARK139_MAIL` in `mark139.ts`, used by the shared wrapper `pageHtml` in `brand.ts` and by `report-email.ts`; `sendMail` and `sendReportMail` in `pay.ts` add it through `withMailMark` to any mail whose builder skipped the wrapper, never twice); the mark is in no language dictionary (`lang/hi.js`, `lang/ui.js`) and `lang/ui.js` now skips any element marked `translate="no"` or `notranslate`, so a language switch cannot change it; `zsw.js` cache v49. `mark139.test.ts` requires the Devanagari mark on every page and every e-mail template and fails on Latin digits, on any other script (Arabic-Indic, Bengali, Tamil and the rest), on a missing `translate`/`notranslate`/`lang`, on a mark missing from the e-mail wrapper, and on the mark inside a language file. Checked by plants, each failing and then restored: Latin 139 on `about.html`, Bengali digits on `pricing.html`, the mark removed from the e-mail wrapper, the mark added to `lang/hi.js`.
- X8 (owner ruling, 2 Dec 2026): only "India" as the place. Every page (the `pack/` folder too), legal page, not-found and offline page, `llms.txt`, the structured data, the Trust page, the AI facts and the e-mail and invoice sources were searched for a street, building, town, state or pin code: none is in the source. The place words themselves are not written out in the repository: the checks in `games-standard-1-17-0.test.ts` and `apps/edge/test/no-address.test.ts` build them from pieces, so a repo-wide case-insensitive search for them finds nothing. The tests read every built page and file under `apps/web/public`, the Trust page, `llms.txt`, the edge source and the billing source, and fail if a place word returns (checked: planting one in `index.html` makes both fail; restored). The live site shows the old text until this release is deployed.
- Fix round after the independent audit (same release, same version): (1) the no-address word list now includes the street, building, town, state, district and pin-code words from the audit, built from pieces; (2) the default mail sender in `pay.ts` is `"Corporate Housie (Tambola)" <hello@corporatetambola.com>` (the name has brackets, so it is quoted) on the Resend and Cloudflare paths; (3) the menu entry in `ai-go.ts` is "Free up to 10 people: try a demo first" and every other free wording in pages, Terms, scripts, e-mails and `llms.txt` is gone, so the only free line is "Free up to 10 people"; (4) screens drawn by scripts (`zc.js`, `z.js`, `guide.js`, `pay.js`, `paykit.js`, `rights.js`, the `pack/` scripts, the built `control.js`, `zgame.js`, `reportgen.js`), `ai-link.ts`, `ai-functions.ts`, `worker.ts` error texts, `admin.ts`, `brand.ts`, the `pay.ts` mail bodies, the engine messages and the PDF text speak to you or in the third person, say participants, game and deleted/auto-deleted, and have no "100,000"; the one sentence the owner approved ("We keep billing data for audit and tax reasons.") stays; guide matcher fragments in `guide.js` follow the new server texts; the consent text in `consent-text.json` and `consent.js` match; no logic, id, file name, identifier or payment amount changed; (5) new test `apps/edge/test/customer-strings.test.ts` reads every customer string of those files (and the legal source files in `tools/legal`) and fails with file and line (checked by planting "We could not" in `pay.js`, "erased" in `rights.js` and "up to 100,000" in `zc.js`: each failed, then restored); (6) `tools/legal/*.frag.html` and `tools/make-legal-pages.mjs` carry the same wording (the generator stays disabled); (7) the 1.17.0 notes in `releases.json` and this file were reworded; the earlier line saying the home site's `/terms` is a 404 was wrong (it answers 200).
- Tests: new `apps/web/test/games-standard-1-17-0.test.ts`; `branding`, `origin`, `consent`, `report-email`, `landing`, `top-menu`, `housie-india` and the release tests follow the new words.
### Not done (reported, not hidden)
- Fix round 2 (same release, same version) after the two audits of head dc8d750: the New Delhi, India seat in the terms, e-mail text mark, wording gaps. Its price change (three cups replacing the table) was reversed in round 3.
- Round 3 (audit of 850f72e, owner rulings 3 Dec 2026): the price table (packs 100 to 10,000: 2,399 / 3,499 / 4,699 / 5,899 / 7,099 / 11,799 / 17,699 / 29,499) is restored exactly and is the only price source; three cups 100 / 250 (Most chosen) / 500 plus "See all sizes"; sizes up to 10,000 with a get-in-touch line above that; `MAIL_FROM` in `wrangler.toml` now quoted "Corporate Housie (Tambola)"; the player bar and preview say the new name; the time-zone picker shows zone labels with UTC offsets, not city names.
- Checkout price list (`common.js` PACKS, `zc.js`, `packages/shared/src/pricing.ts`) is still the old 8-pack: payment code is not touched and payment is OFF; change it together with Moneypenny.
- `brochure.pdf` and `organizer-manual.pdf` are binary and still carry the old name and prices; terms 9.4-9.6 still describe the three hidden games.

## 1.16.1 - 2026-12-02
Owner order 1 Dec 2026 (P6): Bingo, Housie and Lucky Draw are reached only through the console. Branch `p6-bar-console`. Games strip only; no payment, console or server change.
### Added / changed
- `apps/web/public/gamesbar.js`: the Bingo entry links to `https://console.corporatetambola.com/?from=housie&visit=first&demo=bingo`; a new Lucky Draw entry links to `...?from=housie&visit=first&demo=luckydraw`. Tambola (this site) stays as the "you are here" entry; Tic Tac Toe, Snakes & Ladders and Luck by Chance are unchanged.
- Tests: `origin.test.ts` pins the exact bar links (own-site Bingo link must be gone); the release tests expect 1.16.1 and the list moved down by one.
- Not verified: the bar on the live site (not deployed); the console's handling of `from=housie` (it is the same parameter style the home site uses).

## 1.16.0 - 2026-12-02
Owner order 1 Dec 2026: everything in the games goes through the console, all with the same process (the one Lucky Draw uses). This release ADDS the console path to Housie. Branch `feat/console-path-2026-12-01`. Needs a different session's audit before deploy. (History: that line was true when written. 1.16.0 was released on 2 Dec 2026. Finding F11, REG-S1151.)
### Added / changed
- `pages/wrangler.toml` `[vars]`: `CONSOLE_PUBKEYS` (the console's PUBLIC key, from its `/auth/pubkey`) and `PAY_VIA_CONSOLE = "0"` (free path only; no payment route changes).
- `apps/web/public/signin.js`: the console hand-off for `e=_new_` no longer opens a game called `_new_`: it opens `/zc.html?flow=new` (or `?new=1` for a person who chose the previous screens), and with `free=1` it opens `/zc.html?new=1&demo=1`, which makes the free game for up to 10 people. An unpublished free game opens with `&demo=1`.
- `apps/web/public/keep.js`: a tab opened by the console (`ctz-tab`) reads and writes its own key in that tab only. Before, an older key kept on the device was read first (the console's game then answered "not yours"), and otherwise the short-lived console key was copied onto the device.
- `apps/web/storage-registry.json`: lists the new tab mark `ctz-tab`.
- `apps/edge/src/console-adapter.ts`: without `PUBLIC_ORIGIN` the expected audience is the site's own address (it was empty, so every console note was refused).
- `apps/edge/src/console-origin.ts` (new) and `admin.ts`: `GET /api/status/health` has `go_live` (with `free_only`); a half switch makes `ok` false.
- Audit fixes (after the first audits of this release): `console-adapter.ts` and `worker.ts` take only a key the console made (creator `c:<person>` or `r:<role>`, no scope; a key named `console` by a person is not enough), so Host, Co-host, Help Desk (publish-only) and organizer keys can no longer be handed over; `payInfo` shows no payable item and `markPaid` refuses while `PAY_VIA_CONSOLE` is written and not `1`; `markPaid` writes in one `db.batch`; a hand-off after the game ended gives a read-only results key (label `console-report`, GET only on the game's info, results, log and winners routes, up to 19 hours after the end) which `/api/org/team/retire` also ends; `zc-mode.js` keeps a reload of a free try on the free screens; `keep.js` and `zc.js`: Sign out in a console tab leaves the device's own key, and a console tab neither offers nor takes a key from another tab.
- Live effect of setting `CONSOLE_PUBKEYS`: the console's invitation mails and its signed payable and paid-notice routes answer on this site from deploy. With payment 0 the payable route shows nothing to pay and the paid-notice route refuses every notice.
### Not changed
Payments, prices, sign-in at Housie itself, pay links, Co-hosts, credit, the game engine, tickets (3 at the most), the database schema, security headers, the vendored bridge and the shared organizer pack.
### Known limits
- An unpublished free game reopened by its plain address on a device that holds no key for it (not through the console, no sign-in) opens the new setup steps, where saving the size step makes it a paid size (older behaviour, also for the website's own demo link). With a key, or in a console tab, a reload stays a free try.
- A console tab open when the game ends keeps its old sign-in and is refused (403); open the game again from the console to see the results.
- The console's Pause and "from an earlier number" buttons come from the console's own list; the shared contract has no `capabilities` flag for them, so Housie cannot declare them unsupported, and cannot pause from the server (the pause is signed by the organizer's own browser). The routes `/api/console/control` and `/api/console/earlier` answer 404. A console change is needed to hide the buttons.
- `PUBLIC_ORIGIN` is not set in `pages/wrangler.toml`; the live dashboard was not checked.
- "Pay now" in the new setup screens opens a new tab, which does not get the console tab's key: a person with no Housie sign-in on that device is asked to sign in there.
- The console's wish for a particular page (`to=publish`, `pay`, `big`, `host`) is still not used: the organizer screens open.
- A game for up to 10 people that is NOT marked as a free game is told to the console as ready and free, but the engine holds it until it is paid (this is older behaviour and is pinned by a test; owner to decide).
### Tests
- New `apps/web/test/console-audit-fixes.test.ts` (8): one test for each fix above, each shown to fail with its fix removed.
- New `apps/web/test/console-free-path.test.ts` (5): the whole free path (console sign-in, hand-off, the pages, publish, join, console list, start time), new game, `keep.js`, audience default, settings and health. Each of the three changed source files put back to 1.15.0 makes at least one of them fail.
- `release-1-11-2.test.ts`: the list moved down by one; expects 1.16.0.

## 1.15.0 - 2026-12-01
Owner order 1 Dec 2026, "Housie - India" (Housie is aimed at companies in India), the audit fix of 1.14.0, and the CI repairs. Branch `housie-india-1.15.0`, built on 1.14.0. Not deployed; needs a different session's audit. Payments (`PAY_VIA_CONSOLE`), prices, charged amounts, the database schema, sign-in, security headers, the game and the ticket code of 1.14.0 are not touched.
### Added / changed
- **Housie - India (words only).** `apps/web/public/index.html` (title, description, og and twitter text, structured data text, one line under the hero, "Choose 1, 2 or 3 tickets each"), `pricing.html` (the three description texts), `apps/edge/src/trust-page.ts` (`llmsTxt()`; `llms.txt` regenerated with `bun run tools/make-trust.ts`, `trust.html` came out unchanged). Rupee amount used: ₹2,399 (the 100-participant pack in `packages/shared/src/pricing.ts`). HR team, office party, annual day and Diwali are written as examples of occasions, never as a claim about customers or past events.
- **US dollar prices were NOT removed.** The payment code charges by the country the payer chooses: India = rupees (INR), every other country = US dollars (`payfirst.ts` `currencyForCountry`, `orderCurrency`; `pay.ts` checkout and `/api/payments/paytest`). A dollar order is refused ("Payments in US dollars are not switched on yet") unless `RAZORPAY_INTERNATIONAL=1` is set; that setting is not in the repo (`wrangler.toml` does not have it), so it is the owner's dashboard value. Because buyers outside India can be charged dollars, the dollar column on `pricing.html` and the dollar toggle on the home page (`site.js`) are true and stay. The pages now say "buyers outside India are billed in US dollars". **Owner decision needed:** if Housie should sell only in rupees, the payment code (country to currency) must change in its own release; then the dollar column can go.
- **Audit fix (1.14.0 and the first 1.15.0 version): the saved ticket count is resolved when saving.** A second audit found that the Brand step still sent the 1 it was drawn with (failed first read, or a late read) and that Make a copy after a failed read let the default Prizes step send 1. Now `apps/web/public/pack/zc-flow.js` has one source (`holdTickets`, `resolveTickets`): a game that offers 3 tickets reads the saved count again at each Prizes or Brand save; the Prizes step sends the Host's own choice or that count; the Brand step only ever sends that count (never a chip that was pressed and not saved, never a number changed elsewhere since the page read it); when it cannot be read, no count is sent. `zc-flow-prizes.js` follows the count the game holds, and forgets the choice made for another game when a copy is made. `MANIFEST.json` hash of `pack/zc-flow.js` updated: the same change must be made in the console repo's pack. Games that do not offer 3 tickets make no extra call.
- **Still open (not changed).** When the saved count cannot be read and the Host presses Save on the Prizes step without choosing a number, the ticket count is kept but the prize list and plan on screen (drawn for 1 ticket) are still saved over the game's saved prizes.
- **AI guided create offers 1, 2 or 3** (`apps/edge/src/ai-go.ts`: link value `k` is 1, 2 or 3, anything else is 1; the choices list the two other numbers). `apps/edge/src/ai-link.ts` manual: `tickets?: 1|2|3`, the Tickets line and the two brand moments lines (5, 10 or 15 for 1, 2 or 3 tickets, `brandMomentsFor`). `apps/server/src/ai-link.ts` was NOT changed: that is the older server, whose own setting is `ticketMode single|double`, so it cannot take 3 and saying 3 there would be untrue.
### CI repairs (separate commit)
- `apps/edge/src/report-layout.ts`: the log type lacked `claimWindow` (1.13.0 added it to the log and the report text): type fixed, no behaviour change. Type errors in production code: 0 (the known debt in tests and tools is unchanged).
- `apps/web/test/modes-pages.test.ts` expected 6 `.zc-rdesc` and found 10: the four new ones are the claim time choices added in 1.13.0 (Right away, A little more time, More time, Plenty of time; `CW_OPTS` in `zc.js`), each with its own plain sentence. The test now asserts 2 + 2 + 2 + 4 = 10 by group, each sentence longer than 20 characters, and the four titles.
- `apps/edge/test/owner-test-free.test.ts` still fails: the free test account's end date (`OWNER_TEST_FREE` in `worker.ts`) is 1 Dec 2026 00:00 UTC and the test needs it to be in the future. NOT changed: no account is extended and nobody's free access changes. Owner to decide.
### Tests
- New: `apps/web/test/housie-india.test.ts` (4), `apps/web/test/tickets-load-safe.test.ts` (10), one test in `apps/edge/test/ai-go.test.ts`, extra lines in `apps/edge/test/ai-link.test.ts`, one test in `apps/web/test/zc-flow-step4.test.ts`.
- Changed on purpose, same strictness: `zc-flow-step3.test.ts` and `zc-flow-step4.test.ts` (the page now sends the count only when it was loaded or chosen, so the test chooses 1 or marks it loaded and still expects `tickets: 1`), `release-1-11-2.test.ts` (the list moved down by one; expects 1.15.0).
- Mutation checks, each reverted: the old unconditional send in `zc-flow-prizes.js` (2 tests fail), in the pack (3 fail). The five tests added after the second audit all fail with the three `apps/web/public` files of the first 1.15.0 version.
### Rollback
Redeploy 1.14.0. Nothing is stored differently.

## 1.14.0 - 2026-12-01
Corporate Housie gap closing, H-tickets, 3 tickets per person is the MAXIMUM (owner decision: there is no strip of 6 and none is planned). Branch `hs-tickets`, built on 1.13.0. Not deployed; needs a different session's audit. Payments (`PAY_VIA_CONSOLE`), prices and the people limit are not touched.
### Added
- **3 tickets per person** (`tickets: 1 | 2 | 3`). **What:** the organizer may give every guest three different tickets; any of them can win. **Where:** `packages/beacon/src/config.ts` (`validateCfg`, type), `game.ts` (`ticketsFor`, `threeTicketsFor`), `unique-ticket.ts` (`positionOf(seat, which, per)`), `apps/edge/src/worker.ts` (settings lock), the phone page (`z.js`: Ticket C label) and the organizer page (`zc.js`: the third choice, kept when a saved game is opened again, Super Bumper switched off for 1 or 3).
- **Rules for 3 tickets.** Prizes for one ticket, the Ticket B prize text and the Super Bumper are for 2 tickets only: refused with 3, dropped when a 2-ticket game becomes 3 (as already happened for 1). Brand moments keep 5 for each ticket (15). The houses, claims, Unlucky and both engines use the best of the three tickets; no engine change was needed (they already looped over every ticket).
- **Lock.** Once anyone has joined, `PATCH settings` refuses a change to or from 3 tickets (409, `tickets-locked`): a 3-ticket game gives each seat three places in the unique-ticket list, the 1- and 2-ticket layout gives two, and changing after seats exist would move guests' tickets. 1 <-> 2 is allowed as before.
- **The default organizer setup screens offer 3** (audit fix; the first version only changed the old `zc.js` screens). **Where:** `apps/web/public/zc-flow-game.js` (`tickets: [1, 2, 3]`), `zc-flow-prizes.js` (the chips, the prize list for 3, the saved value), `prize-planner.js` (`plan`/`split`/`COUNTS`/`DEFAULT_COUNT` for 3: the prizes of a one-ticket game under ticket 0, all three tickets can win them, no Super Bumper, no one-ticket prizes), `pack/zc-flow.js` (`BREAK_MAX` 7 for 3, "3-ticket" words, sample tickets and the labels Ticket A, B and C, and the saved value load). **Saved value:** a game that offers 3 reads its saved ticket count (`GET /api/z/{id}/info`) when the screen opens a game, so saving the Prizes or Brand step no longer sets the count back to 1 (this also fixes a saved 2). A game whose own file offers only 1 and 2 makes no extra call and is unchanged; `pack/` is used only by this game in this repo and is vendored from the console repo, so the same change must be made there (`MANIFEST.json` hash updated). If people have joined the server answers `tickets-locked` and the screen shows its words. **AI and console texts** (`worker.ts` choices and the PATCH line, `ai-link.ts`, `ai-functions.ts`, `ai-prompt.html`) say 1, 2 or 3 where they describe what the API accepts.
### Checked in code before building
- Every place that assumes 1 or 2 tickets was read: config (type, `validateCfg`, allowances `maxMidFor`/`maxEdgeFor`/`brandMomentsFor`, `ticketOfKey`, `PatternKey` `@1`/`@2`, `scope` `ticket_1`/`ticket_2`/`two_ticket`, plan ids `0:..`..`2:..`), `game.ts`, `prize-engine.ts` (`full2` only for 2; per-ticket keys only for 2), `ticket-prize.ts` (Ticket A/B text, 2 only), `phone-runtime.ts` (generic), worker routes (create, settings, join answer, claims), report and e-mail (print the number only), the clone and rehearsal copies (copy the number), the console bridge (no ticket field), AI assistant texts and the newer setup flow (`zc-flow*.js`, 1 or 2 only, left alone). Price and people limit do not read the number of tickets (`pricing.ts`, `credit.ts`, `paylink.ts`).
### Changed on purpose (three older tests, one guide entry)
- `packages/beacon/test/config.test.ts`, `apps/edge/test/usecases.test.ts` and `apps/edge/test/param-config.test.ts` used `tickets: 3` as their example of a number that is refused. 3 is now allowed, so they use 4, which is still refused; `param-config` also gains 3 tickets accepted and 9 / 10 moments with 3 tickets. In that file the moments' start numbers were spaced 1, 11, 21... instead of 10, 20, 30... so that 9 moments fit before number 90; the checks are the same.
- `apps/web/public/guide.js`: one new entry for the new lock message (the guide test requires every server message to have one).
- The one message that names the allowed numbers changed with the feature: "Each participant gets 1, 2 or 3 tickets."
### Not done (reported)
- The strip of 6 (`generateStrip`, 6-ticket prizes, the `@3`..`@6` keys) and the 7-12 and 24-card sets: NOT planned. The owner decided 3 tickets is the most.
- Phones with an older saved copy of the game script do not know 3 tickets: they fall back to 1 ticket with the default prizes (shown by running the 1.13.0 `validateCfg` on `tickets: 3`). Phones reload on a new version except in the middle of a running game; a 3-ticket game cannot exist before the deploy.
- This audit fix changed no beacon code (only two comments), and `zgame.js` built again with bun 1.3.14 is byte-identical to the committed 1.14.0 file. The generated `zgame.js` was rebuilt with `bun run build:zgame`'s command using bun 1.3.14 (the version CI pins): that build of the 1.13.0 tree is byte-identical to the committed file, so the new file differs only by this change. (bun 1.4.4, on the build machine, renames things differently and the storage-notice test cannot follow its output.) `control.js` and `reportgen.js` were NOT rebuilt: they already differ from a fresh build of 1.13.0 (older builds) and contain no changed code.
### Tests
- New: `packages/beacon/test/tickets-regression.test.ts` (5, 1 and 2 tickets identical to 1.13.0), `tickets-three.test.ts` (beacon, config, property over many seeds, winners against a plain calculation for 12 games, claims, 100 players x 3 tickets), `apps/edge/test/tickets-three.test.ts` (3, server and lock), `apps/web/test/tickets-three-page.test.ts` (1, the phone page shows Ticket A, B and C), `apps/web/test/tickets-three-flow.test.ts` (9: the default setup screens run against the real Worker: 1, 2, 3 offered; 3 saves valid prizes; reopen and save keeps 3, 2 and 1; a late load does not override a choice; 1 and 2 as before; the lock message; the planner; another game on the pack does not offer 3; the texts). Mutation checks on these, each reverted: 3 removed from the game file, from the chips, saved-value load removed (pack and screen), planner reading 3 as 1, break limit and prize counts changed: each fails at least one test. Mutation checks, each reverted: layout of 1 and 2 tickets changed, 3-ticket stride overlapping, 3 tickets keeping the Super Bumper, third ticket ignored, lock removed: each fails the new tests.
### Rollback
Do not choose 3 tickets (nothing is stored for other games), or redeploy 1.13.0. A game already made with 3 tickets would need to be made again.

## 1.13.0 - 2026-11-28
Corporate Housie gap closing, change 1 of the games-gap plan (`marketing-ledger/plans/games-gap/CHANGE-DOCUMENT.md`, H-claimwin, plus the wording half of H-messages). Branch `housie-gaps-1`. Not deployed; needs a different session's audit.
### Added
- **Claim time option** (`claimWindow`, 1 to 10, default 1). **What:** the organizer chooses how many calls after the winning call a claim is still accepted. **Why:** halls in the UK, US and Canada accept a claim until the caller closes the game; with the fixed one-call window a slow phone loses the prize. **Where:** `packages/beacon/src/config.ts` (`claimWindow`, `claimWindowOf`, `MAX_CLAIM_WINDOW`, `validateCfg`), `game.ts` (`settleAll`), `prize-engine.ts` (`claimedGroups`), `phone-runtime.ts` (`claim`, `resultFinal`, late note), `apps/edge/src/worker.ts` (claims route, stored config, info answers), `apps/web/public/zc.js` (new question in step 2), `z.js` (wording). **How:** the constant `CLAIM_WINDOW_CALLS = 1` stays as the default; every place that used it now asks `claimWindowOf(cfg)`. The value is stored in the game's config only when it is above 1, so an older game and a new default game are identical. **Logic:** a claim at call index `i` counts when `i` is the real completion call (unchanged), the pattern is complete on the public numbers (unchanged), two Bogeys still put a ticket out (unchanged), and it reached the store before call `i + claimWindow` started (server clock; the instant it starts is late, as today). The last call of a round still closes one gap after it. **Input:** `claimWindow` integer 1..10 on create/save (`POST /api/z`, the console save), organizer screen "How much time does a guest have to press Claim?" (Right away / 3 / 5 / 10). **Output:** same accepted or refused answer as today; a refused claim says `code: "claim-late"` with the words for the chosen time.
- **Words that follow the setting** (the wording half of H-messages). **What/why:** a game with a longer claim time must not tell guests "before the next number is called", which would be untrue. `claimLateText(window)`, `claimRuleText(ties, window)`, the game log (`claimWindow` field, only when above 1), the e-mail and PDF report rule line, and the ticket page texts say "within N numbers of the winning number" for a longer time; the default words are byte for byte the old ones (tested).
### Checked in code before building (gap is real)
- Claim window was a fixed constant, `config.ts` `CLAIM_WINDOW_CALLS = 1`, used in `game.ts` (settleAll), `prize-engine.ts` (claimedGroups), `phone-runtime.ts` (`claim`, `resultFinal`) and `worker.ts` claims route (`c.idx + 1`). No setting existed.
- H-messages: the checklist said the player-facing text for a late claim and a tie was not found. In code it exists: `CLAIM_LATE_TEXT` (config.ts), `lostClaimLines` (`claim-text.ts`, covers tie "at the same number" and "claim reached the game after number N"), and the late-joiner note (`lateTip`, z.js). So that change is NOT rebuilt; only the wording that would become untrue with the new option was made window-aware.
### Not done (skipped on purpose, reported)
- **3 tickets / strip of 6** (H-tickets). The code shows it is not a small, safe change: `tickets: 1 | 2` is typed in config, game, prize-engine, phone-runtime, the prize keys `@1/@2`, `two_ticket` scope, brand-moment allowances (`maxMidFor`, `brandMomentsFor`), unique tickets and the setup screens. Doing it half-way would risk the live ticket engine, so it needs its own PR with a strip generator and a property test.
### Tests (all run per file, on the tree this commit was made from)
- New: `packages/beacon/test/claim-window-option.test.ts` (8), `apps/edge/test/claim-window-option.test.ts` (2). Mutation checks, each reverted: game.ts window forced to 1 (engine test fails), prize-engine.ts forced to 1 (engine test fails), worker.ts forced to idx+1 (server test fails).
- Still green: `real-housie.test.ts` (9), `claim-window.test.ts` (10), `phone-runtime.test.ts` (52), `wp01-wording.test.ts` (5), `report-email.test.ts` (5).
### Rollback
Do not choose the option (default 1 is the old behaviour), or redeploy 1.12.0. Nothing is stored for default games.

## 1.12.0 - 2026-11-27
Seg 3, Tambola first (owner order 27 Nov 2026, MONEY-LOGIC: product -> console -> Moneypenny Credits -> IT Services -> Razorpay). PR 43, branch `seg3/tambola-pay-via-console`. Not deployed.
### Added
- Console pay step on the bridge: `POST /api/console/payable` (read-only: owner, size, paid) and `POST /api/console/paid` (idempotent by `orderRef`), adapter `payInfo`/`markPaid` in `console-adapter.ts`. Bridge re-vendored from the console repo; migration `0034_game_role.sql` (now also creates `console_paid`, found by the round-2 audit).
- Flag `PAY_VIA_CONSOLE=1`: checkout, proforma, pay-with-credit, credit, verify, test payments and pay links answer 410; `placeOrder` opens no order (fault F2 closed); the old credit and ledger C jobs stop. Razorpay's webhook stays open so an earlier payment is still recorded.
### Rollback
Unset the flag: the old own-payment code, tables and jobs are unchanged and run again. Nothing was deleted.
### Audit
Independent audit of the first head: FAIL (H1 pay-link routes, H2 test allow-list, M1 tests, M4 version). Fixed in this release.

## 1.11.2 - 2026-11-21
Release on top of 1.11.1 (PR #38, same branch, head `0b2155e` before this one). 1.11.0 is the live release (commit `8a4a0bed`, Cloudflare Pages deployment `1366bf89`, rollback `edd21023` = 1.10.2); neither 1.11.1 nor 1.11.2 is deployed. Needs two independent audits on the exact head commit before any deploy. Money flag `PAY_VIA_MONEYPENNY` stays off; no payment code is touched. Payments still go only through IT Services by Rajat Agarwal and Razorpay.
### Why a new version
Both audits of the 1.11.1 head `0b2155e` said `AUDIT: FAIL` (audit 1: one Medium; audit 2: three Medium). The head changes, so the number changes: this is 1.11.2. The earlier writer of PR #38 stopped answering; this is the one writer that finished it. The head had not moved since `0b2155e`.
### Fixed (Medium, from the audits)
- **A1 / audit 1 M1: the owner's personal address was a fixture in 8 places** (`apps/edge/test/owner-test-free.test.ts`, `mail-retry.test.ts`, `mail-fallback.test.ts`, `tools/browser-tests/ui-game.mjs`, `tools/load-tests/ui-game.mjs`, `tools/load-tests/fault/browser/ui-game.mjs`, `tests/e2e/05-visitors-partners.spec.ts` twice). All are now `example.com` fixtures (`tester@example.com`, `owner.real@example.com`; the e2e partner sign-ups no longer write to a real mailbox). The address is not written here on purpose. Test: `release-1-11-2.test.ts` looks at EVERY text file of the repository (tracked and new), not only `docs/`. Old text stays in the history of git; a pull request cannot remove it (that needs the owner's decision about rewriting history).
- **A2 / audit 2 M1: the data-request mail cap was per game only.** `dataRequestMailTurns` (`mail-lanes.ts`, replaces `dataRequestMailTurn`) now counts each request per UTC day four ways: per game (`DATAREQ_MAIL_PER_GAME_DAY`, 10), per requester network (`DATAREQ_MAIL_PER_IP_DAY`, 10; only a short hash is kept), per organizer mailbox over all games (`DATAREQ_MAIL_PER_RECIPIENT_DAY`, 10; the mailbox is the canonical one, see A3) and for the whole site (`DATAREQ_MAIL_PER_DAY`, 30, the owner's side). The organizer's side answers by mailbox, then network, then game; the owner's by site, then network, then game. Up to a cap each request mails as before; the first over the widest cap passed gets ONE digest (no name, ticket, note or request id); the rest are held. So one organizer address gets at most its cap plus one digest a day and the owner at most 30 plus one a day, however many games or networks. Requests are always stored and listed for the owner; an erasure is still done at once. Tests: `rights.test.ts` "1.11.2 (audit M1)" (7), `release-1-11-2.test.ts`.
- **A3 / audit 2 M2: the Help Desk 3-a-day limit per address was dodged with `name+tag@` and dot spellings.** `canonMailbox` (`mail-lanes.ts`): lower case, `+tag` dropped on every domain, dots dropped and `googlemail.com` = `gmail.com` on Gmail only. The per-address counter in `helpdesk.ts` uses it. The exact-address hash `eh` is unchanged because the Organizer's sign-in is matched with it. Tests: `helpdesk.test.ts` (alias spellings, other mailbox not held back, no dot folding for other domains).
- **A4 / audit 2 M3 and audit 1 L2: "We told the organizer" was said when no mail was sent.** `rights.ts` `mailBoth` now answers whether a mail about THIS request reached the mail service. The erasure answer is "Done. Your name and your place were deleted just now." and adds " We sent the organizer a note." only when that is true; the JSON has `organizerTold`. `docs/PRIVACY_AND_LIFECYCLE.md` and the comment at the top of `rights.ts` say the mail is capped. Tests: `rights.test.ts` (at the cap, under the cap, no address on file).
### Fixed (Low, all the cheap ones)
- **L1 (both audits): the counters lost counts under parallel calls.** `countCap` and `anonMailAllowed` now take ONE statement (`INSERT ... RETURNING v`). Before: 14 parallel calls with cap 10 gave no mail and no digest. Test: 14 parallel data requests give 10 send, 1 digest, 3 hold; 60 parallel invitations at cap 30 pass 30; 80 parallel sign-up codes at cap 60 pass 60.
- **Audit 2 L2:** the Help Desk takes its place in the hourly site-wide limit AFTER the busy check. Test in `helpdesk.test.ts`.
- **Audit 2 L3:** the guide text for a paused invitation no longer says "Nothing you did is lost" (no link is made, the helper types it again). `zsw.js` cache `ct-game-v46` to `ct-game-v47` so saved copies get it. Tests in `release-1-11-2.test.ts`.
- **Audit 1 L3:** a test now covers the 48-hour clean-up of the counter rows (also the new ones).
- **Audit 1 L4:** the four role mailboxes on the owner's personal-brand domain in the hand-over transcripts are masked (`x***@`). Test: docs scan.
- **Audit 1 L5:** `apps/web/test/idiotproof-steps-5-6.test.ts` waits for the step dots before the first click (the race seen once under load).
- **Audit 2 L4 (do-not-mail list):** by design (it holds back the draft reminder only); the data-request and invitation paths are now bounded by the caps above instead.
### Not changed on purpose
- The phone number in `index.html`, `wrangler.toml` and a few tests is the business WhatsApp number the site publishes, not a private one.
- Audit 1 L6: the standard file named in this CHANGELOG is not in this repository, so it could not be compared. `OWNER-NOTE.md` is the V2 note and has no 1.11.x text, as for 1.11.0. If the standard asks for a line there, that is a follow-up.
- The caps are a ceiling, not a lock: with many networks and many helper accounts the site-wide caps (30 data-request mails to the owner a day, 30 Help Desk invitations an hour) can still be filled, and then real helpers wait for the hour. Said here on purpose; a bot check (Turnstile) needs the owner's keys.
- Not done (open): Turnstile; `List-Unsubscribe`; owner e-mail for the 80 % and 100 % alerts; a site-wide cap on the sign-in code; a game-level hostile-join test; `tsc` still reports 430 old errors in test files and `tools/` (none in `apps/*/src`, none new).
### Docs
`docs/KNOWLEDGE/11-RELEASE-1.11.2.md`, README index, `05-OPEN-ITEMS.md`, `08-MAIL-DELIVERABILITY.md`, `config/SECRETS_NAMES.md` (three new optional settings), `docs/MAIL-DELIVERABILITY-OWNER-STEPS.md`, `docs/RETENTION.md`, `docs/PRIVACY_AND_LIFECYCLE.md`.
### Checks
- `bun test packages apps tools/control-worker` on the tree this commit was made from: **4438 pass, 1 skip, 0 fail** (4439 tests, 285 files). 1.11.1 had 4414 pass in 284 files: this release adds 24 tests and one test file (`release-1-11-2.test.ts`).
- `bun run typecheck` (`tsc --noEmit`): 430 error lines, the same number the audits found on 1.11.1 and 1.11.0; none is in `apps/*/src`, in `apps/web/public` or in a test file this release adds. They are old and were not fixed here.
- Red without the fix: 13 throwaway mutations, each removing ONE fix (site scope, mailbox scope, network scope, `canonMailbox`, the Help Desk key, the answer text, `countCap`, `anonMailAllowed`, the busy order, an owner fixture put back, the guide text, the cache name, the version). Every one turned at least one new test red; every file was restored afterwards.
- Not run: the ten 250-player games (nothing they cover was changed). Not deployed, not merged.

## 1.11.1 - 2026-11-21
Release on top of the deployed 1.11.0 (commit `8a4a0bed`, Cloudflare Pages deployment `1366bf89`, rollback `edd21023` = 1.10.2). Not deployed. Needs two independent audits on the exact head commit before any deploy. Money flag `PAY_VIA_MONEYPENNY` stays off; no payment code is touched.
### Why a new version
PR #37 got one more commit after the deploy, `9101a27` ("version stays 1.11.0": a test wait in `apps/web/test/pages.test.ts` and one CHANGELOG sentence). The deployed head is `8a4a0be`. The owner's rule is that any change after a deploy is a new version, so that commit, and everything below, ships as 1.11.1. `9101a27` is the base of this branch (PR #37 is open and unmerged, and master does not hold any 1.11.x code, so the branch cannot start from master).
### What `9101a27` added (is not in the live 1.11.0)
- `apps/web/test/pages.test.ts`: the test "Create a new game like this one" waits for the history button before it clicks it (a race seen once under the load of the full suite; it passed alone, 143 of 143).
- `CHANGELOG.md`: two sentences in the 1.11.0 audit-fix list (the guide entry and secrets-list row for the Refer & earn cap message; the `pages.test.ts` race). No product code.
### Fixed: what the second round of audits of 1.11.0 left open
- **M-A (audit 2), data-request mail, per game.** `rights.ts` `mailBoth` mailed the organizer once AND the owner once for EVERY player request. One person holding a game link could take 250 seats and file up to 3 requests per seat: about 1,500 mails from one game, half of the monthly quota, and a flood in two mailboxes. Now `dataRequestMailTurn` (`mail-lanes.ts`) counts the game's requests per UTC day (`DATAREQ_MAIL_PER_GAME_DAY`, default 10, 0 = no cap): up to the cap each request mails as before; the first request over it sends ONE digest to the organizer and ONE to the owner (game name and game id only: no player name, no ticket number, no note, no request id); after that nothing more is mailed for that game that day. The request itself is always stored, still has its answer time, still shows in the owner's list (`GET /api/owner/data-requests`), and an erasure is still carried out at once. One `[mail-alert]` log line (numbers only) when a game passes the cap. Tests: `apps/edge/test/rights.test.ts` (four, "1.11.1 (audit 2, M-A)").
- **M-A (audit 2), Help Desk invitation, site-wide.** Helpers come from the open Refer & earn sign-up and, since 1.11.0, the invitation (it carries a live link) is on the transactional lane. The per-helper (5 an hour) and per-recipient (3 a day) limits stayed, and now there is also `hourlyMailAllowed` (`mail-lanes.ts`) in `helpdesk.ts`: `HD_INVITE_MAIL_PER_HOUR`, default 30 an hour for the whole site, 0 = no cap. Over it: 429 "Many invitations are being sent right now. Please try again in about an hour." (guide entry in `guide.js`); no link row is made and no mail is sent. Tests: `apps/edge/test/helpdesk.test.ts`. The cap is a lock-out lever (30 invitations an hour from many helper accounts closes invitations for that hour); that is the trade-off, said here on purpose.
- **Daily vs monthly (audit 1 Low 1, audit 1 on the final head).** `ORGANIZER_NOTE_BACKUP` and `ORGANIZER_NOTE_LATE` said "has reached its monthly limit", but the status also reads "used up" after a DAILY quota answer or a bulk-lane quota answer (the 30-minute Resend pause). They now say "has reached its sending limit for now": true for both, no provider name, no number. The CRITICAL alert still comes only from a MONTHLY answer. Tests: `apps/edge/test/mail-quota-organizer.test.ts` ("1.11.1").
- **L2 (audit 2), the `releases.json` lines.** Lines of the 1.11.0 entry said "reminders and invitations are bulk mail" (the Help Desk invitation is transactional since the 1.11.0 audit fixes; only the draft reminder is bulk), that an address that bounced or complained "is not mailed again" (true for the draft reminder only), and that "many sign-ups cannot use up the month's mail allowance" (true for one path only). Reworded. The same "reminders and invitations" is gone from `docs/RETENTION.md`, the comments in `mail-lanes.ts` and `pay.ts`, and a test title. Tests: `apps/edge/test/release-1-11-1-docs.test.ts`.
- **L7 (audit 2), personal e-mail addresses in older docs.** Thirteen older files under `docs/` held personal mailbox addresses (the owner's mailboxes, the seller address on receipts and test plus-addresses). They are masked to one letter and `***` (the form the code uses: `j***@example.com`). The seller address on receipts is in `config/company.json` (not committed). No address of the owner is written in this release, in any new doc or in this PR. Test files that use an address as a fixture (`apps/edge/test`, `tools/*`) are not docs and are not changed here. Test: `release-1-11-1-docs.test.ts` fails on any unmasked personal-provider address in `docs/` or a top-level `.md`.
- Docs: `docs/KNOWLEDGE/10-RELEASE-1.11.1.md`, the README index, `05-OPEN-ITEMS.md`, `08-MAIL-DELIVERABILITY.md` (the lane note now names the caps), `config/SECRETS_NAMES.md` (two new optional settings), `docs/RETENTION.md` (the new counter rows).
### Not done (open on purpose)
- Turnstile / bot check; `List-Unsubscribe` on bulk mail; owner e-mail for the 80 % and 100 % alerts (a log line only); the sign-in code has no site-wide cap (it only goes to an address that already has an account, 5 an hour each); the request-publish mail of Help Desk has per-link wait only; a digest per game and hour for the OTHER mails a hostile game can cause; a game-level hostile-join test (audit 2 L9); the console's retry of a refused Host press (audit 2 L5). Test files and `tools/` still use the owner's address as a fixture.
### Checks
See the pull request comment for the exact test, type-check and red-without-fix results.

## 1.11.0 - 2026-11-21
Stacked release on the 1.10.2 branch (PR #36, head `38521ef`): PR #34 (mail lanes, rebased) and PR #35 (Host number fix and the ten 250-player games, rebased) in ONE pull request. Not deployed. Needs two independent audits on the exact head commit before any deploy. The 1.9.2 Resend-then-Cloudflare fallback is already live; it is not changed here. Money flag `PAY_VIA_MONEYPENNY` stays off.
### Fact that shaped this release
- On 21 Nov 2026 Resend answered `429 monthly_quota_exceeded`. Mail must then go by Cloudflare Email (1.9.2), the organizer must be told honestly, and the owner must be warned BEFORE the month runs out (80 %).
### Added (from PR #34, branch `claude/intelligent-mendel-gacbp5`, heads `fe8e358` and `46519b1`; it was "1.9.3" there)
- **Two mail lanes.** Where: `apps/edge/src/mail-lanes.ts`, `apps/edge/src/pay.ts` (`sendMail` option `lane`, `bulkSend`, `drainBulkMail`), `apps/edge/src/worker.ts` (`runTick`). Transactional mail (invoice, payment, receipt, game start, sign-in code, AI and Host links, data requests: everything not marked bulk) is never refused or delayed by anything in the bulk lane. Bulk mail (the draft reminder, anything sent with `{ lane: "bulk" }`; NOT the Help Desk invitation, see "After the first two audits") has its own counter and ramp, makes ONE try at Resend (never the Cloudflare route), and waits in `mail_bulk_queue` (24 hours). Half of the daily limit and of the monthly quota is kept for transactional mail.
- **Warm-up of the young domain.** Day 1 is transactional mail only. Bulk caps by day: 0, 20, 30, 40, 50, 75, 100, 125, 150, 175, 200, 250, 300, 400, then 500. Day 1 = `MAIL_WARMUP_START` or the day the code first handled a mail.
- **Send counter and 80 % alert.** `mail_count` counts mails a provider ACCEPTED per day, lane and provider. At 80 % and at 100 % of `MAIL_MONTHLY_QUOTA` (default 3000, Resend only: Cloudflare mails are not counted against it) ONE log line `[mail-alert] ...` (numbers only) per month. Public `GET /api/status/mail` (trimmed after the audits, see below).
- **Per-mail delivery state.** The Resend mail id is kept in `mail_track`; the signed webhook `POST /api/mail/events` sets delivered, delayed, failed, bounced or complained (a later state is never overwritten by an earlier one).
- **Do-not-mail list.** A Permanent bounce or a complaint (from our own domain only) puts the address (hash and masked form) on `mail_suppress`; the BULK lane skips it (after the audits: only the bulk lane, and the exact address). `GET|POST /api/owner/mail-suppress` (owner only).
- DMARC report intake: in PR #34 this is an owner step, not code (`docs/MAIL-DELIVERABILITY-OWNER-STEPS.md` section 2: add `rua=` to the `_dmarc` record, with Cloudflare DMARC Management or a read mailbox). No report parser was written; this release does not claim one.
- Settings `MAIL_MONTHLY_QUOTA`, `MAIL_DAILY_LIMIT`, `MAIL_WARMUP_START` (optional, `config/SECRETS_NAMES.md`). Migration `0033_mail_lanes.sql` (four new tables, additive). Owner steps (Resend webhook, DMARC `rua=` report intake, Gmail Postmaster Tools, plan upgrade or the Cloudflare route): `docs/MAIL-DELIVERABILITY-OWNER-STEPS.md`.
### Added (new in this release, because of the 21 Nov fact)
- **The provider's own word beats our counter.** Our counter only knows mails sent since this code ran, so on the day it is deployed it can be far below Resend's real number. When Resend answers 429 with a quota name, `noteProviderQuota` (`mail-lanes.ts`, called from `resendSend` in `pay.ts`) writes the CRITICAL alert line at once (once a month) and remembers it for 2 hours (`kv mail_quota_seen`). A plain rate-limit 429 does not.
- **The organizer is told honestly.** `GET /api/status/mail` has `organizer: { degraded: "none" | "backup" | "late", note }`. `backup`: the main service is used up and the Cloudflare route is set, so mail goes by it (a few minutes later, may land in Spam). `late`: used up and no backup route, so mail can be late and is retried every few minutes. The text never names a provider, never gives a number, and says the payment is not affected. The two screens that say "we e-mailed you your invoice" (`site.js` order-done sheet, `paykit.js` payment-done card) show it through `TB.mailNote` (`common.js`); if the status cannot be read they show nothing and are as before.
- Tests: `apps/edge/test/mail-quota-organizer.test.ts` (9; three of them go red when the `noteProviderQuota` call is removed), with `mail-lanes.test.ts` (32) and `mail-webhook.test.ts` (18) from PR #34.
### Fixed (from PR #35, branch `claude/youthful-pasteur-jpgax0`, found by the ten 250-player games)
- **A Host or Organizer could pick which beacon round decides a number (fairness).** Where: `packages/beacon/src/control.ts` (`publishControl`, `STALE_ROUND_REFUSAL`), `apps/edge/src/worker.ts` (control POST passes the store's own round). A signed Next / Resume / Pause was only checked against itself, so a Host who waited could look at the numbers the already-published beacon rounds would give, choose one and sign a press naming that old round (game 4: 32 candidate rounds, 27 different numbers, press accepted). The store now refuses any message whose round has already begun. Trade-off: a press must reach the store within about 3 to 6 seconds of being signed; a slow line may be told "Please press again". Residual risk: the store's clock is trusted for when a press arrived.
- **365 days after a game two small rows were left behind**: the claim-signal counter `cv/<game>` and the "phones listening" counters (`presence`). `apps/edge/src/lifecycle.ts` (`deleteEngagementRows`, hourly sweep). No name or number was in them.
- Ordinal names (21st, 22nd, 23rd): already in 1.10.2 (`packages/shared/src/ordinal.ts`); PR #35's own ordinal edits are NOT applied. Its test `apps/edge/test/ordinal-names.test.ts` is kept as an extra guard (it passes on the 1.10.2 code).
- Tests: `packages/beacon/test/control-freshness.test.ts`, `apps/edge/test/control-freshness.test.ts`, `apps/edge/test/retention-leftovers.test.ts` (each red without its fix).
### Added: ten 250-player games
- `tools/game250/` and `docs/250x10/`: ten complete 250-player games in the local test environment (no network, no payment, no production): scheduled start, Host starts, Host calls every number, Host stalls and the Organizer takes over, ID-only invite with intruders, late joiners who leave and return, pause and resume, every prize type up to the 25th winner, mail fan-out, end of game with report, 24-hour deletion and 365-day retention. `docs/250x10/RESULTS.md` is regenerated from the run on THIS code (`bun run tools/game250/run.ts all`, then `bun run tools/game250/report.ts`).
### After the first two audits (same version 1.11.0, still not deployed; fixes on the same branch)
Audit 1 said FAIL (1 High, 3 Medium); audit 2 said PASS with four Medium. Everything below is on the head commit that follows `ade4f6b`. Needs two new independent audits on that head.
- **HIGH-1, returning visitors (audit 1).** `site.js` called `TB.mailNote` unguarded; the service worker serves `/common.js` stale-while-revalidate, so a returning visitor could hold an OLD `common.js` next to a NEW `site.js` and see a raw error on the payment-done screen, with the key shown and the "Open my console" button dead. Fix: `apps/web/public/site.js` and `paykit.js` call it only when it is a function, inside a `try`; `apps/web/public/zsw.js` cache `ct-game-v45` to **`ct-game-v46`**. It was the only new `TB.*` helper of the release. Test: `apps/web/test/stale-common-js.test.ts` (an old `common.js` without the helper; red without the guard).
- **MEDIUM-1 (both audits), a secret invite in the bulk queue.** The Help Desk invitation (live accept link) was sent `{ secret: true, lane: "bulk" }`, and `bulkSend` ignored `secret`, so address and link waited in `mail_bulk_queue` for 24 h, and day 1 of the warm-up (bulk cap 0) queues every invitation. Fix: the invitation now uses the transactional lane (`apps/edge/src/helpdesk.ts`; its per-helper and per-recipient limits stay); and `bulkSend` (`pay.ts`) never queues a `secret` mail: it is dropped and the mail log says `bulk_secret_dropped <why>`. Tests: `apps/edge/test/helpdesk.test.ts` (end to end, red with the old line), `mail-lanes.test.ts`.
- **MEDIUM-2, the "late" note (audit 1).** It said "your e-mails (invoice, organizer key) can arrive late". A mail that has to wait is retried with the organizer key blanked out, so the key mail never arrives with the key. `ORGANIZER_NOTE_LATE` (`mail-lanes.ts`) now says the invoice e-mail can arrive late, asks the organizer to keep the key shown on the screen, and says a mail that has to wait does not carry the key. Test: `mail-quota-organizer.test.ts`.
- **MEDIUM-3 / audit 2 M2, the do-not-mail list (both audits).** It was checked in every lane, so one "Spam" press or one hard bounce stopped the sign-in code, invoice and key mail for 365 days. Now only the BULK lane reads it (`sendMail` with `lane: "bulk"`, and the bulk queue drain). Invoices, sign-in codes, organizer-key mail, report mail, owner notes and both retry loops ignore it. The list key is the exact address (`suppressKey`, `+tag` kept; capitals and spaces still fold), so a bounce of `john+typo@co.com` does not stop `john@co.com`; `hashMail` (log and provider tracking) is unchanged. The owner list route and the webhook use the same key. Tests: `mail-webhook.test.ts` (rewritten for the new rule), `mail-lanes.test.ts`.
- **Audit 2 M3, the public status address.** `GET /api/status/mail` now returns only `ok`, `level`, `at` and `organizer` (no counters, plan size or route setting), and is read from the database at most once per 30 seconds per worker (`mailStatusCached`). The full numbers moved to `GET /api/owner/mail-status` (owner only). The two screens only needed `organizer.note`. Tests: `mail-lanes.test.ts`.
- **Audit 2 M4, mail anybody can trigger.** New site-wide cap on the Refer & earn code mail (`anonMailAllowed`, `ANON_MAIL_PER_HOUR`, default 60 an hour, 0 = off): the rest of the hour gets "try again in about an hour", and ONE `[mail-alert]` line is written. The sign-in code is not capped by this: it only goes to an address that already has an account. The docs no longer say invoices are "protected": the lane keeps bulk away from invoices, the cap bounds that ONE path (the Refer & earn code); it does not bound every mail path (see 1.11.1 for the data-request and Help Desk invitation paths; the sign-in code is still not capped site-wide), but a CAPTCHA (Turnstile, needs the owner's keys) is NOT done. The message has a guide entry (`apps/web/public/guide.js`) and the setting is listed in `config/SECRETS_NAMES.md`. Test: `apps/edge/test/mail-anon-cap.test.ts`.
- **Small ones.** Audit 1 L1: only a `monthly` quota answer raises the CRITICAL alert and the organizer note (a `daily_quota_exceeded` still stops retries and uses the backup route). Audit 1 L4: a bulk mail dropped after 24 hours writes one `[mail-queue]` line (a count, no address). Audit 1 L5: the rollback target above. Audit 2 L1: see MEDIUM-3 (`+tag`). Audit 2 L3: see MEDIUM-1. Audit 2 L7: the owner's mailbox address was removed from `docs/KNOWLEDGE/05-OPEN-ITEMS.md`.
- **The one failing test of audit 1 (`apps/web/test/zc-default-182.test.ts`).** Passes alone on this branch and on the base `38521ef` (17 of 17, run twice each). This release changes neither `zc.js` nor `z.js` nor the test harness. The test waited for two phrases and then checked ten; under the load of the full suite the other cards came later. It now waits for every card it checks. The same kind of race showed once in `apps/web/test/pages.test.ts` ("Create a new game like this one": it clicked a history button before it was drawn; passes alone, 143 of 143); it now waits for the button too.
- **Not done (open on purpose):** Turnstile on the Refer & earn and sign-in endpoints (needs the owner's keys); `List-Unsubscribe` on bulk mail (audit 2 L8); a game-level hostile-join test (audit 2 L9); owner e-mail for the 80 % and 100 % alerts (audit 2 L4: still a log line, plus the owner status address); a retry of a refused Host press in the console (audit 2 L5: not examined here); audit 1 L2, L3, L6, L7 and audit 2 L2, L6 unchanged (documented in `docs/KNOWLEDGE/05-OPEN-ITEMS.md`).
### Stacking notes
- PR #34 and #35 were cherry-picked (not merged) so no change of 1.9.x or master is dragged in twice. PR #34 applied with conflicts only in `CHANGELOG.md`, `releases.json` and `docs/KNOWLEDGE/README.md` (both sides kept). PR #35: its Host-fairness commit applied clean; its ordinal-and-retention commit conflicted in nine files over the ordinal, so only its retention part was re-applied by hand; its harness commit conflicted only in `CHANGELOG.md`; its generated results were not taken, they are regenerated. The PR #34 release number "1.9.3" is now 1.11.0 everywhere (code comments, docs, tests).
### Known limits (honest)
- The send counter starts at zero on deploy day and counts only mails sent through this site's `sendMail`; mail of other products on the same Resend account is not seen. The provider's quota answer is the safety net.
- A mail Resend takes but never delivers is only seen once the owner sets the Resend webhook (`RESEND_WEBHOOK_SECRET`).
- Rollback: deploy the 1.10.2 head `38521ef` (the version live before this one) so the 1.10.2 fixes are not lost. The four new tables stay and are ignored by the old code. Rolling back to 1.10.1 (`4a18c29`) would also lose the 1.10.2 fixes.

## 1.10.2 - 2026-11-21
Stacked release: PRs #22, #23 and #25 (each had two audit PASS, but on master `d5c9419` / 1.9.2) re-applied on top of 1.10.1 (`4a18c29`, PR #26). Needs its own two audits on the exact head commit before any deploy. Merge order: PR #26, then this branch.
### Fixed
- **Prize names (from PR #22, head `80e725b`)**: one shared ordinal helper (`packages/shared/src/ordinal.ts`): 21st, 22nd, 23rd; 11th, 12th, 13th stay "th". Used by `ticket.ts`, `gamelog.ts`, `lifecycle.ts`, `v2-certs.ts` and the screens `big.js`, `board.js`, `console.js`, `prize-planner.js`, `z.js`, `zc.js`. Tests: `packages/shared/test/ordinal.test.ts`, `apps/edge/test/ordinal-certs.test.ts`.
- **F28 scratch card in the finale (from PR #23, head `08cbfad`)**: the card is revealed before the game ends (auto-mark on); the finale waits for an open card or draw. `packages/engine/src/surprise.ts`, doc `docs/dev/06-BUSINESS-LOGIC.md` (G5a). Tests: `packages/engine/test/surprise.test.ts`.
### Changed
- **The organizer's limited AI key (`cta_`) may make the pay link (from PR #25, head `567ee8b`, owner ruling 20 Nov 2026)**: `POST /api/z/{id}/paylink`. It pays nothing; a person opens the link and pays. A game key (`ctg_`) and a Help Desk helper's key are still refused (403). Money settings are untouched; `PAY_VIA_MONEYPENNY` stays off. Tests: `apps/edge/test/ai-paylink.test.ts` and the updated paylink/helpdesk/param tests.
### Stacking notes (where PRs #22 and #25 overlapped PR #26)
- `apps/web/public/z.js`, `zc.js`, `zsw.js`: #22's ordinal change merged without a text conflict beside #26's ID-invite edits (different lines). `zsw.js` cache name: master v43, #26 and #22 both v44; this release is **`ct-game-v45`** because `z.js` and `zc.js` changed again after the v44 set that is live.
- `apps/edge/src/worker.ts`, `apps/web/public/guide.js`: #25's edits (AI manifest lines, the paylink gate, one guide entry) sit in other regions than #26's join/ID edits; both are kept.
- #23 touches only the engine and one doc: no overlap.

## 1.10.1 - 2026-11-21
### Fixed (audit of PR #26 head 7bad139: audit 1 FAIL, audit 2 PASS)
- **"Paste a list" in the default console was refused by the real Worker** (audit 1, High 1). The paste call carried no Terms consent (K6), so the server answered 400 `consent-required` ("Please tick the box to continue") and no ID was added; the screen has no box to tick. `apps/web/public/pack/zc-flow.js` now sends the same consent as `zc.js` (`CBConsent.payload(null, "K6")`).
- **A pasted list of more than 200 IDs is sent in parts of 200** (audit 1, Medium 2), like `zc.js`. Before, one call over 200 got 413.
- **Found while testing the above: choosing the size did not reach the server until Save and continue.** A new game holds 10 people, so a paste of more than 10 IDs before Save was refused ("This game is for 10 people"). The paste now saves the chosen size first (`audienceSettings`).
- A paste of IDs that are already on the list now says "N were already on your list" instead of only "0 IDs were added".
- `apps/web/public/pack/MANIFEST.json` sha updated for `zc-flow.js`.
### Merged
- master `d5c9419` (1.9.2 mail fallback, PR 32; F38/F39 pause fix, PR 24) merged into the branch (audit 1, Medium 3). `CHANGELOG.md` and `apps/edge/src/releases.json` hold 1.10.1, 1.10.0 (never deployed) and 1.9.2. `zgame.js` is master's bundle with only the invite maximum changed 4 to 10 (hand-patched: bundles do not rebuild byte for byte under this Bun); `zsw.js` cache `ct-game-v44` (master v43).
### Tests (each goes red when its fix is removed)
- `apps/web/test/zc-flow-id-default.test.ts` now calls the REAL `handle` (`apps/edge/src/worker`) for every call the pack makes, not the `with-terms` helper that adds the consent by itself. Without the consent fix 4 of 5 tests fail; with one call instead of parts of 200 the 450-ID test fails; without the size save the 450-ID test fails.
### Known and not changed (unchanged from 1.10.0, owner's choice)
- Audit 2 (second audit of 7bad139) Medium 1 and 2: the wrong-ID guess cap is per network address only, and counts every unlisted ID, so one office on one WiFi can reach 30.
- Audit 2 Low: after a paste the console shows only the first refused row's reason, and the server's `raw` is empty for an ID row (`people.ts:273`), so a refused row is not named. The invite log shows at most 300 waiting and 300 listed rows without a "truncated" note (`people.ts:504-520`).
- `/who` still returns first name and initial for a listed ID in older games.

## 1.10.0 - 2026-11-21
### Added
- **ID-only invite (owner-approved 20 Nov 2026).** Where: `apps/web/public/pack/zc-flow.js` (default console, step 2), `apps/web/public/zc.js` (previous screens), `apps/web/public/z.js` (join page), `apps/edge/src/empid.ts` (one ID rule), `apps/edge/src/people.ts` (list, waiting room, invite log), `apps/edge/src/worker.ts` (join). People are invited with an ID alone; an ID not on the list waits for the Organizer's yes or no. A-1101, A 1101 and A/1101 are one ID. Family number 1 to 10 (default 4).
- **Invite and approval log**: `GET /api/z/{id}/people/log`, ID only (no name, no number). The Organizer and Hosts see every row; a Co-host sees only their own; a guest is refused.
- Console voice: "you", never "I" (`docs/CONSOLE_VOICE.md`, `console-voice.test.ts`).
### Fixed (audit round 1 of PR #26, 21 Nov 2026)
- **The default console now makes an ID game by itself** (audit High 1). It sends `verify: "id"` when it creates the game and again when step 2 is saved (`zc-flow.js`, `audienceSettings`). Before, a game made by the default console was a mobile-number game: "Paste a list" added 0 IDs and a join with an ID was refused. The vendored copy is changed here; the same change must be made in the console repo (`feat/id-invite-pack-2026-11-20`) so the next `vendor-pack` run keeps it.
- **A pasted list that cannot be added says why** instead of "0 IDs were added" (`zc-flow.js`).
- **A person listed before the uniform rule, in ID-and-mobile mode, with a dash in the stored ID (A-1101) still gets in** instead of the waiting room (audit 2, M1): the stored ID is compared in its cleaned form (`worker.ts`, join).
### Tests added (audit Medium 3)
- `apps/web/test/zc-flow-id-default.test.ts`: the default console against the real Worker, no manual PATCH.
- `apps/edge/test/id-invite-audit2.test.ts`: the old-form ID with a dash (audit 2, M1), phone-only join in a list-only game, unlisted ID in an open game, a real guest ticket on the log, Co-host scope, an ID from another game, a declined ID in five spellings and a late yes, forged inputs, another organizer's key and no key.
### Known and not changed
- Audit 1, Medium 2 (an open game in ID mode lets a person who gives only a mobile number in): not changed. It is the older, tested design for outsiders (`verify.test.ts`, `join-matrix`, `join-global` would fail), the new screens never make such a game (they make list-only games, where a phone number alone waits), and the unlisted-ID-waits line now has a test that goes red. Closing the old door is the owner's choice.
- Audit 1, Low (`POST /api/z/{id}/who` still returns first name and last initial for a listed ID): not changed; an older tested feature (`who.test`), the join page no longer calls it, and a new ID game holds no names.
- Audit 2, M2 (IDs can be guessed: only wrong IDs are counted, 30 per network per 10 minutes): not changed. A cap that counts right IDs too would lock out a whole office or hall that sits behind one address; it needs the owner's choice. Recommended before game day.
- Audit 2, M3 (the waiting room holds 500, `WAITING_MAX`): not changed; the same on master; a number the owner must choose.
- Late joiners after the 24-hour erase get a new waiting row with an ID (the same on master).
- A game made before the uniform rule that stored an ID with punctuation is found only if the invitee types the same punctuation (`empid.ts`). Whether any live game holds old-form IDs cannot be read from the cloud: check before deploy.
- `zc-flow.js` no longer bans the word "invit" in its text (the owner's own sentences use it).
- `zc.js` still has 89 first-person strings (allowed by the owner rule: older screens may only improve).
- PR: https://github.com/FChecklist/corporate-tambola/pull/26. Audit: round 1 FAIL (audit 1), fixed here; two PASS audits on the exact commit are needed before deploy. Rollback id: the previous deploy in `docs/DEPLOYS.md`.

## 1.9.2 - 2026-11-20
### Fixed
- **Invoice, receipt and organizer mails fall back to Cloudflare Email when Resend cannot take them.** Where: `apps/edge/src/pay.ts` (`resendSend`, `cloudflareSend`). The live Resend account's MONTHLY quota ran out (mail log: `send_failed 429 monthly_quota_exceeded`), so retrying Resend could not help. Now: Resend first; a quota answer, a busy answer (429) after two more tries, a 5xx or no answer sends the SAME mail once through Cloudflare Email Service (`POST /accounts/<id>/email/sending/send`) with the SAME idempotency key; a plain refusal (4xx) is never repeated or sent a second way; after a quota answer Resend is skipped for 30 minutes. Each provider call has a 4 s time limit. The scheduled retry tries Resend once per tick (the tick is the loop).
### Added
- Mail log outcomes `resend_failed <why>; sent_by_cloudflare` and `send_failed <why>; cloudflare <status> [code<n>]` (provider names and codes only, never text or addresses).
- Settings `CF_EMAIL_TOKEN` and `CF_ACCOUNT_ID` (Pages secrets, both in `config/SECRETS_NAMES.md`). WITHOUT BOTH the behaviour is exactly 1.9.1: the second route is off until the owner sets them.
### Security / privacy
- `mail_event` (hash of the address, subject, outcome) is now deleted after 3 days by the hourly tick and listed in `docs/RETENTION.md` (audit of PR 30, M1).
- Tests: `apps/edge/test/mail-fallback.test.ts` (15 tests; 14 breaks of the code each went red, then restored).
- PR: see the pull request of branch `boss/mail-fallback-cloudflare-1.9.2`. Audit: pending (two audits before deploy). Rollback id: the 1.9.1 deploy `8706cf94-f0ab-4e90-9784-fa06da7e24c4`.

## 1.9.1 - 2026-11-20
### Fixed
- **Payment and invoice e-mails are tried again within minutes.** Where: `apps/edge/src/pay.ts` (`resendSend`, `retryRecentOutbox`), `apps/edge/src/worker.ts` (`runTick`). A busy or briefly-down mail service (429, 5xx, no answer) is tried again at once with one idempotency key; a mail that still fails is tried again by every scheduled tick (waits of 2, 4, 8, 16, 32 minutes, six tries, newest first, three a tick) instead of waiting for the once-a-day job.
### Added
- **A refused mail now says why.** Where: the mail log (`mail_event`, outcome `send_failed <status> <error name>`), read by the owner. Only the provider's error name is kept, never its free text or the address.
- Setting `MAIL_RETRY_MS` (optional, default 800): the wait before the first re-try. Listed in `config/SECRETS_NAMES.md`.
- Root cause analysis of the Rs 1 live payment (3 of its 4 mails refused, no reason kept): `docs/RCA-NO-INVOICE-MAIL-2026-11-20.md`.
- PR: see the pull request of branch `boss/rca-no-invoice-mail-2026-11-20`. Audit: pending (two audits before deploy). Rollback id: the previous deploy in `docs/DEPLOYS.md`.

## Releases up to 1.9.0

Version, date and title. The full lines are in `apps/edge/src/releases.json`.

- 1.9.0 - 2026-10-31 - Prizes for your team in the new organizer screens
- 1.8.5 - 2026-10-30 - One plain form for employee IDs and Email IDs, and the 1.8.4 screens
- 1.8.3 - 2026-10-30 - Optional email ID for open games
- 1.8.2 - 2026-10-30 - The new organizer screens open first
- 1.8.0 - 2026-10-30 - Family Passes, waiting limits and the player screens that go with them
- 1.7.1 - 2026-10-30 - The player screens in two looks
- 1.7.0 - 2026-10-30 - One clean top menu, the new logo and fixes from user feedback
- 1.6.7 - 2026-10-29 - Game names, plain wording
- 1.6.6 - 2026-10-29 - A fresher, friendlier front page
- 1.6.5 - 2026-10-28 - Front page headline in plain English
- 1.6.4 - 2026-10-28 - The game has its own address: housie.corporatetambola.com
- 1.6.3 - 2026-10-28 - Rehearsal guests, listening count, our logo in the PDF, shorter claims
- 1.6.2 - 2026-10-28 - Language dropdown (English for now)
- 1.6.1 - 2026-10-28 - Branded reports and e-mails
- 1.6.0 - 2026-10-28 - Three free rehearsals for every paid game
- 1.5.2 - 2026-10-28 - Phones ask in turns, so a very big game stays smooth
- 1.5.1 - 2026-10-28 - A crowd joining at once is cheaper for the database
- 1.5.0 - 2026-10-28 - Claim buttons, claim timer, fast claim notice
- 1.4.4 - 2026-10-27 - Manual play has no fixed gap
- 1.4.3 - 2026-10-27 - One plain story for everybody
- 1.4.2 - 2026-10-27 - Press Start at any size
- 1.4.1 - 2026-10-27 - Game-day clarity
- 1.4.0 - 2026-10-27 - Four game modes
- 1.3.8 - 2026-10-27 - The owner can make one game free
- 1.3.7 - 2026-10-27 - A free pack is used when you press Publish again
- 1.3.6 - 2026-10-27 - One-time Rs 0 prospect links made from the owner console
- 1.3.5 - 2026-10-27 - A demo link now works when you are taken straight back into your game
- 1.3.4 - 2026-10-27 - A private numbers call for the owner console
- 1.3.3 - 2026-10-27 - A join that gets no answer is asked again by itself
- 1.3.2 - 2026-10-27 - A Host's AI work link and an unaccepted Co-host can do less
- 1.3.1 - 2026-10-27 - Unknown country codes are refused with a plain sentence
- 1.3.0 - 2026-10-27 - Simpler organizer console, the organizer has the final say on prizes, and safety fixes
- 1.2.1 - 2026-10-27 - Join and organizer fixes found by the 10,000-case scenario tests
- 1.2.0 - 2026-10-26 - Idiot-proof console and players, beacon relay, demo link hold
- 1.1.8 - 2026-10-26 - Demo pass links
- 1.1.7 - 2026-10-26 - Console: busy Save, waiting list, no links on drafts
- 1.1.6 - 2026-10-26 - Logo upload hotfix, delete a draft
- 1.1.5 - 2026-10-26 - Step 4 never blocks a person
- 1.1.4 - 2026-10-26 - Sign-in tries, big-game claims, waiting-room words
- 1.1.3 - 2026-10-26 - Review fixes: Host AI key, cash edit, people list
- 1.1.2 - 2026-10-26 - Employees-only and ID check kept on re-save
- 1.1.1 - 2026-10-26 - Second browser and kept typing
- 1.1.0 - 2026-10-26 - Game day line, owner-only version history
- 1.0.0 - 2026-10-26 - First market-ready release
- 0.9.0 - 2026-10-26 - Manual games in every browser
- 0.8.0 - 2026-10-25 - Six-sigma test programme fixes
- 0.7.0 - 2026-10-23 - Verify and employee-ID release
- 0.6.0 - 2026-10-21 - Guided errors
- 0.5.0 - 2026-10-10 - Payment testing and Corporate Games bar
- 0.4.0 - 2026-10-08 - Simpler step 2 and people lists
- 0.3.0 - 2026-10-06 - Data deletion and brand moments
- 0.2.0 - 2026-10-05 - AI work link and privacy links
- 0.1.0 - 2026-10-01 - First build
