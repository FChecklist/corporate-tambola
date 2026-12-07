# Tambola V2: the knowledge in one place

Branch `tambola-v2`, built from the live version **c6897f2**. Written 14 Nov 2026. **Nothing here is deployed.** The pull request is for reading and keeping the knowledge safe; it is not to be merged until the owner decides, and merging is not a deploy.

## In plain English

Tambola V2 adds twelve things the owner asked for on 13 Nov 2026, and leaves the rules of play exactly as they were. Organizers can make a key that works for ONE game and stops a day after it ends, and can download their game's data. They get receipts, certificates for winners, and a support ticket. Hosts can be given a key without any personal details, can approve or reject a claim with a short reason, and can step down or hand over. Players choose a language for their own screen, and can join with just an ID. Calls made by an AI are named in the game's trail. Every change was tested, and nine rounds of independent checking by people who had not built it found and closed a series of key-and-permission problems. The last two rounds, in a row, found nothing that should stop a deploy.

One question was the owner's and is now decided (14 Nov 2026): a winner's name, mobile, e-mail (if available), game id and ticket number are kept 365 days, as the Terms and Conditions already say; the 24-hour limit applies only to the game key's access after a game ends. V2 does not use that kept copy and does not change it. A few V2 wording lines still need review against this ruling (see 05-OPEN-ITEMS.md).

## The pages

| Page | What it answers |
|---|---|
| [01-WHAT-AND-WHY.md](01-WHAT-AND-WHY.md) | The twelve owner decisions (with dates), what each became, and the item not built |
| [02-WHERE.md](02-WHERE.md) | Files, routes, tables, and the key-and-route table |
| [03-HOW.md](03-HOW.md) | How it was built and tested, how the nine audit rounds worked, how to run the full suite one file at a time, how to roll back |
| [04-RESULTS.md](04-RESULTS.md) | Test counts, and the comparison with the live version |
| [05-OPEN-ITEMS.md](05-OPEN-ITEMS.md) | What is still open: the winner-data question, two older problems on the live version, and small leftovers |
| [06-DEPLOY-AND-ROLLBACK.md](06-DEPLOY-AND-ROLLBACK.md) | The deploy plan and rollback steps as written (not run) |
| [07-ID-INVITE.md](07-ID-INVITE.md) | ID-only invite (1.10.0): the one ID rule, join, waiting room, log, where the tests are, what is open |
| [08-MAIL-DELIVERABILITY.md](08-MAIL-DELIVERABILITY.md) | Mail lanes (transactional never held up by bulk), the warm-up of the young domain, the send counter and 80 % alert, delivery reports per mail, the do-not-mail list (release 1.11.0, not part of V2) |
| [09-RELEASE-1.11.0.md](09-RELEASE-1.11.0.md) | Release 1.11.0: the 21 Nov Resend quota fact (backup route, honest note to the organizer, 80 % warning), mail lanes, the Host number fix, the ten 250-player games, what is open |
| [10-RELEASE-1.11.1.md](10-RELEASE-1.11.1.md) | Release 1.11.1: the leftovers of the 1.11.0 audits (caps on data-request mail and Help Desk invitation mail, neutral wording of the mail note, true release lines, masked addresses), and why it is a new version |
| [11-RELEASE-1.11.2.md](11-RELEASE-1.11.2.md) | Release 1.11.2: the two audits of 1.11.1 (data-request mail capped for the whole site and per address, Help Desk limit counts the mailbox, a true answer to a player, the owner address out of the tests) |
| [12-RELEASE-1.12.0.md](12-RELEASE-1.12.0.md) | Release 1.12.0: payments through the console only (PAY_VIA_CONSOLE, payable/paid, rollback = flag off) |
| [13-RELEASE-1.13.0.md](13-RELEASE-1.13.0.md) | Release 1.13.0: claim time option (1 to 10 numbers), default unchanged |
| [14-RELEASE-1.14.0.md](14-RELEASE-1.14.0.md) | Release 1.14.0: 3 tickets per person, the most (no strip of 6), 1 and 2 tickets unchanged |
| [15-RELEASE-1.15.0.md](15-RELEASE-1.15.0.md) | Release 1.15.0: Housie for companies in India (words, rupees; dollars stay because checkout bills them abroad), no reset of a 3-ticket game, AI offers 1, 2 or 3 |
| [16-RELEASE-1.16.0.md](16-RELEASE-1.16.0.md) | Release 1.16.0: Housie through the console (free path; payment unchanged) |
| [16-RELEASE-1.16.1.md](16-RELEASE-1.16.1.md) | Release 1.16.1: the games strip sends Bingo and Lucky Draw through the console |
| [17-RELEASE-1.17.0.md](17-RELEASE-1.17.0.md) | Release 1.17.0: Housie follows the Corporate Games standard (name, one free line, plain words, three games, three cups) |
| [18-RELEASE-1.17.2.md](18-RELEASE-1.17.2.md) | Release 1.17.2: fixes from the owner's live four-mode test (brand colours, dashboard after Publish, adding 100 IDs, the claim signal never a 500, the second Super Bumper rule) |
| [19-RELEASE-1.17.3.md](19-RELEASE-1.17.3.md) | Release 1.17.3: the claim pause is switched on; the big screen, board, console and game log show the phones' numbers after a hold; what was tested about false claims |
| [20-RELEASE-1.17.4.md](20-RELEASE-1.17.4.md) | Release 1.17.4: online occasions (nothing picked for a new game) and a Completed / Please recheck mark beside every organizer question; owner ruling 5 Dec 2026: payment SOP (console -> Moneypenny -> IT Services -> Razorpay) and refund as Moneypenny Credits |
| [22-RELEASE-1.17.6.md](22-RELEASE-1.17.6.md) | Release 1.17.6: audit Lows H175-L1/L2 (no Razorpay in CSP, Trust page names the console, fail-closed pay-mode locks) |
| [23-RELEASE-1.17.7.md](23-RELEASE-1.17.7.md) | Release 1.17.7: prices by IP (INR / US$) with a switch, console link carries the currency, one PAY_VIA_CONSOLE reader, CSP nonce for the Cloudflare script. |
| [25-RELEASE-1.17.9.md](25-RELEASE-1.17.9.md) | Release 1.17.9: simpler organizer create page (options hidden, defaults unchanged), Classic prize card, three brand-moment rows; Moneypenny Credits wording (R41) |
| [26-RELEASE-1.17.10.md](26-RELEASE-1.17.10.md) | Release 1.17.10: the 3-ticket pill hidden in the new flow (docs-only entry added 7 Dec 2026) |
| [27-RELEASE-1.17.11.md](27-RELEASE-1.17.11.md) | Release 1.17.11: UAT bug-fix batch (docs-only entry added 7 Dec 2026) |
| [24-RELEASE-1.17.8.md](24-RELEASE-1.17.8.md) | Release 1.17.8: console tab shows and prefills only the verified e-mail; whoami never returns a game contact e-mail |
| [21-RELEASE-1.17.5.md](21-RELEASE-1.17.5.md) | Release 1.17.5: every game only through the console (main button to the console, no own checkout script, own-order routes refuse with PAY_VIA_CONSOLE=1) |
| [OWNER-NOTE.md](OWNER-NOTE.md) | The note written for the owner, in plain words |
| [HANDOVER.md](HANDOVER.md) | The builder's hand-over note |

Other documents in `docs/`: `V2_CHANGE_PLAN.md` (the plan and "As built"), `V2_ROUTE_TABLE.md` (every route that takes a key), `PROGRESS-V2.md`, `AUDIT-V2-ROUND-1.md` to `AUDIT-V2-ROUND-9.md`.

This is a public repository: no keys, tokens, personal addresses, phone numbers or prices are in these pages. Test data in the tests are made-up values.
