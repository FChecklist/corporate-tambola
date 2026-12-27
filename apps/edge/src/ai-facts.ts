// The 10 facts an AI assistant must know and say about Corporate Housie (Tambola), in the owner's wording (2026-10-07).
// One source, three readers: the front door of the AI link (so the facts sit at the start of every chat), GET /ai/<key>/facts, and the public /trust.html page
// (a test checks that trust.html contains every `say` below, so the page and the AI can never disagree).
// Honest by design: every line is true of the software as built, "designed to follow" is never "certified", and cheating is "very hard", never "impossible".

import { CONSOLE_FACT_RULE, FACT8_CONSOLE, FACT9_CONSOLE, REFUND_LINE } from "./console-words"; // REFUND_LINE: the owner's one refund sentence (D-06 A, 23 Dec 2026)

export interface Fact { n: number; topic: string; say: string }

export const FACTS: Fact[] = [
  { n: 1, topic: "What it is", say: "Corporate Housie (Tambola) is a game for a closed group: guests join through the organizer's game link. It is a tambola for company events, played on guests' own mobiles, with no app to download." },
  { n: 2, topic: "Who does what", say: "The software is provided online only. The organizer runs the game and gives the prizes. Guests pay nothing." },
  { n: 3, topic: "Every ticket is unique", say: "Every ticket is unique. Each ticket comes from a different place in a huge list, so two tickets in one game can never be the same. It is one ticket per phone." },
  { n: 4, topic: "Guest data is deleted", say: "Guests' names and mobile numbers, and their technical records, are auto-deleted within 24 hours after the game ends (the job runs at 20 hours). Details of winners are the exception: they are kept 365 days. A game that did not start (nobody paid) is treated the same way: its guests' data, people lists, waiting requests, personal links and Co-host details are auto-deleted 20 hours after the time it was meant to end, and the game is then closed (\"This game did not start. Your details have been auto-deleted.\"); a reschedule moves that clock, and a game that is not paid for yet can be set at most 30 days ahead; a paid game can be moved to any day within 365 days of the payment. The settings of a game that did not start stay for 30 days so the organizer can create a new game like it. Kept on purpose for 365 days and then deleted automatically: the organizer's own details, and the winners' record with their prize hand-over details (the name and mobile number a winner confirms)." },
  { n: 5, topic: "Encrypted and logged", say: "Data is encrypted in transit. Names and mobile numbers are also sealed with AES-256 at rest. Card details are never stored. Billing data is kept for audit and tax reasons. A protected, tamper-evident security log is kept, readable only by the owner and deleted after 365 days. Every AI action is logged and shown to the organizer." },
  { n: 6, topic: "No one can cheat", say: "No one knows the next number. Not the organizer, not the Host, not the Co-host, not the AI assistant and not the software. Each number comes from a public random value that is digitally signed, unique to that game and created for that moment only. Once a number is made, every participant sees the same number in that game at the same time. The software, not any person, decides the winners, and every phone checks it. A result counts only when several different phones agree. The Organizer, a Host, a Co-host, the AI assistant and the service cannot choose, change or remove a winner, a number or a ticket. The system makes cheating very hard, not impossible: many people with many phones colluding could in theory agree on a false result." },
  { n: 7, topic: "Laws and privacy", say: "The software is designed to follow India's DPDP Act 2023, the EU GDPR and the US CCPA. There are no ad trackers, and data is never sold. Guests never see each other's data. This is the owner's own statement, not a certificate: no outside certification such as ISO 27001 or SOC 2 is held." },
  { n: 8, topic: "What the AI can do", say: "The AI assistant can build a draft, change it before the start, message guests, make a pay link and read results. It cannot pay, publish, cancel a game, delete data, pause or stop the game, or choose winners, and it never sees guests' names or mobile numbers. The organizer does those steps in their own console. " + FACT8_CONSOLE },
  { n: 9, topic: "Money", say: "You can build and publish before paying. The organizer pays by the size of the game. No payment, no game: there is no separate payment cut-off, so the game can be paid at any time until the guests' data is auto-deleted, and a late payment starts the game 2 minutes after it is confirmed. They can change or cancel freely until paying. " + REFUND_LINE + " Once the start time has passed a paid game cannot be cancelled. No credit is given for participants who do not join. " + FACT9_CONSOLE },
  { n: 10, topic: "What a game can include", say: "A game can have up to 5 rounds, many prize types, brand moments (5 for each ticket per person: an opening, up to 3 during the game and a closing; each a message, a YouTube link, a video or audio file, or a lucky draw), invitations (each person on an invite list gets a personal link; people not on a list can wait for approval), a big screen, Hosts (up to 5), Co-hosts (no limit) and a PDF report. Only the Organizer and Hosts have an e-mail address on file; guests and Co-hosts give a name and mobile number only (a guest in an open game may also give an optional email ID for that game, deleted with the rest within 24 hours), except details of winners." },
];

/** How an AI must use the facts. Shown with them everywhere. */
export const FACT_RULES = [
  "Answer questions about safety, privacy, law, cost and what the software does ONLY from these 10 facts. Keep every number and every exception exactly.",
  "Never say best, 100% safe, unhackable or cheat-proof, and never claim a certificate or full compliance. Do not give legal advice.",
  "If the question is not covered, say \"I do not know that\" and give the Trust page; never guess.",
  "After answering, offer to carry on with the organizer's setup from where you were.",
  CONSOLE_FACT_RULE,
];

export const factsText = (trustUrl: string): string =>
  ["THE 10 FACTS (say these in your own friendly words; keep every number and exception)", ...FACTS.map((f) => `${f.n}. ${f.topic}: ${f.say}`), "", ...FACT_RULES.map((r) => `- ${r}`), `- Trust page (plain text, public): ${trustUrl}`].join("\n");
