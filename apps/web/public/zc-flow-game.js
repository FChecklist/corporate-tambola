/* What Corporate Housie (Tambola) tells the shared new organizer flow (pack/zc-flow.js) about itself. The flow holds no game rules: the prize list comes from this game's own table (ZG.PRIZE_HOUSES). */
window.ZFLOW_GAME = {
  brand: "Corporate Housie (Tambola)",
  tickets: [1, 2, 3],         // a participant can get one, two or three tickets (3 since 1.14.0: no Super Bumper, no one-ticket prizes; there is no strip of 6)
  bumper: true,               // Super Bumper House (all numbers of two tickets together)
  boardMax: 90, boardCols: 10, boardTitle: "HOUSIE", // the retro 1 to 90 board: 10 across, 9 down
  rehearsal: true, feed: true, presence: true, control: true, lucky: true, // the 1.5-1.6 features this game has: rehearsals, game log, phones listening, next-number control, lucky draw
  popular: ["early5", "top", "full"],
  recommended: ["early5", "top", "mid", "bot", "full"],
  // 1.17.4 (5 Dec 2026): Housie's own occasions, in the order given that day. "Other" is the saved value, shown as "Others (you can name it)";
  // nothing is picked for a new game. Kept here, not in the shared pack (pack/zc-flow.js), which other games use too.
  occasions: ["Employee online meet", "Employee and their family online party", "Vendor online meet", "Customer online party", "Office online party", "New Year online party", "Other"],
  otherLabel: "Others (you can name it)",
  occasionDefault: "",
  consoleOrigin: "https://console.corporatetambola.com", // where the Organizer pays when payments go through the console (the server's own answer comes first)
};
