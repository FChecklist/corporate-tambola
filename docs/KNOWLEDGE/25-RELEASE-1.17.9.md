# Release 1.17.9 (6 Dec 2026)

Owner order: make the organizer create page simpler. UI only. Everything is hidden (hidden attribute, hidden wrapper or CSS), never deleted, and the default choice stays selected, so the values a new game sends are the same as before, except the Classic prize card (now the seven prizes below) and the occasion labels.

## What changed (apps/web/public/zc.js, zc.css)
- Create a new game block at the top of the console home.
- Step 1 occasions: Office party, Employee and family party, Others (the other four hidden).
- Step 2: only the people count and 1 or 2 tickets show. Start, who calls, speed, claim time, "Keep calling all numbers", rounds and who-can-join are hidden; defaults stay.
- Step 3: two cards, Classic and Choose myself. Classic is a read-only list, 1 winner each: Early Five, Four Corners, Top Line, Middle Line, Last Line, First Full House, Second Full House (the Full House has two winners). No Super Bumper House.
- Step 4: three rows (before, in between, after), each On or Off with the existing moment box. Lucky draws and counts hidden.
- Step 5: Hosts folded away, "Skip, I will host myself". Step 6: guest link and Copy link only. Step 7: one summary and Publish.
- About-this-step boxes and (i) buttons hidden.
- R41: index.html and terms.html say Moneypenny Credits, same currency, 365 days.

## Not changed
Prices, payment, steps 8 to 10, engine, worker, the 5-step flow (pack/zc-flow.js).

## Ties and two tickets
Owner-ordered default change: choosing Classic sets ties to Share, which the engine already has (all correct claims on one number win that prize). Choose myself keeps the old default (Next). A person with two tickets wins a prize once (the engine takes the earliest completing ticket). Brand moments: the in-between row is the existing single evenly placed moment. Terms page version bumped to 2026-12-06; the consent version is unchanged.
