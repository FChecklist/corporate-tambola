# Release 1.14.0 (1 Dec 2026): 3 tickets per person (not deployed)

- `tickets` in the game settings is now 1, 2 or 3 (`packages/beacon/src/config.ts`, `validateCfg`). Absent or 1 or 2 behaves exactly as in 1.13.0; this is proved by `packages/beacon/test/tickets-regression.test.ts`, which compares today's code with a record written from the 1.13.0 code (`fixtures/tickets-golden-1.13.0.json`).
- Tickets: `ticketsFor(eid, pid, 3)` (`game.ts`) gives each seat three consecutive places in the collision-free list (`positionOf(seat, which, 3)`), so all tickets of a round stay different. 1 and 2 tickets keep the old layout (two places per seat).
- Prizes: every house works over the best of the three tickets, in both engines (`settleAll`, `PrizeEngine`) and in the claim check. Prizes for one ticket (`top@1`, `top@2`), the Ticket B prize text and the Super Bumper (`full2`) exist for 2 tickets only; with 3 tickets they are refused, and dropped when a 2-ticket game is changed to 3.
- Brand moments keep the rule 5 for each ticket (3 tickets: 3 before, 9 during, 3 after).
- Server: `PATCH /api/z/{id}/settings` answers 409 `tickets-locked` when anybody has joined and the change is to or from 3 tickets. The seat layout depends on it.
- Old phones: a phone running an older saved copy of the game script refuses `tickets: 3`, falls back to 1 ticket and the default prizes. The page reloads itself on a new version (not in the middle of a running game), and nobody can join a 3-ticket game before it is deployed, so this only matters if someone keeps an old tab open across the deploy.
- Pricing: nothing changes. Price and the people limit do not read the number of tickets.
- Setup screens: the default organizer screens (`pack/zc-flow.js`, `zc-flow-game.js`, `zc-flow-prizes.js`, `prize-planner.js`) and the old `zc.js` screens both offer 1, 2 or 3. With 3 there is no Super Bumper and no one-ticket prizes; a reopened game keeps its saved count. The AI assistant texts say 1, 2 or 3.
- Not built, and not planned: the strip of 6 (`generateStrip`) and the per-ticket prize keys `@3`..`@6`. 3 tickets is the most (owner decision).
