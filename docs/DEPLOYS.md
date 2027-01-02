# Deploys

What is live, and how to know.

* Open `/version.json` on the site. It holds `commit` (the git commit the pages were built from), `dirty` (true if files differed from that commit), `builtAt` (UTC) and `game`. It holds nothing else.
* A deploy is made with `bun run pages:deploy`: it builds `pages/public` (which writes `version.json`), then uploads it to the Cloudflare Pages project `corporate-tambola`. The Worker's database changes are the numbered files in `apps/edge/migrations`.
* TEST or LIVE mode (whether real payments are taken) is separate from a deploy: `GET /api/mode`.

## Last deploys of `corporate-tambola`

Read from Cloudflare Pages on 2026-10-14 00:43 UTC. Refresh this table with `node tools/list-deploys.mjs` (needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment).

| Time (UTC) | Environment | Branch | Commit | Result | Deployment |
|---|---|---|---|---|---|
| 2026-10-13 19:42 | production | main | 332bc33 | ok | https://2891263c.corporate-tambola.pages.dev |
| 2026-10-13 11:08 | production | main | a4aed42 | ok | https://d885b817.corporate-tambola.pages.dev |
| 2026-10-13 10:36 | production | main | af6d77d | ok | https://19785b66.corporate-tambola.pages.dev |
| 2026-10-13 10:28 | production | main | e26d4d8 | ok | https://10e29053.corporate-tambola.pages.dev |
| 2026-10-12 05:11 | production | main | 5384eb0 | ok | https://42247421.corporate-tambola.pages.dev |
| 2026-10-12 05:06 | production | main | 5384eb0 | ok | https://5b47e531.corporate-tambola.pages.dev |
| 2026-10-12 05:03 | production | main | 5384eb0 | ok | https://80c0d17a.corporate-tambola.pages.dev |
| 2026-10-11 18:20 | production | main | 2f65d49 | ok | https://d2b74dbc.corporate-tambola.pages.dev |
| 2026-10-11 17:48 | production | main | 2588cc8 | ok | https://1f2345e4.corporate-tambola.pages.dev |
| 2026-10-11 17:16 | production | main | 91291da | ok | https://dbd3f6aa.corporate-tambola.pages.dev |
| 2026-10-11 15:32 | production | main | 8b660da | ok | https://3de43cd4.corporate-tambola.pages.dev |
| 2026-10-11 13:47 | production | main | d07564c | ok | https://6c406c47.corporate-tambola.pages.dev |
| 2026-10-11 06:11 | production | main | 53d1eeb | ok | https://1abc850b.corporate-tambola.pages.dev |
| 2026-10-11 06:07 | production | main | 3e93fbf | ok | https://a35457ec.corporate-tambola.pages.dev |
| 2026-10-11 05:35 | production | main | 4ea93df | ok | https://7fb8625e.corporate-tambola.pages.dev |

## Housie releases 1.17.15 and 1.17.16 (recorded by hand)

Recorded from the release brief of 17 Dec 2026. The deploy ids are the Cloudflare ids the release used; they were not re-read from Cloudflare for this table. Refresh them with `node tools/list-deploys.mjs` when the environment variables are set.

| Version | Release date (UTC) | Commit | Deploy id | Rollback id (the version it returns to) |
|---|---|---|---|---|
| 1.17.15 | 2026-12-12 | 601c23a | 78936a43-d75b-456b-8bb3-27f446a7a2ca | unverified |
| 1.17.16 | 2026-12-17 | c91e056 | 380c5a64-62ec-4b0e-8d51-5d26e6b7a7a6 | 78936a43-d75b-456b-8bb3-27f446a7a2ca (1.17.15) |

Notes:
* The rollback of 1.17.16 is the deploy id of 1.17.15. Rolling back means redeploying that id.
* The rollback of 1.17.15 is not in the brief, so it is written as `unverified`.
* Commit 601c23a is the commit the brief names for 1.17.15; the release notes for 1.17.15 are in `CHANGELOG.md`.
