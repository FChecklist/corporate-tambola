// "More games from Corporate Housie (Tambola)": the list every customer report, e-mail and download ends with. ONE place: when the games move to their own subdomains, change `url` here (or HOME) and nothing else.
export const HOME = "https://home.corporatetambola.com"; // the hub of all games (the same three games the slim games bar at the top of every page lists: apps/web/public/gamesbar.js; each opens through the console)
export interface MoreGame { id: string; name: string; line: string; url: string }
export const MORE_GAMES: readonly MoreGame[] = [
  { id: "housie", name: "Corporate Housie (Tambola)", line: "The classic: numbers are called live, you tick your ticket and claim your prize.", url: "https://console.corporatetambola.com/?from=housie&visit=first&demo=tambola" },
  { id: "bingo", name: "Corporate Bingo", line: "Five-in-a-row on your card, called live for the whole team.", url: "https://console.corporatetambola.com/?from=housie&visit=first&demo=bingo" },
  { id: "luckydraw", name: "Corporate Lucky Draw", line: "A fair, public draw for gifts and prizes.", url: "https://console.corporatetambola.com/?from=housie&visit=first&demo=luckydraw" },
];
export const moreGamesText = (): string => MORE_GAMES.map((g) => `- ${g.name}: ${g.line} ${g.url}`).join(String.fromCharCode(10));
