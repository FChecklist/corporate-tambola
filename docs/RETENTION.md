# What we keep, and for how long

Everything is kept in one Cloudflare D1 database (table `kv` holds small keyed records). The daily housekeeping (`purgeOld`, run from the first organizer request each UTC day) and the scheduled tick (`lifecycleTick`, every 5 minutes) enforce this schedule; the tick also clears the mail log every hour and retries unsent mail once a day. Tests: `apps/edge/test/retention.test.ts`, `apps/edge/test/privacy.test.ts`.

## The 24-hour promise and a late scheduler (decision of 2026-10-19)

The promise to players is "deleted within 24 hours of the game ending". Two facts decide how it is kept:

1. GitHub's free scheduler (the `game-ticks` workflow in the separate scheduler repository) runs the tick about every 2 hours, not every 5 minutes, and GitHub may skip a run. The Cloudflare cron worker (`apps/cron`) would run it every minute, but deploying it needs a Workers API token (owner-only, see `docs/GO_TO_MARKET.md`).
2. So the deletion time is chosen so that a tick up to 3 hours late still keeps the promise: **`PURGE_AFTER_MS` = 20 hours** (was 23) and **`REPORT_LINK_MS` = 19 hours** (was 22; the report link must close before the data goes). 20 + 3 = 23 hours, an hour inside the promise.
3. A **lazy tick** (`lazyTick` in `apps/edge/src/worker.ts`): any `/api` request that reaches the Worker also starts the same housekeeping as `POST /api/lifecycle/tick` (`runTick`) when the last tick (`kv tick_last_ms`) is older than 5 minutes. It runs through `waitUntil`, so it never delays or breaks the answer; it is single-flight (one flag per Worker instance, and one row claimed in D1 across instances); it looks at the clock at most once a minute per instance; and it does nothing when no `waitUntil` exists. With any traffic at all the real delay is minutes, not hours. The health read (`GET /api/status/health`) turns `ok:false` when a game's players are still stored 23 hours after its end (`OVERDUE_GRACE_MS` = 3 hours after the 20-hour deletion).

Tests: `apps/edge/test/param-life.test.ts` (timing rows from 1 hour to 23 hours 59 minutes after the end, the lazy tick, idempotency). Wording: the public pages keep saying "within 24 hours" (true with either clock); the pages that state the exact time for a game that never started say "20 hours".

| Data | Where | Kept | Then |
|---|---|---|---|
| Participant name and mobile number (sealed), seat, invitation record, tickets, votes, claims, working copies of the report | `participant`, `seat`, `claim`, `settled`, `rvote`, `rcand`, `overvote`, `kv seats-base/ rpt*` | 20 hours after the game ends (the promise to players is 24) | Deleted (`erasePersonal`). |
| A player's request to see, correct or delete their data (card id, kind, short note, times: no name, no number) | `data_request` | 20 hours after the game ends, with the participants | Deleted (`erasePersonal`); again with the game at 365 days |
| Winners record (seat, prize, round, time) | `winner` | 365 days after the game ends | Deleted with the engagement |
| Winner's prize hand-over details (name and number as confirmed, change trail, given date), sealed | `prize` | 365 days | Deleted with the engagement |
| Engagement, its settings, the end-of-game clock | `engagement`, `life`, `ctl_request`, `kv control/ contact/ pub/ ann/` | Until 00:00 IST at the end of day 365 after the game ended. An unpublished draft: 30 days | Deleted (`eraseEverything`) |
| Organizer account: sign-in keys, e-mail hash, sealed e-mail for our mails, sealed lasting AI key, terms version accepted | `organizer_key`, `organizer_email`, `kv orgmail/ aikey/`, `organizer_terms` | While the account exists | Deleted by "Close my organizer account" in the console (with every engagement and the AI audit trail) |
| E-mailed 24-hour AI keys | `organizer_key` (expires_ms) | Expire after 24 hours; row deleted 7 days later | Deleted by the sweep |
| Retired (revoked) keys | `organizer_key` | 90 days | Deleted by the sweep |
| Sign-in codes and one-click sign-in tokens (hash only) | `login_code` | 10 minutes; row deleted 1 day after it expires | Deleted by the sweep |
| Partner sign-up codes and e-mail deletion confirmation codes (hash only) | `kv penr/ delreq/` | 10 minutes (deletion codes 30 minutes); row deleted after 1 day | Deleted by the sweep |
| Report-link salt | `kv rptsalt/` | Until the engagement is deleted | Deleted with it |
| Network-address hashes for daily limits (sign-up count, bad sign-in tries, partner limits) | `kv start/ linkfail/ plim/ jlim/ jbm/` (join limits) | 2 days | Deleted by the sweep |
| "New place" records for AI keys (country, network prefix, program family) and the alert clock | `kv seen/ alert/` | At most 365 days after last seen, also while the key is live | Deleted by the sweep when older than 365 days, or when the key is retired or expired |
| AI audit trail (time, key id, call, status, network address, program, country) | `ai_audit` | 365 days | Deleted |
| Mail outbox (recipient address and subject) | `outbox` | 3 days. A mail that was sent keeps no body. An unsent mail without a key keeps its body until the daily retry | Deleted every hour by the tick (`purgeOutbox`), not only on an organizer's first request of the day |
| The mail service's report on a mail (delivered, bounced, complained, delayed, failed): masked address (j***@example.com), hash, subject, kind. One row per report | `mail_bounce` | 90 days | Deleted by the hourly tick (`adminTick`) |
| Mail send counter (a number per day, lane and provider: no address, no text) | `mail_count` | 100 days | Deleted by the hourly tick (`adminTick` -> `lanesTick`) |
| What the mail service reports for each mail: its mail id, hash of the recipient address, subject, lane, state (sent, delayed, delivered, failed, bounced, complained) | `mail_track` | 3 days | Deleted by the hourly tick |
| Do-not-mail list: hash of the address (not the address), its masked form (j***@example.com), the reason (hard bounce, complaint, owner) and the date. Stops further BULK mail (today only the draft reminder) to a bad or complaining address; invoices and sign-in codes are never held back by it | `mail_suppress` | 365 days; the owner can take an address off at once (`POST /api/owner/mail-suppress`) | Deleted by the hourly tick |
| Bulk mail waiting for its turn (recipient address, subject, body; never a mail that carries a link or key: those are not queued) | `mail_bulk_queue` | 24 hours | Sent or dropped by the tick; anything older than 24 hours is deleted by the hourly tick |
| Site-wide count of Refer & earn code mails sent in an hour (a number per hour; no address, no name) | `kv` key `anonmail/<hour>` | 48 hours | Deleted by the hourly tick |
| Counters that cap mail (1.11.1, widened in 1.11.2): Help Desk invitation mails per hour, and player data-request mails per game, per requester network, per organizer mailbox and for the whole site, each per day (a number only; the game id is in the game key; the network and the mailbox are only a short hash; no address, no name) | `kv` keys `mailcap/<hour or day>/hdinvite`, `mailcap/<day>/datareq/<game>`, `mailcap/<day>/datareq-ip/<hash>`, `mailcap/<day>/datareq-rcpt/<hash>` and `mailcap/<day>/datareq-all` | 48 hours | Deleted by the hourly tick |
| Mail send log (hash of the recipient address, subject, outcome such as `send_failed 429 monthly_quota_exceeded` or `resend_failed ...; sent_by_cloudflare`) | `mail_event` | 3 days | Deleted by the hourly tick (`adminTick`) |
| Security record of an anonymous visitor (a refused or failed request with no game and no organizer: wrong key, failed payment). The network address is cut to a /24 (IPv4) or /48 (IPv6) before it is sealed | `audit_log` chain `anon`, `audit_pii` | 90 days | Deleted by the daily sweep (`sweepAudit`) |
| Visits to the public pages (source, landing page, device, language, country and city, sections seen with time, choices made, exit page and section, first-party visitor id, shortened network address, keyed hash of the address, funnel step, organizer id once an account is made; never names or mobile numbers) | `visit_session`, `visit_event` | 365 days after the visit began | Rolled into anonymous per-day totals (`visit_agg`, kept), then deleted by the lifecycle tick. With Global Privacy Control or Do Not Track only the totals are kept |
| Daily write counters | `usage` | 90 days | Deleted by the sweep |
| Per-network write counters (kv `wlim/`: one row per route and day, keyed hash of the network address with the visit key, not the address itself) | `kv` | 2 days | Deleted by the sweep (its own pass, so older prefixes cannot starve it) |
| Payments, invoices, entitlements (billing data; the public sentence is "We keep billing data for audit and tax reasons.") | `payment`, `invoice`, `entitlement` | Kept | No erase or retention path deletes them (TEST-mode clean-up only removes test payments) |
| Organizer's invoice details (name, e-mail, mobile) and who paid (name, organisation, e-mail, mobile, country, GSTIN) | `legal_party` (a copy per paid game, written at payment and again just before the game is deleted), and the payment and invoice rows | Kept | No erase or retention path deletes them |
| Partner account (name, random code, hashes of phone and e-mail, key hash) and commissions | `partner`, `commission` | While the partner is active; commissions as accounting records | Partner row deleted by "Close my partner account"; commission rows stay without any link to a person |
| Ideas from organizers' AI assistants (no names or numbers) | `suggestion`, `suggestion_vote` | Until we remove them | Not deleted by code |

## Open (decisions, not code)

* Partner commission records (kept as accounting records). Payments, invoices, organizer invoice details and payer details are billing data and are kept.
* Whether the one-year log rule in DPDP Rule 6(1)(e) reaches any of the above. A lawyer must decide.

## Error reports (added 2026-10-20)

Error reports hold no names, phone numbers, e-mail addresses, typed text, keys, tokens or visitor addresses (they are cleaned on the device and again on the server; `apps/web/test/blackbox.test.ts`). They are kept until the error is fixed, then 90 days after it was last seen; up to four full reports per error are kept for 90 days. A report waiting on a phone while it is offline is the only thing stored on the device (key `ctz-bbq`), removed as soon as it is sent.
