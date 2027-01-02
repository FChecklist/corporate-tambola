/* The NEW organizer flow, shared by every game (option only: open /zc.html?flow=new). Five steps and a Game dashboard.
   The current console (zc.js) is not touched: it stands aside when flow=new is in the address. Words follow docs 191 (language guide).
   Pure rules live in window.ZFLOW (tested); the page code below only draws them.
   The pack holds no game rules: each game says what it has in its own small zc-flow-game.js (window.ZFLOW_GAME). */
(function () {
  "use strict";
  /** What this game says about itself (zc-flow-game.js). Nothing here is a game rule: the prize list comes from the game's own table (ZG.PRIZE_HOUSES). */
  const G = Object.assign({ brand: "Corporate Games", tickets: [1, 2], bumper: false, boardMax: 90, boardCols: 10, boardTitle: "GAME", sample: true, board: true, claims: true, handover: true, presence: false, feed: false, rehearsal: false, control: false, lucky: false, callSeconds: 12, popular: [], recommended: [] }, (typeof window !== "undefined" && window.ZFLOW_GAME) || {});
  const COPY = {
    top: "No personal details needed. All participant information is deleted within 24 hours of the game. Details of winners are the exception: they are kept 365 days.",
    dash: "Game dashboard",
    dashLocked: "Opens after you publish",
    next: "Next",
  };
  const STEPS = [
    { n: 1, id: "when", name: "Date and time" },
    { n: 2, id: "who", name: "Who is this game for" },
    { n: 3, id: "prizes", name: "Tickets and prizes" },
    { n: 4, id: "brand", name: "Brand & Breaks", optional: true },
    { n: 5, id: "publish", name: "Check and publish" },
  ];
  /** A step can be opened when every earlier required step is done. Brand & Breaks is optional, so it never blocks step 5. */
  function canOpen(n, done) {
    for (const s of STEPS) { if (s.n >= n) break; if (!s.optional && !done[s.n]) return false; }
    return true;
  }
  /** The next step to scroll to after a step is saved (the first step not yet done, after n). */
  function nextAfter(n, done) {
    for (const s of STEPS) if (s.n > n && !done[s.n]) return s.n;
    return 0;
  }
  /** The Game dashboard stays locked until the game is published. */
  const dashboardOpen = (info) => !!info && info.published === true;
  /** Words banned by the language guide in anything the organizer reads. */
  const BANNED = [new RegExp("\\bpriv" + "ate\\b", "i"), /\bwe\b/i, /\bRs\.?\s?\d/, /\bseats?\b/i, /\bplaces\b/i, /in the office/i, /\bcash\b/i];
  const badWords = (text) => BANNED.filter((r) => r.test(text)).map(String);
  /* ---- Step 1: date, time and zone (pure) ---- */
  // The occasions are the game's own (zc-flow-game.js: occasions, otherLabel, occasionDefault); this list is only used when a game gives none.
  const OCC = Array.isArray(G.occasions) && G.occasions.length ? G.occasions.slice() : ["Diwali party", "Dealer meet", "Annual day", "Team party", "Customer event", "Family day", "Weekend Fun", "Christmas Party", "Eid Party", "Holi Party", "Other"];
  const occLabel = (o) => (o === "Other" ? G.otherLabel || "Other" : o);
  const ZONES = [
    { id: "Asia/Kolkata", label: "India time (UTC+5:30)" }, { id: "Asia/Dubai", label: "Gulf time (UTC+4)" }, { id: "Asia/Singapore", label: "South-east Asia time (UTC+8)" },
    { id: "Europe/London", label: "UK time (UTC+0)" }, { id: "America/New_York", label: "US Eastern time (UTC-5)" }, { id: "America/Los_Angeles", label: "US Pacific time (UTC-8)" }, { id: "Australia/Sydney", label: "Australia Eastern time (UTC+10)" },
  ];
  const OTHER_ZONE = "other";
  const validZone = (z) => { try { new Intl.DateTimeFormat("en", { timeZone: z }); return true; } catch { return false; } };
  /** What a clock in `zone` reads at `ms`, as numbers. */
  function partsIn(ms, zone) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
  }
  /** The moment (ms) when the wall clock in `zone` reads dateStr (YYYY-MM-DD) and timeStr (HH:MM). */
  function wallToMs(dateStr, timeStr, zone) {
    const [y, mo, d] = dateStr.split("-").map(Number), [h, mi] = timeStr.split(":").map(Number);
    const want = Date.UTC(y, mo - 1, d, h, mi);
    let ms = want;
    for (let i = 0; i < 3; i++) { const p = partsIn(ms, zone); ms += want - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi); }
    return ms;
  }
  const pad = (n) => String(n).padStart(2, "0");
  const todayIn = (now, zone) => { const p = partsIn(now, zone); return p.y + "-" + pad(p.mo) + "-" + pad(p.d); };
  /** Times offered every 15 minutes; one that has already passed in the chosen zone is disabled. */
  function timeOptions(dateStr, zone, now) {
    const out = [];
    for (let m = 0; m < 24 * 60; m += 15) { const t = pad(Math.floor(m / 60)) + ":" + pad(m % 60); out.push({ t, passed: !(wallToMs(dateStr, t, zone) > now) }); }
    return out;
  }
  const clockIn = (ms, zone) => new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
  /** "For people elsewhere": the same moment on the clocks of the other popular zones. */
  const elsewhere = (ms, zone) => ZONES.filter((z) => z.id !== zone).slice(0, 4).map((z) => z.label + ": " + clockIn(ms, z.id));
  const gameName = (occ, other) => (occ === "Other" ? String(other || "").replace(/\s+/g, " ").trim() : occ);
  /** Everything wrong with step 1, in plain words (empty list = fine). */
  function whenProblems(f, now) {
    const bad = [];
    if (!f.occ) bad.push("Please choose the occasion.");
    else if (!gameName(f.occ, f.oname)) bad.push("Please type a name for your game.");
    if (!f.date || !f.time) { bad.push("Please choose a day and a time."); return bad; }
    const zone = f.zone === OTHER_ZONE ? f.zoneOther : f.zone;
    if (!zone || !validZone(zone)) { bad.push("Please choose a time zone from the list."); return bad; }
    const ms = wallToMs(f.date, f.time, zone);
    if (!(ms > now)) bad.push("That time has already passed. Please choose a later time.");
    else if (ms > now + 30 * 86400000) bad.push("A game can start at most 30 days from today.");
    return bad;
  }
  /* ---- Step 2: who is this game for (pure) ---- */
  const CARDS = [
    { id: "people", name: "Your people", line: "Everyone who works with you.", invites: false, cats: [] },
    { id: "family", name: "Your people and their families", line: "Each person can bring family members (you choose how many, up to 10). Every ticket is one participant.", invites: true, cats: ["family"] },
    { id: "extended", name: "Extended family", line: "Your people, their families and friends, wherever they are.", invites: true, cats: ["family", "colleagues"] },
  ];
  const FALLBACK_PACKS = [{ upTo: 100, inr: 2399 }, { upTo: 250, inr: 3499 }, { upTo: 500, inr: 4699 }, { upTo: 750, inr: 5899 }, { upTo: 1000, inr: 7099 }, { upTo: 2500, inr: 11799 }, { upTo: 5000, inr: 17699 }, { upTo: 10000, inr: 29499 }];
  const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
  /** The size choices, from the game's real pack ladder (smallest first). */
  const packChoices = (packs) => (Array.isArray(packs) && packs.length ? packs : FALLBACK_PACKS).filter((k) => Number(k.upTo) > 0).map((k) => ({ upTo: Number(k.upTo), inr: Number(k.inr) || 0, label: "Up to " + k.upTo + " participants" + (k.inr ? " · " + money(k.inr) : "") })).sort((a, b) => a.upTo - b.upTo);
  /** What the system saves for a card: only people the organizer lets in take part; family cards allow 4 more people each. */
  function audienceSettings(cardId, upTo, per) {
    const c = CARDS.find((x) => x.id === cardId) || CARDS[0];
    return { cap: Number(upTo), whoCanJoin: "list", verify: "id", callMode: "auto", demo: false, invites: { on: c.invites, per: Math.min(10, Math.max(1, Math.floor(Number(per)) || 4)), cats: c.cats } };
  }
  function whoProblems(f, choices) {
    if (!CARDS.some((c) => c.id === f.card)) return ["Please choose who the game is for."];
    if (!choices.some((k) => k.upTo === Number(f.upTo))) return ["Please choose the size of your game."];
    return [];
  }
  /* ---- Step 3: tickets and prizes (pure) ---- */
  /** The houses the game itself offers (window.ZG.PRIZE_HOUSES). Super Bumper House has its own part of the screen. */
  const housesOf = (zg) => (zg && Array.isArray(zg.PRIZE_HOUSES) ? zg.PRIZE_HOUSES : []).filter((h) => h.id !== "full2");
  const POPULAR = G.popular, RECOMMENDED = G.recommended; // the boss's picks, not data: each game lists its own
  /** Tags always read (Popular) before (Recommended). */
  const tagsOf = (id) => [POPULAR.includes(id) ? "(Popular)" : "", RECOMMENDED.includes(id) ? "(Recommended)" : ""].filter(Boolean);
  const GIFTS = ["Gift voucher", "Gift hamper", "Smartphone", "Smart watch", "Earbuds or headphones", "Tablet or laptop", "Holiday or weekend stay", "Dinner or restaurant voucher", "Movie tickets", "Extra day off"]; // no cash, ever
  const OTHER_GIFT = "Other";
  const CURRENCIES = [["INR", "₹", "en-IN"], ["USD", "$", "en-US"], ["EUR", "€", "en-US"], ["GBP", "£", "en-GB"], ["AED", "AED ", "en-US"], ["SGD", "S$", "en-US"]];
  const symbolOf = (cur) => (CURRENCIES.find((c) => c[0] === cur) || CURRENCIES[0])[1];
  /** The words saved for one prize: the gift, and "worth up to" when the organizer gave an amount. */
  function prizeLine(gift, other, worth, cur) {
    const g = gift === OTHER_GIFT ? String(other || "").replace(/\s+/g, " ").trim() : gift;
    const w = String(worth || "").replace(/[^0-9.]/g, "");
    if (!g) return "";
    if (!w || !(Number(w) > 0)) return g;
    const c = CURRENCIES.find((x) => x[0] === cur) || CURRENCIES[0];
    return g + " (worth up to " + c[1] + Number(w).toLocaleString(c[2]) + ")";
  }
  const defaultPrizes = (houses) => Object.fromEntries(houses.map((h) => [h.id, { on: RECOMMENDED.length ? RECOMMENDED.includes(h.id) : !!h.dflt, n: 1, gift: GIFTS[0], other: "", worth: "" }]));
  const defaultBumper = () => ({ on: false, n: 1, gift: GIFTS[0], other: "", worth: "" });
  /** The prizes as the game stores them: a line per winner place (1st, 2nd, ...). Super Bumper House only with 2 tickets. */
  function buildRewards(sel, bumper, tix, cur) {
    const out = [];
    for (const [id, h] of Object.entries(sel)) {
      if (!h.on) continue;
      for (let o = 1; o <= Number(h.n); o++) out.push({ pattern: id, scope: "ticket", ordinal: o, text: prizeLine(h.gift, h.other, h.worth, cur) });
    }
    if (G.bumper && Number(tix) === 2 && bumper && bumper.on) for (let o = 1; o <= Number(bumper.n); o++) out.push({ pattern: "full", scope: "two_ticket", ordinal: o, text: prizeLine(bumper.gift, bumper.other, bumper.worth, cur) });
    return out;
  }
  function prizeProblems(sel, bumper, tix, houses) {
    const rows = Object.entries(sel).filter(([, h]) => h.on);
    const bump = G.bumper && Number(tix) === 2 && bumper && bumper.on;
    if (!rows.length && !bump) return ["Tick at least one prize."];
    for (const [id, h] of rows) { const name = (houses.find((x) => x.id === id) || {}).label || id; if (!prizeLine(h.gift, h.other, h.worth, "INR")) return ["Please write the prize for " + name + "."]; }
    if (bump && !prizeLine(bumper.gift, bumper.other, bumper.worth, "INR")) return ["Please write the prize for Super Bumper House."];
    return [];
  }
  /* ---- Step 4: Brand & Breaks (pure) ---- */
  const BREAK_MAX = { 1: 3, 2: 5, 3: 7 }; // message breaks: a 1-ticket game, a 2-ticket game, a 3-ticket game (only a game that offers 3 tickets reaches 3)
  const breakMax = (tix, luckyOn) => BREAK_MAX[Number(tix) === 3 ? 3 : Number(tix) === 2 ? 2 : 1] - (luckyOn ? 1 : 0); // a lucky draw takes one of the game's break places
  const BRAND_COLORS = ["#0B3D91", "#1B7F5C", "#B3261E", "#6A1B9A", "#C26A00", "#00798C", "#37474F", "#AD1457"]; // the same list as BRAND_COLORS in packages/beacon/src/config.ts: the server refuses any other colour
  /** A ticket cannot show & or quote marks: the company name is made safe, and the organizer is told (same rule as the current console). */
  const brandNameClean = (s) => String(s || "").replace(/\s*&\s*/g, " and ").replace(/'/g, "\u2019").replace(/[<>`"\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 40).trim();
  const fixUrl = (u) => (/^(www\.|youtu\.be\/|(m\.|music\.)?youtube\.com\/)/i.test(u) ? "https:" + "//" + u : u);
  const YT = /^https:\/\/((www|m|music)\.)?(youtube\.com\/(watch\?|shorts\/|embed\/|live\/)|youtu\.be\/)/i;
  const MEDIA = /^https:\/\/[^\s]+\.(mp4|webm|m4v|mov|ogv|mp3|m4a|aac|wav|ogg|oga)([?#]\S*)?$/i;
  /** What a pasted link is: a YouTube link (best), a link straight to a video or audio file, or neither. */
  function linkKind(raw) {
    const u = fixUrl(String(raw || "").trim());
    return YT.test(u) ? "youtube" : MEDIA.test(u) ? "file" : null;
  }
  function brandProblems(b) {
    const out = [];
    if (b.logo && !brandNameClean(b.name)) out.push("Your logo needs a company name. Please type the name, or remove the logo.");
    return out;
  }
  function breakProblems(breaks, tix, luckyOn) {
    if (breaks.length > breakMax(tix, luckyOn)) return ["You can add up to " + breakMax(tix, luckyOn) + " message breaks for a " + (Number(tix) === 3 ? "3-ticket" : Number(tix) === 2 ? "2-ticket" : "1-ticket") + " game."];
    for (let i = 0; i < breaks.length; i++) if (!linkKind(breaks[i].link)) return ["Message break " + (i + 1) + ": please paste a public link. A YouTube link is best."];
    return [];
  }
  /** What the game stores: the company strip and the message breaks (the opening and closing moments are left empty in this flow). */
  function buildBrandPatch(form, tix) {
    const name = brandNameClean(form.brand.name);
    const brand = name ? { name, color: form.brand.color || BRAND_COLORS[0], ...(form.brand.logo ? { logo: form.brand.logo } : {}) } : {};
    const breaks = form.breaks.map((b) => { const u = fixUrl(String(b.link).trim()); return { kind: linkKind(u), title: String(b.title || "").trim() || "A message from your organizer", mediaUrl: u }; });
    return { tickets: Number(tix), opening: [], breaks, closing: [], brand };
  }
  /* ---- Step 5: check and publish (pure) ---- */
  const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
  /** The organizer's own contact, needed to publish (the invoice and the game report go there). */
  function contactProblems(email, phone) {
    if (!EMAIL.test(String(email || "").trim())) return ["Please type your email ID, for example name@gmail.com."];
    const d = String(phone || "").replace(/\D/g, "");
    if (d.length < 10 || d.length > 15) return ["Please type your mobile number, with 10 digits."];
    return [];
  }
  /** Everything chosen in steps 1 to 4, in plain words, to read back before publishing. */
  function readBack(s) {
    const lines = [];
    if (s.when) lines.push(["Game", s.name + " · " + clockIn(s.when.ms, s.when.zone) + " (" + ((ZONES.find((z) => z.id === s.when.zone) || {}).label || s.when.zone.replace(/_/g, " ")) + ")"]);
    const card = CARDS.find((c) => c.id === s.card);
    const size = (s.choices || []).find((k) => k.upTo === Number(s.upTo));
    if (card) lines.push(["For", card.name + (size ? " · " + size.label : "")]);
    lines.push(["Tickets", s.tix + (Number(s.tix) === 1 ? " ticket" : " tickets") + " for each participant"]);
    const rw = s.rewards || [];
    const names = {};
    for (const r of rw) { const k = r.pattern + "|" + r.scope; (names[k] = names[k] || { r, n: 0 }).n++; }
    if (s.plan && s.plan.rows && s.plan.rows.length) { const sy = { INR: "₹", USD: "$", EUR: "€", GBP: "£", SGD: "S$", AUD: "A$", AED: "AED " }[s.plan.currency] || s.plan.currency || ""; for (const pr of s.plan.rows) lines.push([pr.label, sy + Number(pr.amount).toLocaleString("en-IN") + (pr.gift ? " · " + pr.gift : "")]); } else
        for (const { r, n } of Object.values(names)) lines.push([r.scope === "two_ticket" ? "Super Bumper House" : (s.houses.find((h) => h.id === r.pattern) || {}).label || r.pattern, r.text + (n > 1 ? " · won " + n + " times" : "")]);
    lines.push(["Company", s.brand && s.brand.name ? s.brand.name : "Not added"]);
    lines.push(["Message breaks", String((s.breaks || []).length)]);
    return lines;
  }
  /* ---- Game dashboard (pure) ---- */
  const BANNER_UNPAID = "Published, payment is pending. Don’t worry. The game will not start until the payment is done, and you can cancel it at any time.";
  /** One status banner: unpaid or paid, in the words of the style guide. `startText` is the start time as the organizer read it in step 1. */
  const bannerOf = (info, startText) => (!info || !info.published ? null : info.paid
    ? { kind: "paid", text: "Congratulations, your game is on! It will begin at " + startText + ". You can postpone or change it up to 5 minutes before the game begins." }
    : { kind: "unpaid", text: BANNER_UNPAID });
  const gameLink = (origin, eid) => origin + "/z.html?e=" + eid;
  const boardLink = (origin, eid) => origin + "/board.html?e=" + eid;
  const shareMessage = (name, link, eid) => "You are welcome to join the " + name + " game." + (eid ? " Game ID: " + eid + "." : "") + " Open this game link on your phone: " + link;
  /** The waiting table: Ticket number always; Name, Employee ID, Email ID, Mobile and Referred by only when somebody gave them. */
  function waitColumns(rows) {
    const all = [
      { label: "Ticket number", get: (w) => (w.ticket != null ? String(w.ticket) : ""), always: true },
      { label: "Name", get: (w) => String(w.name || w.firstName || "") },
      { label: "ID", get: (w) => String(w.empId || w.employeeId || "") },
      { label: "Email ID", get: (w) => String(w.email || "") },
      { label: "Mobile", get: (w) => (w.mobile ? String(w.mobile) : w.last4 ? "ends " + w.last4 : "") },
      { label: "Referred by", get: (w) => String(w.via || w.referredBy || "") },
    ];
    return all.filter((c) => c.always || rows.some((w) => c.get(w)));
  }
  const waitLabel = (w) => [w.ticket != null ? "Ticket " + w.ticket : "", w.name || w.firstName || "", w.empId || w.employeeId || "", w.email || "", w.last4 ? "ends " + w.last4 : ""].filter(Boolean).join(" \u00b7 ") || "A participant";
  /** Tickets claimed: real claims only (practice rows are left out). */
  const claimedCount = (claims) => (Array.isArray(claims) ? claims.filter((c) => !c.bogey).length : 0);
  // G-11 (CHG-CORP_TAMBOLA-20270102-G11, 2 Jan 2027): the report link stops 19 hours after the game ends (REPORT_LINK_MS in the server), so the screens say 19, not 24.
  const REPORT_NOTE = "After the game, save your game report as a PDF within 19 hours: the report link stops working then. All personal information of participants is deleted within 24 hours of the game. Details of winners are the exception: they are kept 365 days. The game log (by ticket number only) and the records of the organizer, winners, Host and Co-host are kept 365 days.";
  /* ---- Game ID and the eleven statuses (pure) ---- */
  const STATUSES = {
    draft: { label: "Draft", tone: "grey" },
    pending: { label: "Published, payment pending", tone: "amber" },
    paid: { label: "Published and paid", tone: "green" },
    free: { label: "Published, Free up to 10 people", tone: "green" },
    overdue: { label: "Payment pending, start time passed", tone: "red" },
    live: { label: "Live now", tone: "red" },
    paused: { label: "Paused", tone: "amber" },
    completed: { label: "Completed", tone: "blue" },
    cancelled: { label: "Cancelled", tone: "grey" },
    refund: { label: "Cancelled, refund requested", tone: "amber" },
    deleted: { label: "Data deleted", tone: "grey" },
  };
  /** The one status of a game, from what the game's own info answer says (`raw`), plus facts from elsewhere (paused, refund, report sent, data deleted). */
  function statusOf(raw, facts, now) {
    const f = facts || {};
    if (f.deleted) return "deleted";
    if (raw && raw.cancelled) return f.refund ? "refund" : "cancelled";
    if (!raw || raw.draft) return "draft";
    const start = Number(raw.startMs) || 0, end = start + (Number(raw.gameMinutes) || 60) * 60000 + 600000;
    if (raw.unpaid === true) return raw.locked || (start && now >= start) ? "overdue" : "pending";
    if (f.completed || (start && now > end)) return "completed";
    if (f.paused) return "paused";
    if (start && now >= start) return "live";
    if (raw.demo) return "free";
    // 1.17.11 (UAT F4): a game counts as paid only when the server says so (`paid: true` in the info answer). A missing flag (for example an answer without the organizer key) is NOT read as paid.
    return raw.paid === true ? "paid" : "pending";
  }
  const STATUS_WORDS = {
    draft: "Saved as a draft. Nobody can join yet. Finish the steps and press Publish.",
    overdue: "Payment is pending and the start time has passed, so the game has not started. Pay now, change the date, or cancel it.",
    live: "Your game is live now. Your participants are playing.",
    paused: "Your game is paused. It continues when it is resumed.",
    completed: "Thank you for playing! The report was also sent to your email. The report link stops working 19 hours after the game, so save the PDF now.",
    cancelled: "This game was cancelled. Nothing is charged. You can make a copy of it any time.",
    refund: "This game was cancelled and a refund was requested. Please keep the Game ID for any question.",
    deleted: "The information of this game has been deleted. Only the Game ID and the payment record remain.",
  };
  const CANCELLED_CONSOLE = "This game was cancelled. A cancelled payment comes back as Moneypenny Credits, valid for 365 days; a wrong or double charge is refunded in full. You can make a copy of it any time."; // WO-10 (1.17.20): the owner's one refund sentence (D-06 A)
  const BANNER_KIND = { draft: "off", pending: "unpaid", paid: "paid", free: "paid", overdue: "overdue", live: "live", paused: "paused", completed: "done", cancelled: "off", refund: "paused", deleted: "off" };
  /** The one banner of a status. Pending and paid keep the owner's exact words (bannerOf); a free game reads like a paid one. */
  function statusBanner(status, startText) {
    const kind = BANNER_KIND[status] || "off";
    if (status === "pending") return { kind, text: BANNER_UNPAID };
    if (status === "paid") return { kind, text: bannerOf({ published: true, paid: true }, startText).text };
    if (status === "free") return { kind, text: "Congratulations, your game is on! It is Free up to 10 people. It will begin at " + startText + ". You can postpone or change it up to 5 minutes before the game begins." };
    if (status === "cancelled" && dash.viaConsole === true) return { kind, text: CANCELLED_CONSOLE }; // payments through the console: the refund is Moneypenny Credits (5 Dec 2026)
    return { kind, text: STATUS_WORDS[status] || "" };
  }

  /* ---- Ready check, publish warning, prizes handed over, what is happening (pure) ---- */
  const LIVE_OR_DONE = ["paid", "free", "live", "paused", "completed"];
  /** The Ready check: what must be true before the game starts (and two optional extras). `x` = { shared, status, prizesOk, rehearsals } */
  function readyItems(x) {
    const items = [
      { id: "link", label: "Game link shared with your participants", done: !!x.shared },
      { id: "pay", label: "Payment", done: LIVE_OR_DONE.includes(x.status) },
      { id: "prizes", label: "Prizes chosen", done: !!x.prizesOk },
    ];
    if (Array.isArray(x.rehearsals)) items.push({ id: "reh", label: "Rehearsal done", optional: true, done: x.rehearsals.some((c) => c.state === "done") });
    return items;
  }
  const readyAll = (items) => items.filter((i) => !i.optional).every((i) => i.done);
  /** Every prize line the game has a name for (a prize with no words would give the winner nothing). */
  const prizesNamed = (rewards) => Array.isArray(rewards) && rewards.length > 0 && rewards.every((r) => String(r.text || "").trim());
  /** Step 5 warning: a game that starts soon gives participants no time to join (the "published nine minutes late" lesson). */
  function startWarning(ms, now) {
    const min = Math.floor((ms - now) / 60000);
    if (!(ms > 0)) return "";
    if (min < 0) return "The start time has passed. Please go back to step 1 and choose a later time.";
    if (min < 30) return "Your game starts in " + min + (min === 1 ? " minute" : " minutes") + ". Your participants need time to join. Please send the game link right after you publish, or go back to step 1 and choose a later time.";
    return "";
  }
  /** What the winner of a prize is shown with: the ticket number first, then only the details that are held. */
  function winnerDetails(p) {
    const parts = [["Name", p.name], ["Employee, Associate, Vendor or Member ID", p.empId || p.employeeId], ["Email ID", p.email], ["Mobile", p.phone || p.mobile], ["Referred by", p.via || p.referredBy]].filter(([, v]) => v && String(v).trim());
    return parts.length ? parts.map(([k, v]) => k + ": " + v).join(" · ") : "No other details were given";
  }
  const prizeKey = (p) => [p.round || 1, p.pattern, p.ordinal || 1, p.seat].join("|");
  /** "Prizes: 3 won, 4 left" and the number handed over. */
  function prizeCounts(prizes, rewards) {
    const won = Array.isArray(prizes) ? prizes.length : 0, total = Array.isArray(rewards) ? rewards.length : 0;
    return { won, left: Math.max(0, total - won), given: (prizes || []).filter((p) => p.given).length };
  }
  /** "What is happening", in plain lines, from the game's own log. */
  function feedLines(g) {
    if (!g) return [];
    const out = [];
    if (g.people) out.push(g.people.joined + " joined" + (g.people.waiting ? ", " + g.people.waiting + " waiting for you" : "") + ".");
    for (const p of g.prizes || []) out.push((p.prize || "A prize") + " won by Ticket number " + p.ticket + ".");
    for (const l of g.lucky || []) out.push("Lucky draw " + (l.drawn ? "drawn: Ticket number" + (l.tickets.length === 1 ? " " : "s ") + l.tickets.join(", ") + "." : "not drawn yet."));
    for (const p of g.pauses || []) out.push("Paused by " + String(p.by).replace(/^The /, "the ").replace(/^A /, "a ") + (p.toMs ? "." : ", not resumed yet."));
    for (const w of g.warnings || []) out.push(String(w));
    return out;
  }
  const CLAIM_OK_MS = 15000;
  /** After a claim settles: first "Congratulations! The claim is correct.", then "<PRIZE> is gone. It has been won by Ticket N." (newest prize; `seenAt` is when this screen first saw it, 0 = already there when the page opened). */
  function claimLine(prize, label, seenAt, now) {
    if (!prize) return "";
    if (seenAt && now - seenAt < CLAIM_OK_MS) return "Congratulations! The claim is correct.";
    return label + " is gone. It has been won by Ticket " + prize.seat + ".";
  }
  const NEXT_LOCK_MS = 5000; // a second press inside 5 seconds counts as one
  const NEXT_TOAST = "Already called. Please wait a few seconds before the next number.";
  /** What the next-number control says: the timer words in Auto mode, the button in Manual mode, the wait while locked. */
  function nextControlText(mode, lockLeftMs) {
    if (mode !== "manual") return "Numbers are called automatically";
    return lockLeftMs > 0 ? "Wait " + Math.ceil(lockLeftMs / 1000) + " s" : "Press to Roll Out the Next Number";
  }
  /** Free practice runs: only a PAID game has them; a rehearsal never shows the people limit of the real game. */
  const REHEARSAL_LOCKED = "First publish your game and pay. This unlocks your 3 rehearsals.";
  function rehearsalCards(api) {
    const cards = api && Array.isArray(api.cards) ? api.cards : [1, 2, 3].map((n) => ({ n, state: "locked", reason: REHEARSAL_LOCKED }));
    return cards.map((c) => ({ n: c.n, state: c.state, id: c.id || "", reason: c.state === "locked" ? c.reason || REHEARSAL_LOCKED : "", dateMs: c.dateMs || 0 }));
  }
  const COMPLETED_NOTE = "All personal information of participants is deleted within 24 hours of the game. Details of winners are the exception: they are kept 365 days. The game log (by ticket number only) and the records of the organizer, winners, Host and Co-host are kept 365 days.";
  /** The Lucky draw as the game stores it: one break of kind "lucky" (it takes a break place and never picks the organizer, Hosts or Co-hosts). */
  const luckyBreaks = () => (G.lucky && prizes.lucky.on ? [{ kind: "lucky", title: prizeLine(prizes.lucky.gift, prizes.lucky.other, prizes.lucky.worth, prizes.cur) || "Lucky draw", winners: Number(prizes.lucky.n) || 1 }] : []);
  const registry = {}; // step number -> function(el, ctx) that draws the step body (each step adds its own)

  const api = { COPY, STEPS, canOpen, nextAfter, dashboardOpen, badWords, registry, OCC, ZONES, wallToMs, todayIn, timeOptions, elsewhere, gameName, whenProblems, clockIn, CARDS, money, packChoices, audienceSettings, whoProblems, housesOf, tagsOf, GIFTS, prizeLine, defaultPrizes, defaultBumper, buildRewards, prizeProblems, breakMax, brandNameClean, linkKind, brandProblems, breakProblems, buildBrandPatch, contactProblems, readBack, readyItems, readyAll, prizesNamed, startWarning, winnerDetails, prizeKey, prizeCounts, feedLines, nextControlText, rehearsalCards, NEXT_LOCK_MS, NEXT_TOAST, REHEARSAL_LOCKED, luckyBreaks, bannerOf, gameLink, boardLink, shareMessage, claimedCount, BANNER_UNPAID, waitColumns, waitLabel, STATUSES, statusOf, statusBanner, claimLine, CLAIM_OK_MS, sampleTickets };
  if (typeof window !== "undefined") window.ZFLOW = api;
  if (typeof module !== "undefined") module.exports = api;
  if (typeof document === "undefined") return;
  const q = new URLSearchParams(location.search);
  if (q.get("flow") !== "new") return;

  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (k === "text") e.textContent = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); }
    for (const k of kids.flat()) if (k != null) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  };
  const state = { done: {}, open: 1, info: null };
  const app = document.getElementById("app");
  function scrollTo(id) { const t = document.getElementById(id); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", block: "start" }); }

  function draw() {
    app.replaceChildren();
    app.append(el("p", { class: "zf-top", role: "note", text: COPY.top }));
    if (state.eid) app.append(idBar());
    // G-02: while the saved game is read, a line says so and Save waits, so blanks are not written over it
    const late = state.view !== "dash" && (state.loading || state.loadError);
    if (late) {
      app.append(el("p", { class: "zf-msg", role: "status", id: "zf-loading", text: state.loading ? "Loading your saved game\u2026" : "Your saved game could not be read. Check each answer before you save it." }));
      if (state.loadError) app.append(el("button", { type: "button", class: "zf-add", id: "zf-reload", onclick: () => openSaved(RETRY_MS.length) }, "Try again"));
    }
    const bar = el("ol", { class: "zf-bar", "aria-label": "Steps" });
    for (const s of STEPS) {
      const ok = canOpen(s.n, state.done), cur = state.open === s.n;
      bar.append(el("li", {}, el("button", { type: "button", class: "zf-pill" + (cur ? " cur" : "") + (state.done[s.n] ? " done" : ""), "data-step": String(s.n), ...(ok ? {} : { disabled: "" }), ...(cur ? { "aria-current": "step" } : {}), onclick: () => { state.view = "steps"; state.open = s.n; draw(); scrollTo("zf-sec" + s.n); } }, el("b", { text: String(s.n) }), " ", s.name, s.optional ? el("i", { text: " (optional)" }) : null)));
    }
    const open = dashboardOpen(state.info);
    bar.append(el("li", {}, el("button", { type: "button", class: "zf-pill zf-dash" + (state.view === "dash" ? " cur" : ""), id: "zf-dash", ...(open ? { onclick: () => { state.view = "dash"; draw(); refreshDash(); } } : { disabled: "", title: COPY.dashLocked }) }, COPY.dash, open ? null : el("i", { text: " · " + COPY.dashLocked }))));
    app.append(bar);
    if (state.view === "dash" && dashboardOpen(state.info)) { app.append(dashboard()); return; }
    for (const s of STEPS) {
      const sec = el("section", { class: "zf-sec" + (state.open === s.n ? " open" : ""), id: "zf-sec" + s.n, "aria-labelledby": "zf-h" + s.n });
      const nb = s.n === 1 && api.recheck1 ? api.recheck1() : 0; // 1.17.4: the step heading says how many answers to recheck
      sec.append(el("h2", { id: "zf-h" + s.n, ...(nb ? { class: "zf-qhead" } : {}), text: s.n + ". " + s.name }, nb ? el("span", { class: "zc-qm zc-qm-bad zc-qm-head" }, el("span", { "aria-hidden": "true", text: "✗" }), " " + nb + " to recheck") : null));
      if (state.open === s.n) {
        const body = el("div", { class: "zf-body" });
        if (registry[s.n]) registry[s.n](body, { state, done, redraw: draw }); else body.append(el("p", { class: "zf-soon", text: COPY.soon }));
        body.append(stepNav(s.n));
        sec.append(body);
      }
      app.append(sec);
    }
    if (state.loading) for (const b of app.querySelectorAll(".zf-go")) if (!b.disabled) { b.disabled = true; b.setAttribute("data-late", ""); }
  }
  /* G-06 (CHG-CORP_TAMBOLA-20270102-G06, 2 Jan 2027): Back and Next in the same place under every step. They only move between steps: each step's own Save button
     still saves, and what was typed stays on the page. Next opens only when this step has been saved (Brand & Breaks is optional), so nothing is skipped by mistake. */
  function stepNav(n) {
    const row = el("div", { class: "zf-stepnav", style: "display:flex;justify-content:space-between;gap:12px;margin-top:16px" });
    const go = (to) => { state.view = "steps"; state.open = to; draw(); scrollTo("zf-sec" + to); };
    const me = STEPS.find((x) => x.n === n), ready = (state.done[n] || (me && me.optional)) && canOpen(n + 1, state.done);
    row.append(n > 1 ? el("button", { type: "button", class: "zf-add", id: "zf-back", onclick: () => go(n - 1) }, "Back") : el("span", {}));
    if (n < STEPS.length) row.append(el("button", { type: "button", class: "zf-add", id: "zf-nextstep", ...(ready ? { onclick: () => go(n + 1) } : { disabled: "", title: "Save this step first" }) }, "Next"));
    return row;
  }
  /** Called by a step when it has saved: mark it done and move on to the next step, scrolling to it. */
  function done(n, skipped) {
    state.done[n] = true;
    if (!skipped) rebase(n); // G-02: what was just saved is no longer an unsaved change
    rememberDone(); keepSoon();
    if (n === 5 && dashboardOpen(state.info)) { state.view = "dash"; draw(); refreshDash(); return; }
    const nx = nextAfter(n, state.done);
    if (nx) state.open = nx;
    draw();
    if (nx) scrollTo("zf-sec" + nx);
  }
  /* ---- talking to the game service (same sign-in key as the current console) ---- */
  const BASE = (q.get("api") || "").replace(/\/$/, "");
  const secret = () => { try { return (window.CTK ? window.CTK.get("ctz-org") : sessionStorage.getItem("ctz-org")) || ""; } catch { return ""; } };
  { const k = q.get("k"); if (k && /^ct[hcak]_[0-9a-f]{48}$/.test(k)) { try { if (window.CTK) window.CTK.set("ctz-org", k); else sessionStorage.setItem("ctz-org", k); q.delete("k"); const rest = q.toString(); window.history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "")); } catch { /* the page then asks for the link again */ } } } // a sign-in link from the current console (?k=...) works here too
  state.eid = q.get("e") || "";
  async function call(method, path, body) {
    const r = await fetch(BASE + path, { method, headers: { "content-type": "application/json", "x-organizer": secret() }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || "Could not do that. Please try again."), { status: r.status });
    return j;
  }
  const randId = () => "E" + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
  api.call = call;

  /* ---- Step 1 ---- */
  const form = { occ: typeof G.occasionDefault === "string" ? G.occasionDefault : "Team party", oname: "", date: "", time: "", zone: "Asia/Kolkata", zoneOther: "" };
  api.form = form;
  /* Question marks (Housie 1.17.4, owner 5 Dec 2026): after a Save found an answer wrong, that question shows a maroon "Please recheck" and one line saying
     what to fix (form.bad); the cross goes the moment that answer changes. "Completed" shows only for an answer that was saved (form.saved) and is unchanged:
     never before a Save, never after a Save the server refused, never once the answer was changed after the save. */
  const occPart = (f) => JSON.stringify([f.occ, f.occ === "Other" ? String(f.oname || "").replace(/\s+/g, " ").trim() : ""]);
  const whenPart = (f) => JSON.stringify([f.date, f.time, f.zone, f.zone === OTHER_ZONE ? f.zoneOther : ""]);
  form.bad = {}; form.saved = null;
  const occBadWord = /occasion|name for your game/;
  /** Which question a refusal of the server is about (a 400 about the start), or "" (the message only). */
  const serverQ1 = (e) => (e && e.status === 400 && /start|day and time|30 days|days from|too far/i.test(String(e.message || "")) ? "when" : e && e.status === 400 && /name/i.test(String(e.message || "")) ? "occ" : "");
  api.recheck1 = () => Object.keys(form.bad).filter((k) => form.bad[k]).length;
  registry[1] = (box) => {
    const now = Date.now(), zone = form.zone === OTHER_ZONE ? form.zoneOther : form.zone, okZone = !!zone && validZone(zone);
    const msg = el("p", { class: "zf-msg", role: "status", id: "zf-msg1" });
    const redo = () => { const a = document.activeElement, keep = a && a.id, s = a && typeof a.selectionStart === "number" ? [a.selectionStart, a.selectionEnd] : null; draw(); if (keep) { const k = document.getElementById(keep); if (k) { k.focus(); if (s && k.setSelectionRange) { try { k.setSelectionRange(s[0], s[1]); } catch {} } } } };
    const change = (q) => { if (form.bad[q]) { delete form.bad[q]; return true; } return false; }; // the answer changed: its cross goes
    box.append(el("p", { class: "zf-lead", text: "Choose when your game begins. People can join from any location." }));
    const occ = el("div", { class: "zf-chips", role: "radiogroup", "aria-label": "Occasion" });
    for (const o of OCC) occ.append(el("button", { type: "button", role: "radio", class: "zf-chip" + (form.occ === o ? " on" : ""), "aria-checked": String(form.occ === o), "data-occ": o, onclick: () => { if (form.occ !== o) change("occ"); form.occ = o; redo(); } }, occLabel(o)));
    // G-07 (CHG-CORP_TAMBOLA-20270102-G07, 2 Jan 2027): three common occasions first, the rest behind "More occasions", so a phone screen is not a wall of choices. The chosen one always stays visible.
    if (!form.moreOcc && OCC.length > 4) {
      Array.from(occ.children).slice(3).forEach((c) => { if (c.getAttribute("data-occ") !== form.occ) c.style.display = "none"; });
      occ.append(el("button", { type: "button", class: "zf-add", id: "zf-occ-more", onclick: () => { form.moreOcc = true; redo(); } }, "More occasions"));
    }
    const okNow = { occ: !!form.saved && state.done[1] && occPart(form) === form.saved.occ, when: !!form.saved && state.done[1] && whenPart(form) === form.saved.when };
    const mark = (id) => (form.bad[id] ? el("span", { class: "zc-qm zc-qm-bad", "data-qm": id }, el("span", { "aria-hidden": "true", text: "✗" }), " Please recheck") : okNow[id] ? el("span", { class: "zc-qm zc-qm-ok", "data-qm": id }, el("span", { "aria-hidden": "true", text: "✓" }), " Completed") : null);
    const head = (t, id) => { const h = el("h3", { class: "zf-qhead" }, t); const m = mark(id); if (m) h.append(m); return h; };
    const why = (id) => (form.bad[id] ? el("p", { class: "zc-qbad", id: "qbad-" + id, role: "alert", text: form.bad[id] }) : null);
    box.append(head("What is the occasion?", "occ")); { const w = why("occ"); if (w) box.append(w); } box.append(occ);
    if (form.occ === "Other") box.append(el("label", { for: "zf-oname", text: "Write the occasion (it becomes the name of your game)" }), el("input", { id: "zf-oname", type: "text", maxlength: "40", value: form.oname, oninput: (e) => { form.oname = e.target.value; if (change("occ")) redo(); } }));
    if (!okZone) { box.append(el("p", { class: "zf-msg", text: "Choose a time zone to see the times." })); }
    const zsel = el("select", { id: "zf-zone", "aria-label": "Time zone", onchange: (e) => { form.zone = e.target.value; form.time = ""; change("when"); redo(); } });
    for (const z of ZONES) zsel.append(el("option", { value: z.id, ...(form.zone === z.id ? { selected: "" } : {}) }, z.label));
    zsel.append(el("option", { value: OTHER_ZONE, ...(form.zone === OTHER_ZONE ? { selected: "" } : {}) }, "Other"));
    const day = el("input", { id: "zf-date", type: "date", value: form.date, ...(okZone ? { min: todayIn(now, zone) } : {}), onchange: (e) => { form.date = e.target.value; form.time = ""; change("when"); redo(); } });
    const tsel = el("select", { id: "zf-time", "aria-label": "Time", onchange: (e) => { form.time = e.target.value; change("when"); redo(); } }, el("option", { value: "" }, "Choose a time"));
    if (okZone && form.date) for (const t of timeOptions(form.date, zone, now)) tsel.append(el("option", { value: t.t, ...(t.passed ? { disabled: "" } : {}), ...(form.time === t.t ? { selected: "" } : {}) }, t.t));
    box.append(head("Which day and time?", "when")); { const w = why("when"); if (w) box.append(w); } box.append(el("label", { for: "zf-date", text: "Day" }), day, el("label", { for: "zf-time", text: "Time" }), tsel, el("label", { for: "zf-zone", text: "Time zone" }), zsel);
    if (form.zone === OTHER_ZONE) box.append(el("label", { for: "zf-zone2", text: "Time zone name, for example Asia/Tokyo" }), el("input", { id: "zf-zone2", type: "text", value: form.zoneOther, onchange: (e) => { form.zoneOther = e.target.value.trim(); change("when"); redo(); } }));
    if (okZone && form.date && form.time) {
      const ms = wallToMs(form.date, form.time, zone);
      box.append(el("div", { class: "zf-else", id: "zf-else" }, el("b", { text: "What time it is for people elsewhere" }), el("ul", {}, elsewhere(ms, zone).map((x) => el("li", { text: x })))));
    }
    /** After a failed Save: scroll to the first wrong question and put the keyboard on its control. */
    const goBad = () => { const q = form.bad.occ ? "occ" : "when", line = document.getElementById("qbad-" + q); if (!line) return; try { if (line.scrollIntoView) line.scrollIntoView({ block: "center", behavior: "auto" }); } catch {} const t = q === "occ" ? (form.occ === "Other" && document.getElementById("zf-oname")) || document.querySelector('#zf-sec1 [data-occ]') : (!form.date || /30 days|days from|too far/i.test(String(form.bad.when || "")) ? document.getElementById("zf-date") : document.getElementById("zf-time")); /* too far ahead is fixed in the day box, a passed time in the time box */ if (t && t.focus) t.focus(); };
    const go = el("button", { type: "button", class: "zf-go", id: "zf-save1", onclick: async () => {
      const bad = whenProblems(form, Date.now());
      form.bad = {};
      if (bad.length) { for (const p of bad) { const q = occBadWord.test(p) ? "occ" : "when"; if (!form.bad[q]) form.bad[q] = p; } draw(); goBad(); const m1 = document.getElementById("zf-msg1"); if (m1) m1.textContent = bad[0]; return; }
      go.disabled = true; msg.textContent = "Saving…";
      const sentOcc = occPart(form), sentWhen = whenPart(form);
      try {
        const z = form.zone === OTHER_ZONE ? form.zoneOther : form.zone, ms = wallToMs(form.date, form.time, z), name = gameName(form.occ, form.oname);
        const startRound = window.ZG.roundAt(ms);
        if (state.eid) await call("PATCH", `/api/z/${state.eid}/settings`, { name, startRound });
        else { const id = randId(); await call("POST", "/api/z", { id, name, startRound, callSeconds: G.callSeconds, cap: 10, verify: "id" }); state.eid = id; holdTickets(1); /* a game made here starts with 1 ticket */ try { window.history.replaceState(null, "", location.pathname + "?flow=new&e=" + id); } catch {} }
        state.when = { ms, zone: z };
        form.saved = { occ: sentOcc, when: sentWhen }; // what was really saved: "Completed" while the answers still equal it
        done(1);
      } catch (e) {
        // a refused Save never shows "Completed": form.saved still holds what was saved before (if anything), which the changed answers no longer equal
        const q = serverQ1(e); if (q) form.bad[q] = e.message;
        draw(); if (q) goBad(); const m1 = document.getElementById("zf-msg1"); if (m1) m1.textContent = e.message; const g1 = document.getElementById("zf-save1"); if (g1) g1.disabled = false;
      }
    } }, "Save and continue");
    box.append(msg, go);
  };

  /* ---- Step 2 ---- */
  const who = { card: "people", upTo: 0, how: "self", per: 4 };
  // OWNER RULE (20 Nov 2026), the invite screen: invite people with ONLY an ID (employee, associate, vendor or customer ID). No name, no mobile number, no e-mail.
  // The screen text below is the owner's, word for word: do not reword it. One ID per line; PDF and CSV uploads stay; a visible "Paste a list" button.
  // IDs are cleaned the same way everywhere (upload, join, approval, matching): every character that is not a letter or a number is dropped, then capitals. A-1101, A 1101 and A/1101 are ONE ID.
  // An ID that is not on the list waits for the organizer's yes or no. The list and all IDs are deleted within 24 hours after the game ends. A winner's ID is kept 365 days in the winners' record. Notes: marketing-ledger plans/ID-INVITE-AND-ARCHITECTURE-RULES-2026-11-20.md
  /** Owner text, 20 Nov 2026: invite people with just an ID. Word for word. */
  const ID_INVITE_LINES = ["Invite people with just an ID", "No names or personal details are needed.", "Just upload or paste the IDs of the people you want to invite: employee ID, associate ID, vendor ID or customer ID, whichever you use.", "Your invitee opens the game link and enters their ID. If it is on your list, they join and play. If it is not, you get a request to approve or decline.", "The list and all IDs are deleted within 24 hours after the game ends. A winner's ID is kept 365 days in the winners' record."];
  /** One ID per line (a comma or a tab also separates). The game cleans them: A-1101, A 1101 and A/1101 are the same ID. */
  const PASTE_PART = 200; // people.ts MAX_ADD_BATCH
  const idsOf = (text) => Array.from(new Set(String(text || "").split(/[\r\n,;\t]+/).map((x) => x.trim()).filter(Boolean)));
  /* G-16 (CHG-CORP_TAMBOLA-20270102-G16, 2 Jan 2027): the ID list can also come from a CSV file (Excel: Save as CSV). The file is read in this browser only
     and its IDs are put in the box, so the organizer checks them and presses "Add to your list" as before. A file with one column is read as it is.
     A file with more columns is read only when a heading says which column holds the IDs; otherwise nothing is loaded, so names or serial numbers
     are never taken as IDs by guesswork. */
  const FILE_MAX = 2 * 1024 * 1024;
  const FILE_UNCLEAR = "The ID column is not clear in that file. Please give that column the heading Employee ID (or Associate ID, Vendor ID, Member ID or Customer ID), or keep only the ID column, then choose the file again.";
  /** CSV rows with quoted cells kept whole ("Rao, Asha" is one cell). The first row decides the separator: tab, semicolon or comma. */
  function fileRows(text) {
    const t = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const bare = t.replace(/"(?:[^"]|"")*"/g, "Q"), first = bare.split("\n").find((l) => l.trim()) || "";
    const sepIn = (s) => ["\t", ";", ","].find((c) => s.includes(c));
    const sep = sepIn(first) || sepIn(bare) || ",";
    const rows = [[""]];
    let quoted = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i], row = rows[rows.length - 1], k = row.length - 1;
      if (quoted) { if (c !== '"') row[k] += c; else if (t[i + 1] === '"') { row[k] += c; i++; } else quoted = false; }
      else if (c === '"' && !row[k].trim()) quoted = true;
      else if (c === sep) row.push("");
      else if (c === "\n") rows.push([""]);
      else row[k] += c;
    }
    return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
  }
  /** A heading in plain small letters: "Emp. ID *" and "Employee_ID (required)" both become a simple form. */
  const plainHead = (h) => String(h || "").toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const NAMED_ID = /^((employee|emp|associate|vendor|member|customer|staff) ?(id|ids|no|number|numbers|code|codes|id no|id number)|employee associate vendor or member ids?)$/;
  const BARE_ID = /^ids?$/;
  const LONE_HEAD = /^(no|number|code|codes)$/; // a heading only when the file has one column
  const NOT_ID = /^((employee |emp |associate |vendor |member |customer |staff |full |first |last )?name|e ?mail( id| address)?|(mobile|phone)( no| number)?|(s|sr|sl|serial)( ?no| number)?)$/;
  /** The list of IDs in the file, or null when it is not clear which column holds them. */
  function idsFromFile(text) {
    const rows = fileRows(text);
    if (!rows.length) return [];
    const head = rows[0].map(plainHead);
    const width = rows.reduce((w, r) => { let n = r.length; while (n && !r[n - 1]) n--; return Math.max(w, n); }, 0);
    let col = 0, skip = 0;
    if (width > 1) {
      let found = head.map((h, i) => (NAMED_ID.test(h) ? i : -1)).filter((i) => i >= 0);
      if (!found.length) found = head.map((h, i) => (BARE_ID.test(h) ? i : -1)).filter((i) => i >= 0);
      if (found.length !== 1) return null;
      col = found[0]; skip = 1;
    } else {
      const h = head.find(Boolean) || "";
      if (NOT_ID.test(h)) return null;
      if (NAMED_ID.test(h) || BARE_ID.test(h) || LONE_HEAD.test(h)) skip = 1;
    }
    return rows.slice(skip).map((r) => r[col] || "").filter(Boolean);
  }
  api.idsFromFile = idsFromFile;
  function fileParts(ta, said) {
    const pick = el("input", { type: "file", id: "zf-file", accept: ".csv,.txt,text/csv,text/plain", "aria-label": "Choose a CSV file of IDs", onchange: (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > FILE_MAX || /\.xlsx?$/i.test(f.name)) { said.textContent = "Please choose a CSV file under 2 MB. In Excel, use Save as and pick CSV."; return; }
      f.text().then((t) => {
        const ids = idsFromFile(t);
        e.target.value = ""; // so that the same file, once corrected, can be chosen again
        if (!ids) { said.textContent = FILE_UNCLEAR; return; }
        if (!ids.length) { said.textContent = "No ID was found in that file."; return; }
        ta.value = ids.join("\n"); who.pasted = ta.value;
        said.textContent = ids.length + (ids.length === 1 ? " ID was" : " IDs were") + " read from the file. Please check, then press Add to your list.";
      }).catch(() => { said.textContent = "That file could not be read."; });
    } });
    const sample = el("a", { class: "zf-link", id: "zf-sample", download: "id-list-sample.csv", href: "data:text/csv;charset=utf-8," + encodeURIComponent("ID\nA-1101\nA-1102\nA-1103\n") }, "Download a sample file");
    return [el("p", { class: "zf-small", text: "Or choose a CSV file with the IDs in one column. If the file has more columns, give the ID column the heading Employee ID." }), pick, sample];
  }
  api.who = who;
  registry[2] = (box) => {
    if (!state.packs) { fetch(BASE + "/api/z/ai-manifest").then((r) => r.json()).then((j) => { state.packs = j.packs || []; draw(); }).catch(() => { state.packs = []; draw(); }); box.append(el("p", { text: "Loading the sizes…" })); return; }
    const choices = packChoices(state.packs);
    if (!who.upTo) who.upTo = choices[0].upTo; // the smallest size is already chosen for you
    const msg = el("p", { class: "zf-msg", role: "status", id: "zf-msg2" });
    box.append(el("p", { class: "zf-lead", text: "You choose who the game is for. The system takes care of the rest." }));
    box.append(el("section", { class: "zf-idinvite", id: "zf-idinvite" }, el("h3", { text: ID_INVITE_LINES[0] }), ID_INVITE_LINES.slice(1).map((t) => el("p", { text: t }))));
    const cards = el("div", { class: "zf-cards", role: "radiogroup", "aria-label": "Who is this game for" });
    for (const c of CARDS) cards.append(el("button", { type: "button", role: "radio", class: "zf-card" + (who.card === c.id ? " on" : ""), "aria-checked": String(who.card === c.id), "data-card": c.id, onclick: () => { who.card = c.id; draw(); } }, el("b", { text: c.name }), el("span", { text: c.line })));
    box.append(cards);
    box.append(el("p", { class: "zf-small", id: "zf-how", text: "Anybody who is not on your list waits for you. You let each person in from the Game dashboard." }));
    if (who.card !== "people") { const ps = el("select", { id: "zf-per", "aria-label": "How many people each person can invite", onchange: (e) => { who.per = Number(e.target.value); draw(); } }); for (let i = 1; i <= 10; i++) ps.append(el("option", { value: String(i), ...(who.per === i ? { selected: "" } : {}) }, String(i))); ps.value = String(who.per); box.append(el("label", { for: "zf-per", text: "How many people can each person invite? (1 to 10)" }), ps); }
    const pasteMsg = el("p", { class: "zf-small", id: "zf-paste-msg", role: "status" });
    box.append(el("button", { type: "button", class: "zf-add", id: "zf-paste-open", style: "display:block;width:fit-content;margin:8px 0;", onclick: () => { who.paste = !who.paste; draw(); } }, "Paste a list"));
    if (who.paste) {
      const ta = el("textarea", { id: "zf-paste", style: "display:block;width:100%;max-width:32rem;margin:8px 0;", rows: "6", "aria-label": "IDs, one on each line", placeholder: "One ID on each line" }); ta.value = who.pasted || ""; ta.oninput = (e) => { who.pasted = e.target.value; };
      // REG-S0429: only IDs are added here, so the sentence the server records is shown with the box
      if (window.CBConsent && window.CBConsent.listVersion) { const said = el("div", { id: "zf-paste-consent" }); said.innerHTML = window.CBConsent.html("K6ID"); box.append(said); }
      box.append(ta, ...fileParts(ta, pasteMsg), el("button", { type: "button", class: "zf-add", id: "zf-paste-go", style: "display:block;width:fit-content;margin:8px 0;", onclick: async () => {
        const ids = idsOf(who.pasted); if (!ids.length) { pasteMsg.textContent = "Please paste at least one ID."; return; }
        if (!state.eid) { pasteMsg.textContent = "Please save step 1 first."; return; }
        pasteMsg.textContent = "Adding…";
        /* K6 (the right to use these names and numbers) is part of the Terms notice: the server refuses the call without it (people.ts, consentMissing). Same as zc.js addPeople. */
        const C = window.CBConsent, consent = C && typeof C.payload === "function" ? C.payload(null, C.listVersion ? "K6ID" : "K6") : { v: C && C.version, boxes: ["A"], notice: true };
        let added = 0, dup = 0, why = "";
        try {
          await call("PATCH", `/api/z/${state.eid}/settings`, audienceSettings(who.card, who.upTo, who.per)); rebase(2); // a new game holds 10 people until a size is saved: the chosen size goes first, or a list over 10 is refused ("This game is for 10 people")
          for (let i = 0; i < ids.length; i += PASTE_PART) { // the server takes up to 200 people in one call; a longer list goes in parts, as zc.js does
            const r = await call("POST", `/api/z/${state.eid}/people`, { consent, people: ids.slice(i, i + PASTE_PART).map((empId) => ({ empId })) });
            added += typeof r.added === "number" ? r.added : Math.min(PASTE_PART, ids.length - i); dup += Number(r.duplicates) || 0;
            if (!why && r.invalid && r.invalid[0] && r.invalid[0].why) why = String(r.invalid[0].why);
          }
        } catch (e) { pasteMsg.textContent = (added ? added + (added === 1 ? " ID was added before this problem. " : " IDs were added before this problem. ") : "") + e.message; return; }
        who.pasted = ""; who.paste = false; who.added = added; who.dup = dup; who.why = why; draw();
      } }, "Add to your list"));
    }
    box.append(pasteMsg);
    if (who.added != null) pasteMsg.textContent = who.added + (who.added === 1 ? " ID was added to your list." : " IDs were added to your list."); // the server's reason is never thrown away: a row that was refused says why
    if (who.added != null && who.dup) pasteMsg.textContent += " " + who.dup + (who.dup === 1 ? " was already on your list." : " were already on your list.");
    if (who.added != null && who.why) pasteMsg.textContent += " " + who.why;
    box.append(el("h3", { text: "How big is your game?" }));
    const sel = el("select", { id: "zf-size", "aria-label": "Size of your game", onchange: (e) => { who.upTo = Number(e.target.value); draw(); } });
    for (const k of choices) sel.append(el("option", { value: String(k.upTo), ...(who.upTo === k.upTo ? { selected: "" } : {}) }, k.label));
    box.append(sel);
    const go = el("button", { type: "button", class: "zf-go", id: "zf-save2", onclick: async () => {
      const bad = whoProblems(who, choices);
      if (bad.length) { msg.textContent = bad[0]; return; }
      if (!state.eid) { msg.textContent = "Please save step 1 first."; return; }
      go.disabled = true; msg.textContent = "Saving…";
      try { await call("PATCH", `/api/z/${state.eid}/settings`, audienceSettings(who.card, who.upTo, who.per)); done(2); }
      catch (e) { go.disabled = false; msg.textContent = e.message; }
    } }, "Save and continue");
    box.append(msg, go);
  };

  /* ---- Step 3 ---- */
  const prizes = { tix: 1, known: false, cur: "INR", sel: null, bumper: defaultBumper(), lucky: defaultBumper() };
  api.prizes = prizes;
  /** 1.15.0 audit fix: ONE source of truth for the ticket count, resolved at the moment of saving. prizes.saved = what the game holds; prizes.tix = what the screen shows (a chip the Host pressed and has not saved yet: prizes.touched).
      No step may send a count it only drew earlier. A count is sent only when the Host chose it on the Prizes step, or it is the count the game holds; if that cannot be read, none is sent and the game keeps its own. */
  let heldRev = 0; // an answer that started before a newer save, or for another game, is ignored
  function holdTickets(n) { heldRev++; prizes.tix = prizes.saved = n; prizes.known = true; prizes.touched = false; }
  const loadTickets = () => { const eid = state.eid, rev = heldRev; return call("GET", `/api/z/${eid}/info`).then((i) => { const t = Number(i && i.tickets); if (eid === state.eid && rev === heldRev && G.tickets.indexOf(t) >= 0) { prizes.saved = t; prizes.known = true; if (!prizes.touched) prizes.tix = t; } }); };
  /** The count the game holds, read again now for a game that offers 3 tickets (it may have been changed elsewhere). null = not known: send no count. Other games make no extra call. */
  async function resolveTickets() {
    if (G.tickets.indexOf(3) < 0) return prizes.saved || prizes.tix;
    if (state.eid && secret()) { try { await loadTickets(); } catch { return null; } }
    return prizes.known ? prizes.saved || prizes.tix : null;
  }
  api.holdTickets = holdTickets; api.resolveTickets = resolveTickets;
  registry[3] = (box) => {
    const houses = housesOf(window.ZG);
    if (!prizes.sel) prizes.sel = defaultPrizes(houses); // the usual prizes are already ticked for you
    const msg = el("p", { class: "zf-msg", role: "status", id: "zf-msg3" });
    box.append(el("p", { class: "zf-lead", text: "Tick the prizes you want to give. Prizes are gifts." }));
    if (G.tickets.length > 1) box.append(el("h3", { text: "How many tickets does each participant get?" }));
    const tx = el("div", { class: "zf-chips", role: "radiogroup", "aria-label": "Tickets per participant" });
    for (const n of G.tickets) tx.append(el("button", { type: "button", role: "radio", class: "zf-chip" + (prizes.tix === n ? " on" : ""), "aria-checked": String(prizes.tix === n), "data-tix": String(n), onclick: () => { prizes.tix = n; prizes.touched = true; draw(); } }, n + (n === 1 ? " ticket" : " tickets")));
    if (G.tickets.length > 1) box.append(tx);
    box.append(el("label", { for: "zf-cur", text: "Currency for “Worth up to” (it stays for every prize)" }));
    const cs = el("select", { id: "zf-cur", onchange: (e) => { prizes.cur = e.target.value; draw(); } });
    for (const c of CURRENCIES) cs.append(el("option", { value: c[0], ...(prizes.cur === c[0] ? { selected: "" } : {}) }, c[0] === "USD" ? "US$" : c[1].trim() + " " + c[0])); // 1.17.7 fix (B-4): never the letters "USD" on screen
    box.append(cs);
    const rowFor = (key, title, how, h, extra, maxN) => {
      const row = el("div", { class: "zf-prize" + (h.on ? " on" : ""), "data-house": key });
      const tags = extra ? [] : tagsOf(key);
      row.append(el("label", { class: "zf-tick" }, el("input", { type: "checkbox", id: "zf-tick-" + key, ...(h.on ? { checked: "" } : {}), onchange: (e) => { h.on = e.target.checked; draw(); } }), " ", el("b", { text: title }), tags.length ? el("span", { class: "zf-tag", text: " " + tags.join(" ") }) : null, el("small", { text: how })));
      if (h.on) {
        const nsel = el("select", { id: "zf-n-" + key, "aria-label": "How many times " + title + " can be won", onchange: (e) => { h.n = Number(e.target.value); draw(); } });
        for (let i = 1; i <= (extra ? 10 : maxN || 5); i++) nsel.append(el("option", { value: String(i), ...(h.n === i ? { selected: "" } : {}) }, String(i)));
        const gsel = el("select", { id: "zf-g-" + key, "aria-label": "The prize for " + title, onchange: (e) => { h.gift = e.target.value; draw(); } });
        for (const g of [...GIFTS, OTHER_GIFT]) gsel.append(el("option", { value: g, ...(h.gift === g ? { selected: "" } : {}) }, g));
        row.append(el("div", { class: "zf-fields" }, el("label", { for: "zf-n-" + key, text: "This prize can be won (times)" }), nsel, el("label", { for: "zf-g-" + key, text: "The prize" }), gsel,
          h.gift === OTHER_GIFT ? el("input", { type: "text", id: "zf-o-" + key, maxlength: "60", "aria-label": "Write the prize", value: h.other, oninput: (e) => { h.other = e.target.value; } }) : null,
          el("label", { for: "zf-w-" + key, text: "Worth up to (optional)" }), el("span", { class: "zf-money" }, symbolOf(prizes.cur) + " ", el("input", { type: "text", inputmode: "numeric", id: "zf-w-" + key, value: h.worth, oninput: (e) => { h.worth = e.target.value; } }))));
      }
      return row;
    };
    if (!houses.length) box.append(el("p", { class: "zf-small", text: "This game has no prizes to choose." }));
    const rowOfHouse = (h) => rowFor(h.id, h.label, h.how, prizes.sel[h.id] || (prizes.sel[h.id] = { on: false, n: 1, gift: GIFTS[0], other: "", worth: "" }), false, Math.min(5, Number(h.max) || 5));
    const moreHouses = houses.filter((h) => h.id === "unlucky");
    for (const h of houses.filter((x) => x.id !== "unlucky")) box.append(rowOfHouse(h));
    if (moreHouses.length || G.lucky) {
      box.append(el("h3", { text: "More prizes" }));
      for (const h of moreHouses) box.append(rowOfHouse(h));
      if (G.lucky) box.append(rowFor("lucky", "Lucky draw", "One or more tickets are picked at random. The organizer, Hosts and Co-hosts are never picked.", prizes.lucky, false, 5));
    }
    if (G.bumper && prizes.tix === 2) {
      box.append(el("h3", { text: "Two-ticket prizes" }));
      box.append(rowFor("bumper", "Super Bumper House", "Mark all 30 numbers of your two tickets together. Up to 10 winners.", prizes.bumper, true));
    }
    const go = el("button", { type: "button", class: "zf-go", id: "zf-save3", onclick: async () => {
      const bad = prizeProblems(prizes.sel, prizes.bumper, prizes.tix, houses);
      if (!bad.length && G.lucky && prizes.lucky.on && !prizeLine(prizes.lucky.gift, prizes.lucky.other, prizes.lucky.worth, "INR")) bad.push("Please write the prize for the Lucky draw.");
      if (bad.length) { msg.textContent = bad[0]; return; }
      if (!state.eid) { msg.textContent = "Please save step 1 first."; return; }
      go.disabled = true; msg.textContent = "Saving…";
      try { const send = prizes.touched ? prizes.tix : await resolveTickets(); await call("PATCH", `/api/z/${state.eid}/settings`, { ...(send ? { tickets: send } : {}), rewards: buildRewards(prizes.sel, prizes.bumper, prizes.tix, prizes.cur), ...(G.lucky ? { breaks: buildBrandPatch(brandForm, prizes.tix).breaks.concat(luckyBreaks()) } : {}) }); if (send) holdTickets(send); done(3); }
      catch (e) { go.disabled = false; msg.textContent = e.message; }
    } }, "Save and continue");
    box.append(msg, go);
  };

  /* ---- Step 4 ---- */
  const brandForm = { brand: { name: "", color: "", logo: "" }, breaks: [] };
  api.brandForm = brandForm;
  /** Shrinks the chosen picture in the browser to at most 30 KB (same numbers as the current console and the game's own limits). */
  async function fitLogo(file) {
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error("bad")); r.readAsDataURL(file); });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("bad")); i.src = url; });
    const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height;
    if (!w0 || !h0) throw new Error("bad");
    if (Math.min(w0, h0) < 64) throw new Error("small");
    if (Math.max(w0, h0) > 4 * Math.min(w0, h0)) throw new Error("thin");
    const bytes = (d) => Math.ceil((d.length - d.indexOf(",") - 1) * 3 / 4);
    for (const side of [192, 144, 112, 80, 56]) {
      const k = Math.min(1, side / Math.max(w0, h0)), W = Math.max(1, Math.round(w0 * k)), H = Math.max(1, Math.round(h0 * k));
      for (const [type, qual, white] of [["image/png", undefined, false], ["image/jpeg", 0.85, true], ["image/jpeg", 0.6, true]]) {
        const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); if (white) { g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); } g.drawImage(img, 0, 0, W, H);
        const d = c.toDataURL(type, qual); if (d.startsWith("data:" + type) && bytes(d) <= 30720) return d;
      }
    }
    throw new Error("big");
  }
  const LOGO_WORDS = { small: "That picture is too small. Please use one at least 64 x 64 pixels.", thin: "That picture is too wide or too tall. Please use a square or slightly wide one.", big: "That picture could not be made small enough. Please try another one.", bad: "That picture could not be read. Please use a PNG, JPEG or WebP." };
  registry[4] = (box) => {
    const tix = prizes.saved || prizes.tix, luckyOn = G.lucky && prizes.lucky.on, max = breakMax(tix, luckyOn), b = brandForm.brand;
    const msg = el("p", { class: "zf-msg", role: "status", id: "zf-msg4" });
    box.append(el("p", { class: "zf-lead", text: "This step is optional. Add your company name and message breaks, or skip it." }));
    box.append(el("h3", { text: "Your company" }));
    box.append(el("label", { for: "zf-bname", text: "Company name (optional)" }), el("input", { type: "text", id: "zf-bname", maxlength: "40", value: b.name, oninput: (e) => { b.name = e.target.value; } }));
    box.append(el("p", { class: "zf-small", text: "It appears on every ticket." }));
    const sw = el("div", { class: "zf-chips", role: "radiogroup", "aria-label": "Colour" });
    for (const c of BRAND_COLORS) sw.append(el("button", { type: "button", role: "radio", class: "zf-swatch" + (b.color === c ? " on" : ""), "aria-checked": String(b.color === c), "aria-label": "Colour " + c, style: "background:" + c, "data-color": c, onclick: () => { b.color = c; draw(); } }));
    box.append(el("label", { text: "Colour" }), sw);
    box.append(el("label", { for: "zf-blogo", text: "Small logo (optional)" }), el("input", { type: "file", id: "zf-blogo", accept: "image/png,image/jpeg,image/webp", onchange: async (e) => {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      try { b.logo = await fitLogo(file); msg.textContent = "Logo added."; } catch (err) { b.logo = ""; msg.textContent = LOGO_WORDS[err.message] || LOGO_WORDS.bad; }
    } }));
    box.append(el("p", { class: "zf-small", text: "PNG, JPEG or WebP, at least 64 x 64 pixels. The system makes it small to fit." }));
    box.append(el("h3", { text: "Message breaks" }));
    box.append(el("p", { class: "zf-lead", text: "Show a message during the game. Paste one public link for each break. A YouTube link is best. You can add up to " + max + "." }));
    brandForm.breaks.length = Math.min(brandForm.breaks.length, max);
    brandForm.breaks.forEach((m, i) => {
      box.append(el("div", { class: "zf-break", "data-break": String(i) },
        el("label", { for: "zf-bt" + i, text: "Message break " + (i + 1) + " title (optional)" }), el("input", { type: "text", id: "zf-bt" + i, maxlength: "60", value: m.title, oninput: (e) => { m.title = e.target.value; } }),
        el("label", { for: "zf-bl" + i, text: "Public link" }), el("input", { type: "text", id: "zf-bl" + i, inputmode: "url", value: m.link, oninput: (e) => { m.link = e.target.value; } }),
        el("button", { type: "button", class: "zf-link", id: "zf-brm" + i, onclick: () => { brandForm.breaks.splice(i, 1); draw(); } }, "Remove")));
    });
    if (brandForm.breaks.length < max) box.append(el("button", { type: "button", class: "zf-add", id: "zf-badd", onclick: () => { brandForm.breaks.push({ title: "", link: "" }); draw(); } }, "Add a message break"));
    else box.append(el("p", { class: "zf-small", text: "That is the most you can add for a " + (tix === 3 ? "3-ticket" : tix === 2 ? "2-ticket" : "1-ticket") + " game." }));
    const save = async (skip) => {
      const early = skip ? [] : brandProblems(b);
      if (early.length) { msg.textContent = early[0]; return; }
      if (!state.eid) { msg.textContent = "Please save step 1 first."; return; }
      const cleaned = brandNameClean(b.name);
      msg.textContent = "Saving…";
      try {
        if (!skip) { const now = await resolveTickets(), count = now || tix; /* never the number this step was drawn with */ const bad = breakProblems(brandForm.breaks, count, luckyOn); if (bad.length) { msg.textContent = bad[0]; return; } const patch = buildBrandPatch(brandForm, count); if (!now) delete patch.tickets; patch.breaks = patch.breaks.concat(luckyBreaks()); await call("PATCH", `/api/z/${state.eid}/settings`, patch); }
        if (!skip && cleaned !== String(b.name).trim()) b.name = cleaned;
        done(4, skip);
      } catch (e) { msg.textContent = e.message; }
    };
    box.append(msg, el("button", { type: "button", class: "zf-go", id: "zf-save4", onclick: () => save(false) }, "Save and continue"), " ", el("button", { type: "button", class: "zf-link", id: "zf-skip4", onclick: () => save(true) }, "Skip this step"));
  };

  /* ---- Step 5: what your participants will see (the game's own ticket maker and the player page's own look, with sample numbers) ---- */
  const pv = { view: "mobile" };
  api.pv = pv;
  /** Sample tickets from the game's real ticket maker (ZG.ticketsFor). null if the game files are not loaded. */
  function sampleTickets(eid, tix) {
    try { const t = window.ZG && window.ZG.ticketsFor ? window.ZG.ticketsFor(eid || "SAMPLE", "sample-player", Number(tix) === 3 ? 3 : Number(tix) === 2 ? 2 : 1) : null; return Array.isArray(t) && t.length ? t : null; } catch { return null; }
  }
  function previewNode() {
    const tix = prizes.tix, tickets = sampleTickets(state.eid, tix), laptop = pv.view === "laptop";
    const box = el("div", { class: "zf-preview", id: "zf-preview" });
    const seg = el("div", { class: "zf-chips", role: "radiogroup", "aria-label": "Preview view" });
    for (const [v, t] of [["mobile", "Mobile view"], ["laptop", "Laptop view"]]) seg.append(el("button", { type: "button", role: "radio", class: "zf-chip" + (pv.view === v ? " on" : ""), "aria-checked": String(pv.view === v), "data-pv": v, onclick: () => { pv.view = v; draw(); } }, t));
    box.append(seg, el("p", { class: "zf-small", id: "zf-pvnote", text: "These are sample numbers. Your participants see their own tickets." }));
    const frame = el("div", { class: "zf-frame " + (laptop ? "laptop" : "mobile"), id: "zf-frame", "aria-label": "Preview of the participant page" });
    const b = brandForm.brand;
    frame.append(el("div", { class: "zf-pvhead" }, b.logo ? el("img", { src: b.logo, alt: "", height: "30" }) : null, el("b", { text: brandNameClean(b.name) || "Your company name" }), el("span", { text: "Game ID " + (state.eid || "") })));
    frame.append(el("p", { class: "zf-pvlast", text: "Last number: 47" }), el("p", { class: "zf-small", id: "zf-pvlast5", text: "Last 5 (newest first): 47, 21, 88, 5, 63" }));
    if (!tickets) frame.append(el("p", { class: "zf-small", text: "The sample tickets could not be made here." }));
    else tickets.forEach((t, i) => {
      const label = tix === 3 ? "Ticket " + "ABC"[i] : tix === 2 ? (i === 0 ? "Ticket A" : "Ticket B") : "Your ticket";
      const marked = new Set(t.flat().filter((v) => v !== null).slice(0, 4));
      const grid = el("div", { class: "zticket zf-pvticket", "aria-label": label, style: "grid-template-columns: repeat(" + (t[0] ? t[0].length : 9) + ", 1fr)" });
      for (const v of t.flat()) grid.append(v === null ? el("div", { class: "e" }) : el("div", { class: marked.has(v) ? "m" : "", text: String(v) }));
      frame.append(el("p", { class: "zf-pvlabel" }, el("b", { text: label }), " · Ticket number " + (101 + i) + " (sample)"), grid);
    });
    frame.append(el("label", { class: "zf-small", for: "zf-pvname", text: "Your name (optional)" }), el("input", { type: "text", id: "zf-pvname", disabled: "" }));
    const houses = housesOf(window.ZG), shown = buildRewards(prizes.sel || {}, prizes.bumper, tix, prizes.cur);
    const seen = new Set();
    const ul = el("ul", { class: "zf-pvprizes", id: "zf-pvprizes" });
    for (const r of shown) { const k = r.pattern + "|" + r.scope; if (seen.has(k)) continue; seen.add(k); ul.append(el("li", {}, el("span", { text: (r.scope === "two_ticket" ? "Super Bumper House" : (houses.find((h) => h.id === r.pattern) || {}).label || r.pattern) + ": " + r.text }), " ", el("button", { type: "button", class: "zf-add", disabled: "" }, "Claim"))); }
    frame.append(ul);
    if (laptop && G.board) frame.append(retroBoard([7, 14, 21, 28, 47])); // sample stamps
    box.append(frame);
    return box;
  }
  /* ---- Step 5 ---- */
  const pub = { email: "", phone: "" };
  try { pub.email = (window.CTK ? window.CTK.get("ctz-email") : sessionStorage.getItem("ctz-email")) || ""; } catch { /* the box starts empty */ } // 1.17.8: in a console tab CTK reads only this tab (empty after the hand-off), never the device's old contact e-mail
  try { if (!pub.email && sessionStorage.getItem("ctz-tab") === "1") call("GET", "/api/whoami").then((wh) => { if (wh && wh.email && !pub.email) pub.email = String(wh.email); }).catch(() => {}); } catch { /* the box starts empty */ }
  /** The terms boxes: three games draw them three ways (CBConsent.wire, CBConsent.load/bind, or the TermsBox). One adapter: draws kind K1 into `box`, keeps `btn` disabled until every box is ticked, and says what to send. */
  function mountConsent(box, btn) {
    const C = window.CBConsent;
    if (C && typeof C.load === "function") {
      const st = {}; let info = null;
      btn.disabled = true;
      C.load("K1", (p) => fetch(BASE + p).then((r) => r.json())).then((i) => { info = i; box.innerHTML = C.html(i, st); C.bind(box, i, st, btn); }).catch(() => { box.textContent = "The terms could not be loaded. Please try again."; });
      return { payload: () => (info ? C.payload(info, st) : null) };
    }
    if (C && typeof C.wire === "function") { box.innerHTML = C.html("K1"); C.wire(box, "K1", {}, btn); return { payload: () => C.payload(box, "K1") }; }
    if (window.TermsBox) { let tb = null; btn.disabled = true; window.TermsBox.mount(box, "K1", { base: BASE, btn }).then((x) => { tb = x; }); return { payload: () => (tb ? tb.terms() : null) }; }
    return { payload: () => null };
  }
  registry[5] = (box) => {
    const houses = housesOf(window.ZG), msg = el("p", { class: "zf-msg", role: "status", id: "zf-msg5" });
    const rewards = buildRewards(prizes.sel || {}, prizes.bumper, prizes.tix, prizes.cur);
    box.append(el("p", { class: "zf-lead", text: "Please check everything. You can go back to any step to change it." }));
    const list = el("dl", { class: "zf-read", id: "zf-read" });
    for (const [k, v] of readBack({ name: gameName(form.occ, form.oname), when: state.when, card: who.card, upTo: who.upTo, choices: packChoices(state.packs), tix: prizes.tix, rewards, plan: prizes.plan, houses, brand: brandForm.brand, breaks: brandForm.breaks })) list.append(el("dt", { text: k }), el("dd", { text: v }));
    box.append(list);
    box.append(el("p", { class: "zf-small", id: "zf-reportends", text: "After the game, save your report as a PDF. The report link stops working 19 hours after the game ends." })); // G-11: said before publishing
    { const w = startWarning(state.when ? state.when.ms : 0, Date.now()); if (w) box.append(el("div", { class: state.when.ms < Date.now() ? "zf-warn zf-passed" : "zf-warn", id: "zf-startwarn" }, w)); }
    if (G.sample) box.append(el("h3", { text: "What your participants will see" }), previewNode());
    box.append(el("h3", { text: "Your contact" }));
    box.append(el("p", { class: "zf-small", text: "Only you see these. The invoice and your game report are sent here. They are never shown to participants." }));
    box.append(el("label", { for: "zf-pemail", text: "Your email ID" }), el("input", { type: "email", id: "zf-pemail", autocomplete: "email", value: pub.email, oninput: (e) => { pub.email = e.target.value; } }));
    box.append(el("label", { for: "zf-pphone", text: "Your mobile number (required to publish)" }), el("input", { type: "tel", id: "zf-pphone", autocomplete: "tel", placeholder: "98765 43210", value: pub.phone, oninput: (e) => { pub.phone = e.target.value; } }));
    if (G.rehearsal) box.append(rehearsalPreview());
    const consent = el("div", { id: "zf-consent" });
    let ctl = null; // the terms ticks, whichever way this game draws them (see mountConsent)
    box.append(consent);
    const go = el("button", { type: "button", class: "zf-go", id: "zf-publish", "data-needs": "K1", onclick: async () => {
      const bad = contactProblems(pub.email, pub.phone);
      if (bad.length) { msg.textContent = bad[0]; return; }
      if (!state.eid) { msg.textContent = "Please save step 1 first."; return; }
      go.disabled = true; msg.textContent = "Publishing…";
      try {
        const pr = await call("POST", `/api/z/${state.eid}/publish`, { email: pub.email.trim(), phone: pub.phone, consent: ctl ? ctl.payload() || undefined : undefined });
        try { if (window.CTK) window.CTK.set("ctz-email", pub.email.trim()); else sessionStorage.setItem("ctz-email", pub.email.trim()); } catch { /* optional */ }
        state.info = { published: true, paid: !!(pr && pr.paid), payUrl: pr && pr.payUrl, shareUrl: pr && pr.shareUrl };
        done(5);
      } catch (e) { go.disabled = false; msg.textContent = e.message; }
    } }, "Publish");
    box.append(msg, go);
    ctl = mountConsent(consent, go); // Publish waits for the ticks
  };

  /* ---- Game dashboard, Game ID bar, Host / Co-host pages ---- */
  const dash = { viaConsole: null, waiting: [], claims: [], note: "", loaded: false, facts: {}, notNow: [], inGame: [], called: [], prizes: [], seen: {}, pres: null, glog: null, reh: null, lockUntil: 0 };
  api.dash = dash;
  const originOf = () => (BASE || location.origin);
  const statusNow = () => statusOf(state.raw, dash.facts, Date.now());
  /* Payments through the console (PAY_VIA_CONSOLE=1, read from /api/payments/status like pay.js and zc.js): only the Organizer pays, in the console.
     Then there is no Pay now, no Copy payment link and no payment-link print; the Organizer gets the console line and button, a Host or Co-host the line only. With the switch off nothing changes. */
  const PAY_CONSOLE_ORG = "The Organizer pays in the console.", PAY_CONSOLE_OTHER = "The Organizer pays for this game in the console.";
  /* 1.17.4 round 4 (audit D6): dash.viaConsole is null until /api/payments/status has answered (audit E2: it starts unknown, and a call that takes longer than 8 seconds counts as no answer), and when it could not be read: fail closed, no pay buttons (as with the console), a "please try again" line, and the next refresh asks again */
  const PAY_TRY = "The system is still checking how this game is paid. Please try again in a moment.";
  const payUnknown = () => dash.viaConsole === null;
  const viaCon = () => dash.viaConsole === true || payUnknown();
  const payIsOrg = () => dash.kind !== "host" && dash.kind !== "cohost";
  const consoleHref = () => { const o = String(dash.consoleOrigin || G.consoleOrigin || "").replace(/\/+$/, ""); return o ? o + "/" : ""; };
  function consolePay(id) {
    const p = el("p", { class: "zf-small", id }, el("b", { text: payUnknown() ? PAY_TRY : payIsOrg() ? PAY_CONSOLE_ORG : PAY_CONSOLE_OTHER }));
    if (!payUnknown() && payIsOrg() && consoleHref()) p.append(" ", el("a", { class: "zf-go", id: id + "-go", href: consoleHref(), rel: "noopener" }, "Open my console"));
    return p;
  }
  async function loadPayMode() {
    if (dash.payMode) return; dash.payMode = true;
    try { const r = await Promise.race([fetch(BASE + "/api/payments/status"), new Promise((_, no) => setTimeout(() => no(new Error("status: no answer in time")), Number(window.ZC_STATUS_MS) || 8000))]); if (!r.ok) throw new Error("status " + r.status); const s = await r.json(); dash.viaConsole = !!s && s.viaConsole === true; dash.consoleOrigin = String((s && s.consoleOrigin) || ""); } catch { dash.viaConsole = null; dash.payMode = false; }
    if (dash.viaConsole === true) { try { dash.kind = String((await call("GET", "/api/whoami")).kind || ""); } catch { dash.kind = ""; } }
  }
  async function refreshDash() {
    if (!state.eid) return;
    await loadPayMode();
    try { const i = await call("GET", `/api/z/${state.eid}/info`); state.raw = i; state.info = { ...(state.info || {}), published: !i.draft, paid: !i.unpaid, startMs: i.startMs }; } catch { /* the last answer stays */ }
    /* Prize-planner games save amounts and leave the prize words empty, so ask for the saved plan (organizer-only). */
    if (!prizesNamed(state.raw && state.raw.rewards)) { try { const p = (await call("GET", `/api/z/${state.eid}/summary`)).prizePlan; dash.planned = !!(p && p.prizes && p.prizes.length); } catch { /* the last answer stays */ } } else dash.planned = false;
    try { dash.waiting = (await call("GET", `/api/z/${state.eid}/waiting`)).waiting || []; } catch { /* the last list stays */ }
    try { dash.claims = (await call("GET", `/api/z/${state.eid}/claims`)).claims || []; } catch { /* the last count stays */ }
    try { const l = await call("GET", `/api/z/${state.eid}/life`); dash.facts = { ...dash.facts, deleted: !!(l && l.purged), completed: !!(l && l.reportSent) }; } catch { /* no life answer: the time decides */ }
    if (G.handover) { try { dash.prizes = (await call("GET", `/api/z/${state.eid}/prizes`)).prizes || []; for (const p of dash.prizes) if (!(prizeKey(p) in dash.seen)) dash.seen[prizeKey(p)] = dash.loaded ? Date.now() : 0; } catch { /* the last list stays */ } }
    if (G.presence) { try { dash.pres = await call("GET", `/api/z/${state.eid}/presence`); } catch { /* the last count stays */ } }
    if (G.feed) { try { dash.glog = await call("GET", `/api/z/${state.eid}/gamelog`); } catch { /* the last log stays */ } }
    if (G.rehearsal) { try { dash.reh = await call("GET", `/api/z/${state.eid}/rehearsals`); } catch { /* the last cards stay */ } }
    dash.loaded = true;
    if (state.view === "dash") draw();
  }
  async function decide(w, decision) {
    try {
      await call("POST", `/api/z/${state.eid}/waiting/${encodeURIComponent(w.id)}`, { decision });
      dash.notNow = dash.notNow.filter((x) => x.id !== w.id); dash.inGame = dash.inGame.filter((x) => x.id !== w.id);
      if (decision === "admit") dash.inGame.push(w); else dash.notNow.push(w);
      dash.note = decision === "admit" ? "Let in." : "Not now. You can let them in later.";
    } catch (e) { dash.note = e.message; }
    await refreshDash();
  }
  async function copy(text, what) {
    try { await navigator.clipboard.writeText(text); dash.note = what + " copied."; } catch { dash.note = "Please copy it by hand: " + text; }
    draw();
  }
  /** The bar at the top of every screen once the game exists: its Game ID (with Copy) and its status. */
  function idBar() {
    const st = statusNow(), S = STATUSES[st];
    const bar = el("div", { class: "zf-idbar", id: "zf-idbar" }, el("span", { class: "zf-idlabel", text: "Game ID" }), " ", el("b", { id: "zf-gameid", text: state.eid }), " ",
el("span", { class: "zf-pillstatus " + S.tone, id: "zf-status", "data-status": st, text: S.label }));
    return bar;
  }
  /* ---- Ready check, prizes handed over, feed, next-number controls, rehearsals, completed buttons ---- */
  const sharedKey = () => "zf-shared-" + state.eid;
  const isShared = () => { try { return localStorage.getItem(sharedKey()) === "1"; } catch { return !!dash.sharedLocal; } };
  function setShared(v) { dash.sharedLocal = v; try { localStorage.setItem(sharedKey(), v ? "1" : ""); } catch { /* kept for this visit */ } draw(); }
  function readyCard(st) {
    const items = readyItems({ shared: isShared(), status: st, prizesOk: prizesNamed(state.raw && state.raw.rewards) || dash.planned === true, rehearsals: G.rehearsal ? (dash.reh && dash.reh.cards) || [] : null });
    const ok = readyAll(items);
    const card = el("section", { class: "zf-ready " + (ok ? "ok" : "todo"), id: "zf-ready", "aria-labelledby": "zf-rdh" }, el("h3", { id: "zf-rdh", text: ok ? "Ready: everything is in place." : "Ready check" }));
    const ul = el("ul", { class: "zf-readylist" });
    for (const i of items) {
      const li = el("li", { "data-ready": i.id, class: i.done ? "done" : "" });
      if (i.id === "link") li.append(el("label", {}, el("input", { type: "checkbox", id: "zf-shared", ...(i.done ? { checked: "" } : {}), onchange: (e) => setShared(e.target.checked) }), " ", i.label));
      else li.append(el("span", { class: "zf-tickmark", text: i.done ? "✓ " : "○ " }), i.label, ...(i.optional ? [el("i", { text: " (optional)" })] : []));
      ul.append(li);
    }
    card.append(ul);
    return card;
  }
  /** Prizes won, who won them (the ticket number, and the details that are held), and the "Prize handed over" tick. Organizer, Host and Co-host only. */
  function prizesBlock() {
    const rewards = (state.raw && state.raw.rewards) || [], c = prizeCounts(dash.prizes, rewards), houses = housesOf(window.ZG);
    const sec = el("section", { class: "zf-prizes", id: "zf-prizes" }, el("h3", { text: "Prizes" }), el("p", { id: "zf-prizecount", text: c.won + " won, " + c.left + " left" + (c.won ? " · " + c.given + " handed over" : "") }));
    if (!dash.prizes.length) { sec.append(el("p", { class: "zf-small", text: "No prize has been won yet." })); return sec; }
    const ul = el("ul", { class: "zf-prizelist" });
    for (const p of dash.prizes) {
      const label = (houses.find((h) => h.id === p.pattern) || {}).label || String(p.pattern);
      const li = el("li", { "data-prize": prizeKey(p) }, el("b", { text: label + (p.ordinal > 1 ? " (" + p.ordinal + ")" : "") }), " · Ticket number " + p.seat, el("div", { class: "zf-small", text: winnerDetails(p) }));
      li.append(el("label", { class: "zf-given" }, el("input", { type: "checkbox", ...(p.given ? { checked: "" } : {}), onchange: (e) => handOver(p, e.target.checked) }), " Prize handed over"));
      ul.append(li);
    }
    sec.append(ul);
    return sec;
  }
  async function handOver(p, given) {
    try { await call("POST", `/api/z/${state.eid}/prizegiven`, { round: p.round, pattern: p.pattern, ordinal: p.ordinal, seat: p.seat, given }); p.given = given; dash.note = given ? "Marked as handed over." : "Marked as not handed over."; }
    catch (e) { dash.note = e.message; }
    draw();
  }
  function feedBlock() {
    const lines = feedLines(dash.glog), sec = el("section", { class: "zf-feed", id: "zf-feed" }, el("h3", { text: "What is happening" }));
    if (!lines.length) sec.append(el("p", { class: "zf-small", text: "Nothing yet." }));
    else sec.append(el("ul", {}, lines.map((l) => el("li", { text: l }))));
    if (G.presence && dash.pres && dash.pres.listening != null) sec.append(el("p", { id: "zf-online", text: "Online now: about " + dash.pres.listening }));
    return sec;
  }
  /** Next number: the same control in TWO places (next to Last number called, and in the bottom row). Auto mode shows how numbers come; Manual mode shows the button. One press starts a 5-second lock on both. */
  function nextControl(where) {
    const manual = !!(state.raw && state.raw.callMode === "host"), left = Math.max(0, (dash.lockUntil || 0) - Date.now()), txt = nextControlText(manual ? "manual" : "auto", left);
    if (!manual) return el("span", { class: "zf-timer", id: "zf-next-" + where, text: txt });
    return el("button", { type: "button", class: "zf-go zf-nextnum" + (left > 0 ? " wait" : " ready"), id: "zf-next-" + where, ...(left > 0 ? { disabled: "" } : {}), onclick: () => pressNext() }, txt);
  }
  async function pressNext() {
    if (Date.now() < (dash.lockUntil || 0)) { dash.note = NEXT_TOAST; return draw(); }
    dash.lockUntil = Date.now() + NEXT_LOCK_MS; dash.note = ""; draw();
    const tick = () => { if (Date.now() < dash.lockUntil) setTimeout(() => { draw(); tick(); }, 1000); else draw(); };
    tick();
    try {
      const r = await window.TBControl.publish(state.eid, { token: secret(), base: BASE, prefix: "/api/z" }, "next");
      if (r && r.status !== 200) dash.note = (r.data && r.data.error) || "The next number could not be called. Please try again.";
    } catch (e) { dash.note = "The next number could not be called. Please try again."; }
    draw();
  }
  const REH_PENDING = "Payment is pending. Your rehearsals open as soon as the payment is done.";
  /** Step 5: the three rehearsal cards, shut until the game is published and paid. */
  function rehearsalPreview() {
    const sec = el("section", { class: "zf-reh", id: "zf-rehpreview", "aria-labelledby": "zf-rehph" }, el("h3", { id: "zf-rehph", text: "Practice before the real game" }));
    for (const n of [1, 2, 3]) sec.append(el("div", { class: "zf-rehcard grey", "data-reh": String(n) }, el("b", { text: "REHEARSAL GAME " + n }), el("p", { class: "zf-small", text: "Opens after you publish and pay" })));
    return sec;
  }
  function rehearsalBlock(st) {
    const cards = rehearsalCards(dash.reh), paid = LIVE_OR_DONE.includes(st), o = originOf();
    const sec = el("section", { class: "zf-reh", id: "zf-reh", "aria-labelledby": "zf-rehh" }, el("h3", { id: "zf-rehh", text: "Practice before the real game" }));
    for (const c of cards) {
      const card = el("div", { class: "zf-rehcard" + (c.state === "locked" || !paid ? " grey" : ""), "data-reh": String(c.n) }, el("b", { text: "REHEARSAL GAME " + c.n }));
      if (!paid) card.append(el("button", { type: "button", class: "zf-link", "data-reh-pending": String(c.n), onclick: () => { dash.rehPay = true; draw(); } }, "Opens after you publish and pay"));
      else if (c.state === "locked") card.append(el("p", { class: "zf-small", text: c.reason || REHEARSAL_LOCKED }));
      else if (c.state === "ready") card.append(el("p", { class: "zf-small", text: "A practice run of your game. Nothing here changes your real game." }), dash.rehAsk === c.n
        ? el("span", {}, el("button", { type: "button", class: "zf-go", "data-reh-go": String(c.n), onclick: () => startReh(c.n) }, "Yes, start the rehearsal"), " ", el("button", { type: "button", class: "zf-link", onclick: () => { dash.rehAsk = 0; draw(); } }, "No, not now"))
        : el("button", { type: "button", class: "zf-add", "data-reh-start": String(c.n), onclick: () => { dash.rehAsk = c.n; draw(); } }, "Start this rehearsal"));
      else if (c.state === "running") card.append(el("p", { class: "zf-small", text: "Rehearsal " + c.n + " is on." }), el("a", { class: "zf-add", href: "/zc.html?e=" + encodeURIComponent(c.id) }, "Open it"), " ", el("button", { type: "button", class: "zf-link", "data-reh-close": c.id, onclick: () => closeReh(c.id) }, "Close rehearsal"));
      else card.append(el("p", { class: "zf-small", text: "Done" }), el("a", { class: "zf-link", href: "/zc.html?e=" + encodeURIComponent(c.id) }, "See what happened"));
      card.append(el("p", { class: "zf-small", text: "Practice only, not your real game" }));
      sec.append(card);
    }
    if (!paid && dash.rehPay) sec.append(el("div", { class: "zf-warn", id: "zf-rehpay" }, REH_PENDING, " ", consolePay("zf-rehconsole")));
    return sec;
  }
  async function startReh(n) {
    dash.rehAsk = 0;
    try { await call("POST", `/api/z/${state.eid}/rehearsal`, { people: "published" }); dash.note = "Rehearsal " + n + " started."; } catch (e) { dash.note = e.message; }
    await refreshDash();
  }
  async function closeReh(id) {
    try { await call("POST", `/api/z/${id}/rehearsalclose`, {}); } catch (e) { dash.note = e.message; }
    await refreshDash();
  }
  /** Make a copy: a new draft with this game's size, prizes and pace, opened on step 1 so the organizer picks the new date. */
  async function makeCopy() {
    const i = state.raw || {}, id = randId();
    try {
      await call("POST", "/api/z", { id, name: i.name, startRound: window.ZG.roundAt(Date.now() + 2 * 3600000), callSeconds: i.callSeconds || G.callSeconds, cap: i.cap || 10, tickets: i.tickets || 1, rewards: i.rewards || [] });
    } catch (e) { dash.note = e.message; return draw(); }
    state.eid = id; state.raw = null; state.info = null; state.done = {}; state.open = 1; state.view = "steps"; state.when = null; dash.waiting = []; dash.claims = []; dash.prizes = []; dash.facts = {}; holdTickets(Number(i.tickets) >= 1 && Number(i.tickets) <= 3 ? Number(i.tickets) : 1);
    try { window.history.replaceState(null, "", location.pathname + "?flow=new&e=" + id); } catch { /* the address stays */ }
    draw();
  }
  /* G-17 (CHG-CORP_TAMBOLA-20270102-G17, 2 Jan 2027): after a finished game the organizer can tell another HR team. The links only open the
     organizer's own WhatsApp or e-mail with a ready message; the system sends nothing, and the message holds no game or participant details. */
  function tellAnotherTeam() {
    const text = "A team game worth trying: Corporate Housie (Tambola), played on phones with no app. https://corporatetambola.com/";
    const wa = ["https:", "", "wa.me", ""].join("/") + "?text=" + encodeURIComponent(text);
    const mail = "mailto:?subject=" + encodeURIComponent("A team game worth trying") + "&body=" + encodeURIComponent(text);
    return el("div", { id: "zf-tell" }, el("p", { class: "zf-small", text: "Did your people enjoy it? Tell another HR team." }),
      el("p", { class: "zf-btnrow" }, el("a", { class: "zf-add", id: "zf-tell-wa", href: wa, target: "_blank", rel: "noopener" }, "Share on WhatsApp"), " ",
        el("a", { class: "zf-add", id: "zf-tell-mail", href: mail }, "Share by e-mail")));
  }
  function completedBlock() {
    const sec = el("section", { class: "zf-completed", id: "zf-completed" }, el("h3", { text: "Your game is complete" }), el("p", { class: "zf-small", id: "zf-keepnote", text: COMPLETED_NOTE }));
    sec.append(el("p", {}, el("button", { type: "button", class: "zf-add", id: "zf-copygame", onclick: () => makeCopy() }, "Make a copy")));
    sec.append(tellAnotherTeam());
    return sec;
  }
  /** The share card: Game ID, game link and the ways to send it. Hosts and Co-hosts use this same link. */
  function shareCard(o, eid, name) {
    const link = gameLink(o, eid), msg = shareMessage(name, link, eid);
    const wa = ["https:", "", "wa.me", ""].join("/") + "?text=" + encodeURIComponent(msg); // opened by the person's own tap
    return el("section", { class: "zf-sharecard", id: "zf-sharecard", "aria-labelledby": "zf-sh" },
      el("h2", { id: "zf-sh", text: "Share this game link with your participants." }),
      el("p", {}, el("span", { class: "zf-idlabel", text: "Game ID " }), el("b", { id: "zf-shareid", text: eid })),
      el("label", { for: "zf-link", text: "Game link for participants" }), el("input", { type: "text", readonly: "", id: "zf-link", value: link }),
      el("p", { class: "zf-btnrow" }, el("button", { type: "button", class: "zf-go", id: "zf-copylink", onclick: () => copy(link, "Game link") }, "Copy game link"), " ",
        el("button", { type: "button", class: "zf-add", id: "zf-copymsg", onclick: () => copy(msg, "Message") }, "Copy a message to share"), " ",
        el("a", { class: "zf-add", id: "zf-whatsapp", href: wa, target: "_blank", rel: "noopener" }, "Share on WhatsApp")),
      el("p", { class: "zf-msgbox", id: "zf-sharemsg", text: msg }),
      el("p", { class: "zf-small", text: "Hosts and Co-hosts use this same link." }));
  }
  /** Payment: a pill (Pending amber, Done green, Free up to 10 people green), the buttons while it is pending, and the small print. */
  function paymentBlock(st, o, eid) {
    const pill = st === "free" ? ["Free up to 10 people", "green"] : st === "pending" || st === "overdue" ? ["Pending", "amber"] : ["Done", "green"];
    const sec = el("section", { class: "zf-pay", id: "zf-pay" }, el("h3", {}, "Payment ", el("span", { class: "zf-pillstatus " + pill[1], id: "zf-paypill", text: pill[0] })));
    if (st === "pending" || st === "overdue") {
      sec.append(consolePay("zf-payconsole")); // the Organizer pays in the console: no pay page, no payment link to hand on
      if (st === "overdue") sec.append(el("p", {}, el("a", { class: "zf-add", id: "zf-changedate", href: "/zc.html?e=" + encodeURIComponent(eid) }, "Change the date"), " ", el("a", { class: "zf-add", id: "zf-cancelgame", href: "/zc.html?e=" + encodeURIComponent(eid) }, "Cancel this game")));
    }
    return sec;
  }
  /** The invite and approval log (smallest view): who asked, through whom, what was decided and by whom. Only the ID. */
  function inviteLogBlock() {
    const sec = el("section", { class: "zf-invitelog", id: "zf-invitelog" });
    sec.append(el("button", { type: "button", class: "zf-add", id: "zf-logtoggle", onclick: async () => {
      dash.logOpen = !dash.logOpen;
      if (dash.logOpen) { try { dash.log = (await call("GET", `/api/z/${state.eid}/people/log`)).log || []; } catch { dash.log = []; } }
      draw();
    } }, dash.logOpen ? "Hide who asked and who was let in" : "Who asked and who was let in"));
    if (dash.logOpen) {
      const rows = dash.log || [];
      if (!rows.length) sec.append(el("p", { id: "zf-lognone", text: "Nothing yet." }));
      else {
        const table = el("table", { class: "zf-table", id: "zf-logrows" });
        table.append(el("thead", {}, el("tr", {}, ["ID", "What happened", "Through", "By"].map((t) => el("th", { scope: "col", text: t })))));
        const tb = el("tbody");
        for (const r of rows) tb.append(el("tr", {}, el("td", { text: String(r.id || "") }), el("td", { text: String(r.kind || "") }), el("td", { text: String(r.through || "") }), el("td", { text: String(r.by || "") })));
        table.append(tb); sec.append(el("div", { class: "zf-tablewrap" }, table));
      }
    }
    return sec;
  }
  /** Waiting for you: one table, a column only when a participant gave that detail; Let in / Not now; then the grey Not now list and the green list. */
  function waitingBlock() {
    const sec = el("section", { class: "zf-waitsec", id: "zf-waitsec" }, el("h3", { text: "Waiting for you to let them in the game" }));
    const rows = dash.waiting;
    if (!rows.length) sec.append(el("p", { id: "zf-nowait", text: "Nobody is waiting right now." }));
    else {
      const cols = waitColumns(rows), wrap = el("div", { class: "zf-tablewrap" }), table = el("table", { class: "zf-table amber", id: "zf-wait" });
      table.append(el("thead", {}, el("tr", {}, cols.map((c) => el("th", { scope: "col", text: c.label })), el("th", { scope: "col", text: "" }))));
      const tb = el("tbody");
      for (const w of rows) tb.append(el("tr", { "data-wid": String(w.id) }, cols.map((c) => el("td", { "data-label": c.label, text: c.get(w) || "—" })), el("td", {}, el("button", { type: "button", class: "zf-add", "data-decide": "admit", onclick: () => decide(w, "admit") }, "Let in"), " ", el("button", { type: "button", class: "zf-link", "data-decide": "decline", onclick: () => decide(w, "decline") }, "Not now"))));
      table.append(tb); wrap.append(table); sec.append(wrap);
      sec.append(el("button", { type: "button", class: "zf-add", id: "zf-letall", onclick: async () => { try { await call("POST", `/api/z/${state.eid}/waiting/all`, { decision: "admit" }); for (const w of rows) dash.inGame.push(w); dash.note = "Everybody was let in."; } catch (e) { dash.note = e.message; } await refreshDash(); } }, "Let everyone in"));
    }
    if (dash.notNow.length) {
      sec.append(el("h3", { text: "Not now" }));
      const ul = el("ul", { class: "zf-list grey", id: "zf-notnow" });
      for (const w of dash.notNow) ul.append(el("li", { "data-wid": String(w.id) }, el("span", { text: waitLabel(w) }), " ", el("button", { type: "button", class: "zf-add", "data-decide": "admit", onclick: () => decide(w, "admit") }, "Let in")));
      sec.append(ul);
    }
    if (dash.inGame.length) {
      sec.append(el("h3", { text: "In the game" }));
      const ul = el("ul", { class: "zf-list green", id: "zf-ingame" });
      for (const w of dash.inGame) ul.append(el("li", { "data-wid": String(w.id), text: waitLabel(w) }));
      sec.append(ul);
    }
    return sec;
  }
  /** The retro game board: a cream card with a double red border, round numbered discs, called numbers stamped red, a gold ball for the last number. */
  function retroBoard(called, opts) {
    const board = el("section", { class: "zf-retro", id: "zf-retro", "aria-label": "Game board" });
    board.append(el("h3", { class: "zf-retro-title", text: "★ " + G.boardTitle + " ★" }), el("p", { class: "zf-small", text: "close group online corporate " + G.boardTitle.toLowerCase() }));
    const got = new Set(called), last = called.length ? called[called.length - 1] : 0;
    const ctl = opts && opts.control ? nextControl("top") : null;
    if (ctl) board.append(el("div", { class: "zf-lastline" }, el("span", { text: "Last number called" }), ctl));
    board.append(el("div", { class: "zf-ball", id: "zf-ball", text: last ? String(last) : "–" }));
    const grid = el("div", { class: "zf-discs", id: "zf-discs", style: "grid-template-columns: repeat(" + G.boardCols + ", 1fr)" });
    for (let n = 1; n <= G.boardMax; n++) grid.append(el("span", { class: "zf-disc" + (got.has(n) ? " called" : ""), "data-n": String(n), text: String(n) }));
    board.append(grid, el("p", { class: "zf-small", id: "zf-calledcount", text: called.length ? called.length + " numbers called" : "No number called yet." }));
    return board;
  }
  /** The Game dashboard (organizer and Host); a Co-host sees the Co-host page: the same share card, waiting table, tickets claimed and board, and cannot change anything. */
  function dashboard() {
    const o = originOf(), eid = state.eid, name = gameName(form.occ, form.oname), st = statusNow();
    const startText = state.when ? clockIn(state.when.ms, state.when.zone) : (state.info && state.info.startMs ? clockIn(state.info.startMs, "Asia/Kolkata") + " India time" : "the start time");
    const sec = el("section", { class: "zf-sec open zf-dashboard", id: "zf-dashboard", "aria-labelledby": "zf-hd" }, el("h2", { id: "zf-hd", text: COPY.dash }));
    const bn = statusBanner(st, startText);
    const gone = st === "cancelled" || st === "refund" || st === "deleted" || st === "draft";
    if (!gone) sec.append(shareCard(o, eid, name)); // 1 the share card, at the very top
    if ((state.info && state.info.rehearsal) || /-R\d+$/.test(String(eid || ""))) sec.append(el("p", { class: "zf-rehlabel", id: "zf-rehlabel", text: "Rehearsal - practice only" })); // a rehearsal game says so at the top
    sec.append(el("div", { class: "zf-banner " + bn.kind, id: "zf-banner", "aria-live": "polite" }, bn.text)); // 2 the status banner
    if (st === "cancelled") sec.append(el("p", {}, el("button", { type: "button", class: "zf-add", id: "zf-copygame", onclick: () => makeCopy() }, "Make a copy")));
    if (gone) { sec.append(el("p", { class: "zf-msg", role: "status", id: "zf-dashnote", text: st === "deleted" ? "" : dash.note })); return sec; }
    sec.append(readyCard(st)); // 3 the Ready check
    sec.append(paymentBlock(st, o, eid)); // 4 payment
    if (G.rehearsal) sec.append(rehearsalBlock(st)); // 5 rehearsals
    sec.append(waitingBlock()); // 6 waiting for you
    sec.append(inviteLogBlock());
    if (G.claims) sec.append(el("h3", { text: "Tickets claimed" }), el("p", { id: "zf-claimed", text: String(claimedCount(dash.claims)) })); // 7 tickets claimed
    if (G.presence && dash.pres && dash.pres.listening != null) sec.append(el("p", { id: "zf-online", text: "Online now: about " + dash.pres.listening }));
    const playing = st === "live" || st === "paused", withControl = G.control && playing;
    const last = dash.prizes.length ? dash.prizes[dash.prizes.length - 1] : null;
    if (G.handover && last) { const houses = housesOf(window.ZG), label = (houses.find((h) => h.id === last.pattern) || {}).label || String(last.pattern); sec.append(el("div", { class: "zf-claimline", id: "zf-claim", "aria-live": "polite" }, claimLine(last, label, dash.seen[prizeKey(last)], Date.now()))); }
    if (G.board) sec.append(retroBoard(dash.called || [], { control: withControl })); // 8 the retro board
    const row = el("div", { class: "zf-bottomrow", id: "zf-bottomrow" });
    if (withControl) row.append(nextControl("bottom"), " ");
    row.append(el("a", { class: "zf-add", id: "zf-board", href: boardLink(o, eid), target: "_blank", rel: "noopener" }, "Big screen"));
    if (st === "paid" || st === "free" || st === "live" || st === "paused") row.append(" ", el("a", { class: "zf-add", id: "zf-play", href: gameLink(o, eid), target: "_blank", rel: "noopener" }, "Play the game")); // the organizer and Hosts can play too
    sec.append(row);
    if (G.handover) sec.append(prizesBlock());
    if (G.feed) sec.append(feedBlock()); // 9 what is happening
    if (st === "completed") sec.append(completedBlock());
    sec.append(el("p", { class: "zf-small", id: "zf-report", text: REPORT_NOTE })); // 10 report reminder
    sec.append(el("p", { class: "zf-msg", role: "status", id: "zf-dashnote", text: dash.note }));
    return sec;
  }

  /* ---- G-02: fill every step from the saved game, and keep answers not yet saved in this tab ---- */
  // CHG-CORP_TAMBOLA-20270102-G02B (2 Jan 2027): only answers the person CHANGED are kept, each with the saved value it was changed from. A kept answer is put
  // back only while the saved game still holds that value, so an old copy in a tab never overwrites a newer save made elsewhere.
  const KEEP = () => "zf-keep-" + (state.eid || "new");
  const keepers = []; api.keepers = keepers; // a step with its own state (the prize planner) adds { name, get(), set(v), canon(v), untouched(v) }
  const parsed = (text) => { try { return JSON.parse(text || "null"); } catch { return null; } };
  const keptCopy = () => { try { return parsed(window.sessionStorage.getItem(KEEP())); } catch { return null; } };
  const doneCopy = () => { try { return parsed(window.localStorage.getItem("zf-done-" + state.eid)); } catch { return null; } };
  const copyOf = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  // canon = the answer as the game would hold it (so a save read back compares equal); untouched = the screen's own starting choice, not typing
  const prizeCanon = (h) => (h && h.on ? [Number(h.n), prizeLine(h.gift, h.other, "", ""), String(h.worth || "").replace(/[^0-9.]/g, "")] : 0);
  const selCanon = (v) => Object.keys(v).sort().filter((k) => v[k].on).map((k) => [k, prizeCanon(v[k])]);
  const FIELDS = {
    occ: { get: () => [form.occ, form.oname], set: (v) => { [form.occ, form.oname] = v; }, canon: (v) => [v[0], v[0] === "Other" ? String(v[1]).replace(/\s+/g, " ").trim() : ""] },
    when: { get: () => [form.date, form.time, form.zone, form.zoneOther], set: (v) => { [form.date, form.time, form.zone, form.zoneOther] = v; }, canon: (v) => [v[0], v[1], v[2], v[2] === OTHER_ZONE ? v[3] : ""], untouched: (v) => !v[0] },
    card: { get: () => who.card, set: (v) => { who.card = v; } },
    upTo: { get: () => who.upTo, set: (v) => { who.upTo = v; }, untouched: (v) => !v || v === packChoices(state.packs)[0].upTo },
    per: { get: () => who.per, set: (v) => { who.per = v; } },
    tix: { get: () => [prizes.tix, !!prizes.touched], set: (v) => { prizes.tix = v[0]; if (v[1]) prizes.touched = true; }, canon: (v) => v[0], untouched: (v) => !v[1] },
    cur: { get: () => prizes.cur, set: (v) => { prizes.cur = v; } },
    sel: { get: () => prizes.sel, set: (v) => { prizes.sel = v; }, canon: selCanon, untouched: (v) => JSON.stringify(selCanon(v)) === JSON.stringify(selCanon(defaultPrizes(housesOf(window.ZG)))) },
    bumper: { get: () => prizes.bumper, set: (v) => { Object.assign(prizes.bumper, v); }, canon: prizeCanon },
    lucky: { get: () => prizes.lucky, set: (v) => { Object.assign(prizes.lucky, v); }, canon: prizeCanon },
    bname: { get: () => brandForm.brand.name, set: (v) => { brandForm.brand.name = v; }, canon: brandNameClean },
    color: { get: () => brandForm.brand.color, set: (v) => { brandForm.brand.color = v; }, canon: (v) => v || BRAND_COLORS[0] },
    logo: { get: () => brandForm.brand.logo, set: (v) => { brandForm.brand.logo = v; } },
    breaks: { get: () => brandForm.breaks, set: (v) => { brandForm.breaks = v; }, canon: (v) => v.filter((b) => b.link || b.title).map((b) => [fixUrl(String(b.link).trim()), String(b.title || "").trim()]) },
  };
  const allFields = () => Object.entries(FIELDS).concat(keepers.map((k) => ["x:" + k.name, k]));
  const same = (f, a, b) => { const c = (v) => JSON.stringify(v === null || v === undefined ? null : f.canon ? f.canon(v) : v); return c(a) === c(b); };
  const snap = () => Object.fromEntries(allFields().map(([n, f]) => [n, copyOf(f.get())]));
  let base = snap(); // the answers as saved (before the saved game is read: as the screen starts)
  /** The answers of one saved step are now what the game holds. */
  const STEP_FIELDS = { 1: ["occ", "when"], 2: ["card", "upTo", "per"], 3: ["tix", "cur", "sel", "bumper", "lucky", "x:planner", ...(G.lucky ? ["breaks"] : [])], 4: ["tix", "bname", "color", "logo", "breaks"] };
  const rebase = (n) => { for (const [name, f] of allFields()) if ((STEP_FIELDS[n] || []).includes(name)) base[name] = copyOf(f.get()); };
  /** Every answer that differs from the saved one, as [name, field, saved, now]. */
  const changes = () => allFields().map(([n, f]) => [n, f, base[n] === undefined ? null : base[n], copyOf(f.get())]).filter(([, f, was, now]) => now !== null && !same(f, was, now));
  let ready = false; // nothing is kept before the saved game has been read, or blanks would replace it
  function keep() {
    if (!ready) return;
    const changed = Object.fromEntries(changes().map(([n, , was, now]) => [n, [was, now]]));
    try {
      window.sessionStorage.setItem(KEEP(), JSON.stringify({ v: 2, open: state.open, changed }));
      if (state.eid) window.sessionStorage.removeItem("zf-keep-new");
    } catch { /* no room or not allowed: nothing is kept */ }
  }
  const keepSoon = () => { setTimeout(keep, 0); };
  for (const t of ["input", "change", "click"]) app.addEventListener(t, keepSoon);
  window.addEventListener("pagehide", keep);
  /** The time zone and the steps already saved are not held by the game service, so this device remembers them. */
  const rememberDone = () => { if (!state.eid) return; try { window.localStorage.setItem("zf-done-" + state.eid, JSON.stringify({ done: state.done, zone: form.zone, zoneOther: form.zoneOther })); } catch { /* nothing is remembered */ } };
  function putKept() {
    const k = keptCopy();
    if (!k || k.v !== 2) return; // an older copy held every answer, changed or not, so it is not used
    for (const [n, f] of allFields()) { const e = (k.changed || {})[n]; if (e && same(f, e[0], base[n] === undefined ? null : base[n])) f.set(copyOf(e[1])); }
    if (k.open && canOpen(k.open, state.done)) state.open = k.open;
  }
  /** The stored prize words ("Gift hamper (worth up to \u20b91,000)") back into the choices on the screen. */
  function prizeParts(text) {
    const m = /^(.*?)(?: \(worth up to (\D*?)([\d,.]+)\))?$/.exec(String(text || "")), name = (m && m[1]) || "";
    const cur = m && m[2] ? CURRENCIES.find((c) => c[1] === m[2]) : null, known = GIFTS.indexOf(name) >= 0;
    return { cur: cur ? cur[0] : "", gift: known ? name : name ? OTHER_GIFT : GIFTS[0], other: known ? "" : name, worth: m && m[3] ? m[3].replace(/,/g, "") : "" };
  }
  function fromSaved(i) {
    const kept = doneCopy() || {};
    const name = String(i.name || "");
    if (name) { if (OCC.indexOf(name) >= 0 && name !== "Other") { form.occ = name; form.oname = ""; } else { form.occ = "Other"; form.oname = name; } }
    if (i.startMs) {
      let zone = kept.zone === OTHER_ZONE ? kept.zoneOther : kept.zone;
      if (zone && validZone(zone)) { form.zone = kept.zone; form.zoneOther = kept.zoneOther || ""; } else zone = form.zone;
      const at = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(i.startMs)).map((x) => [x.type, x.value]));
      form.date = at.year + "-" + at.month + "-" + at.day; form.time = at.hour + ":" + at.minute;
      state.when = { ms: i.startMs, zone };
      form.saved = { occ: occPart(form), when: whenPart(form) };
    }
    const sized = Number(i.cap) > 10, inv = i.invites || {};
    if (sized) who.upTo = Number(i.cap);
    if (sized || inv.on) { const cats = inv.cats || []; who.card = !inv.on ? "people" : cats.indexOf("colleagues") >= 0 ? "extended" : "family"; if (inv.on && inv.per) who.per = Number(inv.per); }
    if (!prizes.touched && G.tickets.indexOf(Number(i.tickets)) >= 0) holdTickets(Number(i.tickets));
    const rewards = i.rewards || [], breaks = i.breaks || [], lucky = breaks.find((b) => b.kind === "lucky");
    if (rewards.length) {
      const sel = defaultPrizes(housesOf(window.ZG)); for (const h of Object.keys(sel)) sel[h].on = false;
      const bumper = defaultBumper();
      for (const r of rewards) {
        const two = r.pattern === "full" && r.scope === "two_ticket", h = two ? bumper : sel[r.pattern] || (sel[r.pattern] = { on: false, n: 1, gift: GIFTS[0], other: "", worth: "" });
        const p = prizeParts(r.text); if (p.cur) prizes.cur = p.cur;
        if (!h.on) Object.assign(h, { on: true, n: 1, gift: p.gift, other: p.other, worth: p.worth });
        h.n = Math.max(h.n, Number(r.ordinal) || 1);
      }
      prizes.sel = sel; Object.assign(prizes.bumper, bumper);
    }
    if (lucky) { const p = prizeParts(lucky.title); Object.assign(prizes.lucky, { on: true, n: Number(lucky.winners) || 1, gift: p.gift, other: p.other, worth: p.worth }); }
    if (i.brand) Object.assign(brandForm.brand, { name: i.brand.name || "", color: i.brand.color || "", logo: i.brand.logo || "" });
    const links = breaks.filter((b) => b.kind !== "lucky" && b.mediaUrl);
    if (links.length) brandForm.breaks = links.map((b) => ({ link: b.mediaUrl, title: b.title === "A message from your organizer" ? "" : b.title || "" }));
    for (const x of keepers) if (x.load) x.load(i);
    const done = kept.done || {};
    state.done = { ...done, ...state.done, 1: true };
    if (sized || inv.on) state.done[2] = true;
    if (i.prizePlan) state.done[3] = true;
    if (i.brand || links.length) state.done[4] = true;
  }
  const RETRY_MS = [1000, 2000, 4000];
  function openSaved(tries) {
    const eid = state.eid;
    state.loading = !state.loadError; draw();
    call("GET", `/api/z/${eid}/info`).then((i) => {
      if (eid !== state.eid) return;
      state.loading = false; state.loadError = "";
      if (i && !i.draft && i.startMs) { state.raw = i; state.info = { published: true, paid: !i.unpaid, startMs: i.startMs }; for (const s of STEPS) state.done[s.n] = true; state.view = "dash"; draw(); refreshDash(); return; }
      ready = true;
      if (i && i.draft) {
        // what the person typed while the game could not be read (before a retry) stays on top of the saved answers
        const typed = changes().filter(([, f, , now]) => !(f.untouched && f.untouched(now)));
        fromSaved(i); base = snap(); putKept();
        for (const [, f, , now] of typed) f.set(now);
        draw(); return;
      }
      // nothing to fill in: take the notice away without redrawing, so the keyboard stays where the person is typing
      for (const n of app.querySelectorAll("#zf-loading, #zf-reload")) n.remove();
      for (const b of app.querySelectorAll(".zf-go[data-late]")) { b.disabled = false; b.removeAttribute("data-late"); }
    }).catch((e) => {
      if (eid !== state.eid) return;
      state.loading = false; state.loadError = (e && e.message) || "Please try again."; draw();
      if (tries < RETRY_MS.length && !(e && e.status >= 400 && e.status < 500)) setTimeout(() => { if (state.loadError && eid === state.eid) openSaved(tries + 1); }, (window.ZFLOW_SYNC_DELAYS || RETRY_MS)[tries]);
    });
  }

  api.pressNext = pressNext;
  api.state = state; api.draw = draw; api.done = done; api.el = el;
  document.title = "Organizer console | " + G.brand;
  draw();
  /* A game that offers 3 tickets opens a saved game at the number it holds, so saving a step never changes the ticket count by itself. Other games make no extra call and behave as before. */
  if (G.tickets.indexOf(3) >= 0 && state.eid && secret()) { const drawn = prizes.tix; loadTickets().then(() => { if (state.view === "steps" && (state.open === 3 || (state.open === 4 && prizes.tix !== drawn))) draw(); }).catch(() => {}); }
  // the steps that add their own state are loaded after this file, so the saved game is read on the next turn
  if (state.eid && secret()) { state.loading = true; draw(); setTimeout(() => openSaved(0), 0); }
  else setTimeout(() => { const had = !state.eid && !!keptCopy(); if (had) putKept(); ready = true; if (had) draw(); }, 0);
})();
