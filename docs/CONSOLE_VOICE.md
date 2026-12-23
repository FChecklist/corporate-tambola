# Console voice (owner rule, 20 Nov 2026)

Full rules: marketing-ledger `plans/ID-INVITE-AND-ARCHITECTURE-RULES-2026-11-20.md`.

**Two voices, never mixed.**
- **Console voice** (console.corporatetambola.com and each game's organizer / Host / Co-host screens): speaks TO the organizer or Host as **you**. Simple English, short sentences, no jargon.
- **Game voice** (player screens): speaks to the players. Not covered by this file.

**Rules for console text**
1. Say "you" and "your". Never "I", "my", "me", "myself" (a button is "Add to your list", not "Add to my list").
2. One idea per sentence. Short words. Say what happens next ("Press Start when you are ready.").
3. No jargon: no "payload", "token", "endpoint", "hash", "bridge". Say what the person sees.
4. A question is asked of the organizer in the third person ("Who calls the numbers?"), and every answer starts with "You" or "The game".
5. Keep the owner's approved texts word for word (the ID-invite text, the start and number wording below).
6. A test (`apps/web/test/console-voice.test.ts`) fails if the new screens contain "I", "my", "me" or "myself"; the older screens may only improve.

**Approved wording, start and numbers**
- "The game starts by itself" / "The game begins at the time you set. You do nothing."
- "You start the game" / "The game waits for you. Press Start when you are ready."
- (Tambola and Bingo) "Numbers come by themselves" / "A new random number appears every 12 seconds."
- (Tambola and Bingo) "You call the numbers" / "Press Next whenever you want a new random number."
- Values stay: start auto / manual, call auto / host.

**Ten before and after**
| Before | After |
|---|---|
| Add to my list | Add to your list |
| Manual: I'll set each prize myself | Manual: you set each prize yourself |
| My total budget for this game's prizes is | Your total budget for this game's prizes is |
| I start it | You start the game |
| I call the numbers | You call the numbers |
| Each person I invite can bring family or friends | Each person you invite can bring family or friends |
| 3 people are on my list | 3 people are on your list |
| I press Start: at the start time the game waits | You press Start: at the start time the game waits |
| Auto start / The game starts by itself at the time I set. | The game starts by itself / The game begins at the time you set. You do nothing. |
| A new number comes every 12 seconds, by itself. | A new random number appears every 12 seconds. |

## Old screens (zc.js): first-person strings still to rewrite (1 since 23 Dec 2026, was 89; a test keeps this number from growing)

23 Dec 2026 audit (REG-S0209): every other first-person string in zc.js, guide.js, board.js, helpdesk-accept.js and ai-link.js was rewritten to "you" (FAQ questions now in the third person, rule 4). Kept on purpose:

| Where | Text | Why it stays |
|---|---|---|
| zc.js (step 8), guide.js | Use my credit | pay.js and the server's payment and credit messages (apps/edge/src/pay.ts, credit.ts) name this button; payment code is off limits. |
| guide.js m: keys | e.g. Add it back from My people first | the server's own error texts, matched word for word, never shown. |
| zc.js | Open my console | the approved label (CHANGELOG 1.17.4). |

Server texts that still name an old console label (for the server side to update): apps/edge/src/ai-go.ts and ai-link.ts ("Open my board"), apps/edge/src/mails.ts ("Replace my AI link", "Show my AI work link"), apps/edge/src/ai-functions.ts and people.ts ("My people"), apps/edge/src/ai-go.ts ("Yes, save my draft", "I press Start").
