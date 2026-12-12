# Wiring map: corporate-tambola (Housie), per feature (12 Dec 2026)

## Join (guest joins)
frontend play.html / z.js > input phone, name > validation worker.ts join handler (K4 consent, phone required) > authorization public, per-IP caps (1450/1471) > API POST /api/z/:id/join > processing people.ts > rules cap and closed list > database participant, seat (dev hash) > output seat number > notifications n/a > audit audit.ts.

## Claim (guest reports a win)
frontend zgame.js (K9 encoder reads device) > input pattern, idx, round > validation worker.ts claims (1558-1566) > authorization participant check (1560) only: D1 open > API POST /api/z/:id/claims > processing winners.ts > rules winners worked out from claims > database claim > output count > audit n/a.

## Bogey (guest reports a bogey)
frontend (not found in served client) > input pid, pattern, idx > validation worker.ts bogey (1510-1512) > authorization participant check (1514) only: D1 open > API POST /api/z/:id/bogey > rules at most 2 per ticket/pattern/round (1516) > database claim (bogey) > output n/a.

## Pay
frontend pay.html > input pack, size > validation payfields.ts > authorization pay-link token or organizer key > API /api/checkout > processing pay.ts > rules payments OFF per owner > database payment, invoice > notifications invoice mail > audit ledger.

## Cancel and credit
frontend console.html > input cancel > validation cancel.ts > authorization organizer key > API cancel > processing credit.ts > rules live Terms 2.3 wording (constant in console-words.ts differs: owner item) > database credit, ledger > notifications cancel mail > audit.
