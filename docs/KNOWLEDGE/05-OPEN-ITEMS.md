# Open items

## Decided: winner data (K4), 14 Nov 2026
**Owner ruling, 14 Nov 2026 (K4, CLOSED):** a winner's name, mobile, e-mail (if available), game id and ticket number are KEPT 365 days; this is already written in the Terms and Conditions. The 24-hour limit applies only to the game key's access after a game ends, not to winners' data. V2 does not use that kept copy and does not change it.

## Wording to review against that ruling (nothing changed yet; a change needs the owner's go and a new audit round)
These V2 lines say a name is "deleted within 24 hours after the game". They describe the game's own people list (cleared about 20 hours after the game), which is true, but a reader may take them to cover winners' data:

| File | Line | Kind |
|---|---|---|
| `apps/edge/src/v2-certs.ts` | 78 | customer-visible note on the certificates list: "...it is deleted within 24 hours after the game" |
| `apps/edge/src/v2-export.ts` | 58 | customer-visible note in the download: "The names and numbers of this game's players were deleted (within 24 hours after the game, as promised)" |
| `apps/web/public/v2.js` | 72 | customer-visible panel text: "Players' names are included only while the game still holds them (they are deleted within 24 hours after the game)" |
| `apps/edge/src/v2-certs.ts` | 2 | code comment ("before the 24-hour deletion") |
| `apps/edge/src/v2-export.ts` | 2, 3 | code comment ("The 24-hour promise is kept ...") |
| `docs/V2_OWNER_NOTE.md`, `docs/V2_CHANGE_PLAN.md` | items 4, 42, 54 | documents (item 4 reworded 14 Nov) |

Older text on the live version that also says guests' data is deleted within 24 hours (for example the lines in `apps/edge/src/lifecycle.ts`, `apps/web/public/play.js`, `z.js`, `zc.js`, `consent.js`) is not V2 and was not touched.

## Two problems on the live version, found on the way (not V2, unchanged)
1. A Host's AI work link is given the report link, which opens names and mobiles.
2. `POST /api/helpdesk/approve/start` is public and, with an approval token, returns a 30-minute account key.

## Also decided
- 14 Nov 2026: the owner keeps `override` on the Host key without personal data.

## Small leftovers the last audit noted (disclosed, not blocking)
An expired Host key without personal data still opens the static Host manual page (no game data); a person's game key cannot list certificates after the end; the export blanks names beyond 3,000 without a flag; support limits are per account; the 5-key game limit counts expired but unswitched keys; two approvals of one hand-over at the same moment could make two keys; rejection reasons are readable by anyone holding a ticket number; Hindi covers the core phrases only. More in [OWNER-NOTE.md](OWNER-NOTE.md).

## Mail lanes (1.11.0, 21 Nov 2026): what is open
1. Owner steps in `docs/MAIL-DELIVERABILITY-OWNER-STEPS.md`: Resend webhook and its secret, DMARC `rua=`, Gmail Postmaster Tools, plan upgrade or the Cloudflare route. Until the webhook is set, no delivery state arrives and no address is ever put on the do-not-mail list by a bounce.
2. Migration `0033_mail_lanes.sql` must be applied before the deploy.
3. Marketing mail sent by OTHER products from the same Resend account or the Cloudflare account is not counted here; the lanes protect only mail sent through this site's `sendMail`.
4. The monthly count follows the calendar month (UTC); the provider's own month may start on another day.
5. Audit fixes, same release (see `09-RELEASE-1.11.0.md`, "After the first two audits"): still open by choice: a bot check (Turnstile, needs the owner's keys) on the Refer & earn code and the sign-in code; a `List-Unsubscribe` header on bulk mail; a game-level hostile-join test (audit 2, L9); an owner e-mail for the 80 % and 100 % alerts (today a log line only); the console's automatic one retry of a refused Host press (audit 2, L5, not checked in this pass).

## Open since 20 Nov 2026 (RCA of the Rs 1 live payment, `docs/RCA-NO-INVOICE-MAIL-2026-11-20.md`)
1. Mail refusals: after the 1.9.1 deploy, read `mail_event` rows `send_failed <status> <error name>` to learn why the mail service refused three of the four mails of that payment (shared Resend account: rate limit or quota is the leading, unproven, cause).
2. No Razorpay webhook has reached the game or IT Services since 21 Oct / 15 Oct 2026: check the webhook URL and secret in the Razorpay dashboard (owner step).
3. The invoice mail accepted for the owner's own mailbox at 13:28 UTC on 20 Nov was not found in Inbox or Trash: the owner checks Spam.

## Release 1.11.0 (21 Nov 2026): what is open
See `09-RELEASE-1.11.0.md`, section Open: migration 0033 before deploy, the Cloudflare route secrets, the Resend webhook and DMARC `rua=`, the real `MAIL_MONTHLY_QUOTA`, and two audits on the exact head commit.

## Release 1.11.1 (21 Nov 2026): what is open
See `10-RELEASE-1.11.1.md`, section Open: two audits on the exact head commit, then a deploy. Still open by choice: a bot check (Turnstile) on the Refer & earn code and the sign-in code; the sign-in code has no site-wide cap; owner e-mail for the 80 % and 100 % alerts; `List-Unsubscribe` on bulk mail; a game-level hostile-join test; (the test files and `tools/` that used the owner's address as a fixture were cleaned in 1.11.2).

## Release 1.11.2 (21 Nov 2026): what is open
See `11-RELEASE-1.11.2.md`, section Open: two audits on the exact head commit, then a deploy. The caps are a ceiling, not a lock: with many networks and many helper accounts the site-wide caps (30 data-request mails to the owner a day, 30 Help Desk invitations an hour) can still be filled, and then real helpers wait. The owner's old address is still in the history of git (a pull request cannot remove it). Still open by choice: Turnstile, `List-Unsubscribe`, owner e-mail for the 80 % and 100 % alerts, a site-wide cap on the sign-in code.

## Release 1.17.18 (23 Dec 2026): no confirmation tick boxes; what is open (owner questions)
Owner decision A of 23 Dec 2026: the confirmation boxes became a plain line and, where needed, one Continue button (see CHANGELOG 1.17.18). Not deployed. Open for the owner, each with option A (recommended) and B:
1. Choice boxes (pick people, pick prizes, Prize given, guests for a rehearsal, bring the people list, hide names from an AI helper, link shared): A keep them as they are (they choose data, they do not confirm anything); B replace each with a toggle button.
2. The consent sentences the server keeps as proof (K1, K2, K4, K5, K6; never shown on screen) still say "I agree" / "I confirm": A keep them until a legal review, because changing them changes what is recorded; B reword them to "you" with a new consent version, and keep the old version accepted for open pages.
3. The server's answer to an out-of-date consent note still says "Please tick the box to continue.": A change it to "This page is out of date. Please reload it and try again." in a server change with its own tests; B keep it (it shows only on an old page).

## Release 1.17.19 (23 Dec 2026): tick wording follow-up; what is open
Owner answer A of 23 Dec 2026 on question 3 above: done in 1.17.19 (consent.ts). Choice boxes (question 1) and the recorded sentences (question 2) stay, as does the Help Desk "By tapping Allow you agree" line. Not deployed. Open for the owner:
1. The Co-host role gate in apps/edge/src/worker.ts (a Co-host who has not taken the role yet) still answers "Please tick the box to continue.": A replace it with owner-approved words (draft in the pull request); B keep it.
2. Texts about the old "Only your employees" box in zc.js (never drawn: the setting comes from "Who is this game for?") still say "Tick this" / "leave it unticked": A remove those unused texts in a later clean-up; B reword them.

## Release 1.17.20 (23 Dec 2026): one refund sentence, game link; what is open
Owner answers A of 23 Dec 2026 on the two open items of 1.17.19: both done in 1.17.20 (the Co-host gate says "Please open your Co-host link and press Continue to take the role first."; the never-shown staff-only texts are gone). The refund sentence of D-06 is on every page, mail and AI text. Not deployed. Open for the owner (each with A, recommended, and B in the pull request): the legal links to home /terms (wait for work order WO-06), the second paragraph of Terms 2.3 ("Moneypenny Credits ... with the Organizer"), the rebuilt brochure and organizer manual PDFs, the full "guest" to "participant" wording pass, the footer mobile (D-16) and the "Who can play" ID-only line (D-25).

## Release 1.17.21 (24 Dec 2026): privacy and retention (WO-11); what is open
Owner answers A on D-02, D-09, D-15 and D-25: ID only for new games, an ID-only prize record in ID games, and the organizer's prize change in the winners record are done in 1.17.21. Not deployed. Open for the owner (drafts in the pull request):
1. The report e-mail (lifecycle.ts `bodyFor`, report-email.ts) still promises "the name and mobile number each winner confirmed" and says "You cannot choose or change a winner": A approve the drafted sentences; B keep them.
2. The V2 notes (v2-certs.ts, v2-export.ts, v2.js) still say names are "deleted within 24 hours" in a way that can be read as covering winners (REG-S0318): A approve the drafted sentences; B keep them.
3. The report timing promise "about 3 minutes" / "A few minutes after the game" (ai-functions.ts, zc.js) against the real timing (REG-S1256): A approve the drafted sentence; B keep it.
4. The mobile, either and both join modes stay as organizer choices: A remove them in a later release so no game can ask for a mobile number (D-25); B keep them as explicit choices.

## Release 1.17.22 (24 Dec 2026): console bridge build 3 (WO-29); what is open
Owner answer A on D-23: the console's bridge build 3 (console commit 756266133e) is copied in with no local edit; the game's delete step calls eraseRoles; payFlag reads the one PAY_VIA_CONSOLE reader. Not deployed. Open for the owner:
1. The invitation numbers (5 live Hosts and 5 live Co-hosts per game, 20 per game, 30 per organizer per day, 3 per mailbox per day) are the console's DRAFT: A approve them in the console (one place for all games); B give other numbers for Housie through the bridge's inviteLimits.
2. The Host and Co-host invitation rows (sealed e-mail) go with the game at 365 days, like the organizer's details: A keep that (the D-15 table); B delete them 24 hours after the end, with the participants' data.

## Release 1.17.23 (24 Dec 2026): tied winners (WO-25); what is open

- Open: the harness tie check (p100/run.ts) must assert the "next" rule and fail the job when red.
- Open: the console prize planner and the Classic set still save "share"; the owner decides whether they change.
- Extra claims are rows "<house>~<call>" in the claim table; strip from "~" when reading a house. A third different call for one slot is not kept, so two wrong claims first still block the right one (only the ticket's own phone can send them).
