# Secrets and settings of Corporate Tambola (names only)

This file lists the NAME of every secret and setting that the website's Worker (`apps/edge`), the Pages functions (`pages/functions`) and the scheduled job (`apps/cron`) read, what each is for, and where it is set. **It never holds a value.** `apps/edge/test/secrets-list.test.ts` fails when the code reads a name that is not listed here, when a listed name is no longer read anywhere, and when a row looks like it holds a value.

Where things are set:

* **Pages secret**: Cloudflare dashboard, Workers & Pages, corporate-tambola, Settings, Variables and Secrets (or `wrangler pages secret put NAME --project-name corporate-tambola`). Never in git. The owner's own copy of the values is the git-ignored `config/live-secrets.txt`.
* **wrangler var**: written in `pages/wrangler.toml` under `[vars]` (not secret, public in git).
* **Binding**: a Cloudflare resource attached in `pages/wrangler.toml`.
* **Cron secret**: set on the scheduled job with `wrangler secret put CRON_KEY` (folder `apps/cron`).

| Name | What it is for | Where it is set | Kind |
|---|---|---|---|
| `DB` | The D1 database (all game, organizer and payment records) | Binding in `pages/wrangler.toml` | binding |
| `DATA_KEY` | Seals names and mobile numbers at rest (AES-256-GCM); never stored in the database | Pages secret | secret |
| `PHONE_SALT` | Salt for the one-way hash of mobile numbers | Pages secret | secret |
| `ORGANIZER_SECRET` | The platform (owner) key: opens every `/api/owner/*` address and the owner's tools | Pages secret | secret |
| `RUNNER_KEY` | A long secret the owner's test programs send as the X-Runner-Key header: only with it are the test sign-in, the free owner-test packs and the SMK10M- join-guard bypass honoured | Pages secret | secret |
| `CRON_KEY` | The scheduled job's own key: it can call only `/api/lifecycle/tick` | Pages secret and Cron secret (same value) | secret |
| `INBOUND_SECRET` | Shared secret of the mail service's inbound webhook (e-mail to us asking for a deletion) | Pages secret | secret |
| `VISIT_KEY` | Key that hashes network addresses for first-party public-page visit counts | Pages secret | secret |
| `ALLOW_UNKEYED_COUNTERS` | TESTS ONLY: "1" lets the claim, vote and game-over routes run without a counter key. Never set on the live Worker | Test runner env only (never a Worker secret or variable) | setting |
| `VISIT_DAILY_WRITES` | Most visit-count writes per day (a cap) | Optional Pages variable | setting |
| `REPORT_KEY` | Key to read the first-party error and speed reports (`/api/telemetry`) | Pages secret | secret |
| `TURNSTILE_SITE_KEY` | Public key of the optional human check on sign-up and code requests (both settings, or no check) | Pages secret | setting |
| `TURNSTILE_SECRET` | Secret of the same human check | Pages secret | secret |
| `RESEND_API_KEY` | Sends e-mail through the mail service (sign-in codes, invoices, reports, notes to the owner) | Pages secret | secret |
| `RESEND_WEBHOOK_SECRET` | Checks the signature of the mail service's bounce / complaint / delivery webhook (`POST /api/mail/events`); with no value that address answers 404 | Pages secret | secret |
| `CF_EMAIL_TOKEN` | Cloudflare API token that may send e-mail (Email Service); the second mail path used when Resend answers a quota or server error. Same value as `CLOUDFLARE_EMAIL_TOKEN` in the owner's secrets file. With no value there is no second path | Pages secret | secret |
| `CF_ACCOUNT_ID` | The Cloudflare account id (32 hex characters) the second mail path sends through | Pages secret | secret |
| `RAZORPAY_KEY_ID` | Razorpay key id, when this site takes payments itself | Pages secret | secret |
| `RAZORPAY_KEY_SECRET` | Razorpay key secret, when this site takes payments itself | Pages secret | secret |
| `RAZORPAY_WEBHOOK_SECRET` | Checks the signature of Razorpay's payment webhook | Pages secret | secret |
| `RAZORPAY_BASE_URL` | Razorpay API address (tests only; the live default is Razorpay's own) | Optional Pages variable | setting |
| `RAZORPAY_INTERNATIONAL` | "1" once international cards are enabled in Razorpay | Optional Pages variable | setting |
| `PAY_SERVICE_KEY` | Key for the central payment ledger service (orders and figures are reported there) | Pages secret | secret |
| `OWNER_STATS_KEY` | Read-only key the private owner console uses to read counts from `GET /api/owner/stats` (no player data) | Pages secret | secret |
| `OWNER_LINK_KEY` | Key the private owner console uses to make and switch prospect links and to make one game free (`/api/owner/prospect-links`) | Pages secret | secret |
| `PAY_SERVICE_URL` | Address of the central payment ledger service | Optional Pages variable | setting |
| `PAY_SITE` | The name this site goes by in the central ledger | Optional Pages variable | setting |
| `PAY_HOP_URL` | The payment page on the website registered with Razorpay | wrangler var | setting |
| `PUBLIC_ORIGIN` | The public web address of this site (links in mails, payment return) | wrangler var | setting |
| `MAIL_FROM` | The sender name and address of every mail | wrangler var | setting |
| `MAIL_REPLY_TO` | Reply-to address of mails (optional) | Optional Pages variable | setting |
| `MAIL_RETRY_MS` | Wait in milliseconds before the first re-try of a refused mail (default 800; tests set 0) | Optional Pages variable | setting |
| `MAIL_MONTHLY_QUOTA` | The mail plan's monthly allowance (default 3000, the Resend free plan); the 80 % alert and the bulk reserve are worked out from it (`GET /api/owner/mail-status`) | Optional Pages variable | setting |
| `MAIL_DAILY_LIMIT` | The mail plan's daily allowance (default 100, the Resend free plan; 0 means no daily limit) | Optional Pages variable | setting |
| `ANON_MAIL_PER_HOUR` | Site-wide cap of Refer & earn code mails an anonymous visitor can trigger per hour (default 60; 0 means no cap) | Optional Pages variable | setting |
| `HD_INVITE_MAIL_PER_HOUR` | Site-wide cap of Help Desk invitation mails per hour (default 30; 0 means no cap) | Optional Pages variable | setting |
| `DATAREQ_MAIL_PER_GAME_DAY` | Cap of player data-request mails per game and day: the organizer and the owner each get the first this many, then ONE digest, then nothing that day; the requests are always stored (default 10; 0 means no cap) | Optional Pages variable | setting |
| `DATAREQ_MAIL_PER_IP_DAY` | Cap of player data-request mails per requester network and day (default 10; 0 means no cap). Only a hash of the network is counted | Optional Pages variable | setting |
| `DATAREQ_MAIL_PER_RECIPIENT_DAY` | Cap of player data-request mails per organizer mailbox and day, whatever the number of games (`+tags` and Gmail dots count as the same mailbox) (default 10; 0 means no cap) | Optional Pages variable | setting |
| `DATAREQ_MAIL_PER_DAY` | Cap of player data-request mails to the owner for the whole site per day, then ONE digest (default 30; 0 means no cap) | Optional Pages variable | setting |
| `MAIL_WARMUP_START` | First day of the sending warm-up, `YYYY-MM-DD` (optional; without it the day the 1.11.0 code first handled a mail is day 1) | Optional Pages variable | setting |
| `OWNER_EMAIL` | The owner's address on the TEST-mode allow-list | wrangler var | setting |
| `OWNER_NOTIFY_EMAIL` | Overrides the address that gets the note on each paid order and each data request | Optional Pages variable | setting |
| `TEST_MAIL_ALLOW` | Extra addresses TEST mode may mail (comma separated) | Optional Pages variable | setting |
| `COMPANY_JSON` | Company details shown on invoices and the contact page (public) | wrangler var | setting |
| `TEST_MODE` | "1" lets a local or test run show codes instead of mailing them; never set on the live site | Local and test runs only | setting |
| `FREE_LAUNCH` | "1" lets games of up to 10 people be made without payment | Optional Pages variable | setting |
| `PARTNER_COMMISSION_RATE` | Partner commission rate | Optional Pages variable | setting |
| `DAILY_WRITE_BUDGET` | Most database writes the Worker allows itself per day | wrangler var | setting |
| `ONLY_12S` | When set to 1, new games use one speed, a new number every 12 seconds (older games keep theirs) | wrangler var | setting |
| `JOIN_PER_IP_MINUTE` | Most new places one network address may open in a minute (an office shares one address); the Worker uses 200 if this is not set | wrangler var | setting |
| `JOIN_PER_IP_DAY` | Most new places one network address may open in a day; the Worker uses 1,500 if this is not set | wrangler var | setting |
| `AI_LINK_MAIL_AT_SIGNUP` | Switch for the AI work-link welcome e-mail sent when an account is made; the live site turns it off because the AI link is hidden in the console | wrangler var | setting |
| `STRICT_KEYS` | "1" on the live site: the Worker refuses every request unless the required secrets are set | Pages variable | setting |
| `ENVIRONMENT` | "production" marks the live site: the tests-only ALLOW_UNKEYED_COUNTERS flag is then ignored (17 Dec 2026) | Pages variable | setting |
| `GOOGLE_CLIENT_ID` | Google sign-in client id (public, not a secret); without it the Google button is off | Optional Pages variable | setting |
| `CONTROL_R2` | Optional R2 bucket holding the static copy of the pause file | Optional binding | binding |
| `CONTROL_BASE` | Optional public address of that bucket | Optional Pages variable | setting |
| `CLAIM_HOLD` | Set to 1 to make the game wait for everyone while a claim is checked (off when unset; set to "1" in `pages/wrangler.toml` as of 1.17.3 by owner order of 4 Dec 2026) | wrangler var | setting |
| `ANALYZE_AI_URL` | Optional chat endpoint the owner's analyze route may send masked totals to | Optional Pages variable | setting |
| `ANALYZE_AI_KEY` | Key for that endpoint | Optional Pages secret | secret |
| `ANALYZE_AI_MODEL` | Model name for that endpoint | Optional Pages variable | setting |
| `TARGET` | The scheduled job: the web address it calls | `apps/cron/wrangler.toml` | setting |
| `ANALYTICS` | The one central visitor database `site-analytics`: this game's own visit tracker also copies each visit into it (the copy does nothing without this binding and `ANALYTICS_KEY`) | Binding in `pages/wrangler.toml` | binding |
| `ANALYTICS_KEY` | Key that hashes network addresses for the central visitor database; the same value on every site, so one visitor can be followed across sites | Pages secret | secret |
| `ANALYTICS_DAILY_WRITES` | Most central visitor-database writes per day (a cap; the default in the code is 400,000) | Optional Pages variable | setting |
| `PAY_VIA_CONSOLE` | Set to 1, this game takes no payment itself: its own checkout, pay-link, credit and proforma routes answer 410, no Razorpay order is ever opened, the old credit and ledger jobs stop; the console (Moneypenny, IT Services) is the only door. Unset or "0": the old path. "0" together with `CONSOLE_PUBKEYS` is the declared free-only state (the console opens games; payment is not switched): the signed payable and paid routes show no payable item and refuse a paid notice. Only "1" lets the console take payment | wrangler var | setting |
| `CONSOLE_PUBKEYS` | The master console's PUBLIC signing keys, written `k1:<key>,k2:<key>` (not a secret). Empty or missing means the console bridge is dark and every `/api/console/` address answers the ordinary 404 | wrangler var | setting |
| `CONSOLE_ORIGIN` | The console's web address, used in the invitation mail for a Host or Co-host (default `https://console.corporatetambola.com`) | wrangler var | setting |
