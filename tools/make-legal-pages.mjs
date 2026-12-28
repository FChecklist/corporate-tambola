// DISABLED (1.6.7): the fragments in tools/legal are older than the hand-kept pages. Running this in 1.6.4 dropped clause 2.4 of the Terms, wrote 23 hours instead of 20 and removed four sections of the organizer guide, live for a day.
// Update the fragments from the current pages first, then remove this guard (and keep apps/edge/test/origin.test.ts green).
console.error("make-legal-pages.mjs refuses to run: its fragments are out of date (see the comment at the top of this file).");
process.exit(1);
// Builds the short document pages (Terms, Data processing terms, Sub-processors, Partner terms, Organizer guide) in the same style as legal.html.
// Run: node tools/make-legal-pages.mjs   (writes apps/web/public/*.html; commit the result). The pages are plain static files: no new user flow.
// The Terms page and the Legal position page are the two files in tools/legal/ (their {{TERMS_VERSION}} is replaced by the one constant in apps/edge/src/brand.ts).
import { readFileSync, writeFileSync } from "node:fs";

export const TERMS_VERSION = /TERMS_VERSION = "([^"]+)"/.exec(readFileSync(new URL("../apps/edge/src/brand.ts", import.meta.url), "utf8"))[1]; // one constant: apps/edge/src/brand.ts
const PUB = new URL("../apps/web/public/", import.meta.url);
const tpl = readFileSync(new URL("legal.html", PUB), "utf8");
const nl = tpl.includes("\r\n") ? "\r\n" : "\n";
const head = tpl.slice(0, tpl.indexOf('<main class="legal">'));
const foot = tpl.slice(tpl.indexOf("</main>"));
// Search-engine and sharing tags, one set per page (unique description, canonical, Open Graph, Twitter card). Written idempotently: old copies are removed first, so the template's own tags never leak into the other pages.
const SITE = "https://housie.corporatetambola.com";
const META = {
  "legal.html": ["Rules, privacy and disclaimer", "The rules of a Corporate Housie (Tambola) game, how participant names and mobile numbers are deleted within 24 hours (winners excepted), and the disclaimer. Plain English."],
  "legal-position.html": ["Legal position", "The legal position on which Corporate Housie (Tambola) is supplied: software only, no stake from participants, closed groups, data auto-deleted within 24 hours (winners excepted)."],
  "refund-policy.html": ["Refund policy", "Cancellation, rescheduling and refund policy for Corporate Housie (Tambola): you pay per game, there is no refund after payment, and a paid game can be moved to any date within 365 days."],
  "privacy.html": ["Privacy Policy and notice", "What Corporate Housie (Tambola) keeps, why, for how long and who sees it. A stand-alone notice in plain English, with your rights and the Grievance Officer."],
  "terms.html": ["Terms", "The short, plain-English terms for organizers who run a Corporate Housie (Tambola) game for their company."],
  "dpa.html": ["Data processing terms", "Data processing terms for organizers: what IT Services does with your participants' details, on one page."],
  "subprocessors.html": ["Sub-processors", "The providers that help IT Services run Corporate Housie (Tambola), and what each one receives."],
  "partner-terms.html": ["Partner terms", "The terms for Corporate Housie (Tambola)'s Refer and earn partners, in plain English."],
  "organizer-guide.html": ["Organizer guide", "Short notes for a safe, simple Corporate Housie (Tambola): how to set up, share, run and close a game."],
};
const attr = (v) => v.replace(/&(?!amp;|rsquo;|ldquo;|rdquo;)/g, "&amp;").replace(/"/g, "&quot;");
export function withSeo(html, file) {
  const [t, d] = META[file], title = `${t} | Corporate Housie (Tambola)`, url = `${SITE}/${file}`;
  const strip = html.replace(/[ \t]*<meta name="description"[^>]*>\r?\n?/g, "").replace(/[ \t]*<link rel="canonical"[^>]*>\r?\n?/g, "").replace(/[ \t]*<meta property="og:[^>]*>\r?\n?/g, "").replace(/[ \t]*<meta name="twitter:[^>]*>\r?\n?/g, "");
  const tags = [`<meta name="description" content="${attr(d)}">`, `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website"><meta property="og:site_name" content="Corporate Housie (Tambola)"><meta property="og:title" content="${attr(title)}"><meta property="og:description" content="${attr(d)}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/img/ticket.webp"><meta property="og:image:alt" content="The tambola ticket a participant sees on their phone"><meta property="og:locale" content="en_IN">`,
    `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${attr(title)}"><meta name="twitter:description" content="${attr(d)}"><meta name="twitter:image" content="${SITE}/img/ticket.webp">`].join(nl);
  return strip.replace(/(<title>[^<]*<\/title>)\r?\n?/, (m, a) => a + nl + tags + nl);
}
const FOOTNAV = '<nav class="fl" aria-label="Legal"><a href="/legal.html#rules">Rules</a><a href="/privacy.html">Privacy</a><a href="/legal.html#disclaimer">Disclaimer</a><a href="/terms.html">Terms</a><a href="/legal-position.html">Legal position</a><a href="/dpa.html">Data processing</a><a href="/subprocessors.html">Sub-processors</a><a href="/organizer-guide.html">Organizer guide</a><a href="/partner-terms.html">Partner terms</a><a href="/partner.html">Refer &amp; earn</a><a href="/demo.html">Demo</a><a href="/brochure.pdf">Brochure</a><a href="/">Home</a></nav>';
const newFoot = foot.replace(/<nav class="fl"[\s\S]*?<\/nav>/, FOOTNAV);
export const footNav = FOOTNAV;
const e = (s) => s.replace(/&(?!rsquo;|amp;)/g, "&amp;");

const frag = (f) => readFileSync(new URL("legal/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n").replace(/\{\{TERMS_VERSION\}\}/g, TERMS_VERSION);
const PAGES = {
  "legal-position.html": { title: "Legal position", frag: "legal-position.frag.html" },
  "privacy.html": { title: "Privacy Policy and notice", frag: "privacy.frag.html" },
  "refund-policy.html": { title: "Cancellation, rescheduling and refund policy", frag: "refund-policy.frag.html" },
  "terms.html": { title: "Terms", frag: "terms.frag.html", h1: "Terms", lead: `Version ${TERMS_VERSION}.`, sections: [
    ["organizer", "For organizers", [
      "You run the game. IT Services provides the software only.",
      "You must be 18 or older, or act for a company.",
      "You must not charge any fee, price, donation or purchase for taking part. Not directly, not indirectly.",
      "Taking part must be voluntary. Tell your people what you do with their details.",
      "You provide the prizes and hand them over. IT Services never hold prizes or money for them.",
      "You make sure the game is allowed under the law where you and your participants are.",
      "You are responsible for tax on prizes you give.",
      "Do not register a child&rsquo;s number. See Participants.",
      "If you break these terms, IT Services may stop your game.",
    ]],
    ["payment", "Payment and credit", [
      "You can build and publish before paying. A game does not begin until it is paid for.",
      "You can pay at any time until the guest data is auto-deleted. A late payment starts the game 2 minutes after it is confirmed.",
      "IT Services does not give refunds. If you cancel a paid game before it starts, your payment stays as credit for 365 days. This credit cannot be used to pay for another game here. To ask about an unused credit, write to hello@corporatetambola.com. Unused credit lapses at the end of day 365.",
      "The credit belongs to your organizer account. IT Services shows the exact amount and date before you confirm.",
      "IT Services e-mails you before it lapses. No credit note is raised for credit that lapses.",
      "Instead of cancelling, you can change the date of the game. A paid game can be moved to any date within 365 days of the payment.",
      "Once the start time has passed, a paid game cannot be cancelled. You can still end the game.",
      "A game that was never paid for can be cancelled at any time. Nothing is charged.",
      "A game that was not paid for closes when its guest data is auto-deleted, 23 hours after it was meant to end.",
      "You can then create a new game like it. The settings stay for 30 days.",
      "Unused places are not credited once the game has started.",
    ]],
    ["players", "For participants", [
      "Participants are 18 or older. This game is for adults only.",
      "Playing is voluntary and Participants pay nothing. One ticket per phone.",
      "The software decides every winner. Results are final.",
    ]],
    ["service", "The service", [
      "The software is provided as it is. IT Services does not promise it will never fail.",
      "IT Services is not responsible for prize handover, or for disputes between an organizer and participants.",
      "The liability is limited to the fee you paid for the game in question.",
    ]],
    ["signin", "Signing in", [
      "You sign in with a 6-digit code sent to your e-mail, or with &ldquo;Continue with Google&rdquo; if you choose. IT Services uses Google only to confirm your e-mail address.",
      "A Host&rsquo;s personal link works once, for 7 days. After the Host confirms an e-mail and adds a mobile number, the Host signs in with an e-mail code or Google.",
    ]],
    ["data", "Data", [
      "Your use of Corporate Housie (Tambola) is also covered by the <a href=\"/privacy.html\">Privacy Policy</a>.",
      "For the details you enter about your participants, you are in charge and IT Services is your processor. See the <a href=\"/dpa.html\">Data processing terms</a>.",
    ]],
    ["changes", "Changes and contact", [
      "IT Services may update these terms. The version date is at the top.",
      "Questions: <a href=\"mailto:hello@corporatetambola.com?subject=%5BTambola%5D%20\">hello@corporatetambola.com</a>.",
    ]],
  ] },
  "dpa.html": { title: "Data processing terms", h1: "Data processing terms", lead: "For organizers. One page.", sections: [
    ["roles", "Roles", ["You are in charge of the participants&rsquo; details (the controller, or data fiduciary). IT Services processes them for you (the processor).", "IT Services acts only on your instructions: run your game and send you the report."]],
    ["data", "What IT Services processes", ["Names and mobile numbers of participants, and, if you switch invitations on, who invited whom and what kind of guest.", "Winners&rsquo; prize hand-over details (name and mobile number), which winners confirm on their own phone."]],
    ["security", "Security", ["Names and numbers are sealed in the database and are also encrypted in transit and at rest.", "Participants never see each other&rsquo;s data.", "Access to your game is limited to you, your co-hosts and your AI assistant, as you choose."]],
    ["delete", "Deletion", ["All participant data is deleted within 24 hours after the game ends. Details of winners are the exception: they are kept 365 days.", "A game that did not start (nobody paid) is treated the same way: its participant data is deleted 23 hours after it was meant to end.", "Its people lists, waiting requests and personal links go too. Its settings stay for 30 days so you can reuse them.", "Winners&rsquo; prize details and the winners record stay 365 days, then are deleted automatically.", "At the end of day 365 everything else about the game is deleted.", "IT Services keeps billing data for audit and tax reasons.","You can delete a game&rsquo;s participant data any time from your console."]],
    ["help", "Helping you", ["IT Services helps you answer a participant&rsquo;s request to see or delete their data. Use your console, or write to the team.", "If IT Services learns of a breach that affects your game, IT Services tells you without undue delay."]],
    ["subs", "Sub-processors", ["IT Services uses the <a href=\"/subprocessors.html\">sub-processors</a> on the list. Changes are shown there.", "Data may be processed in other countries by these providers, under their own safeguards."]],
    ["end", "When it ends", ["When your account or the game ends, the deletion rules above apply.", "On request IT Services gives you the information that shows IT Services follows these terms."]],
  ] },
  "subprocessors.html": { title: "Sub-processors", h1: "Sub-processors", lead: "The providers that help IT Services run Corporate Housie (Tambola).", table: [
    ["Cloudflare", "Hosting, database, network", "The website runs on Cloudflare's global network. The database is kept in Cloudflare's Asia-Pacific region."],
    ["Resend", "Sending e-mail to organizers", "United States, as published by Resend."],
    ["Google", "Optional &ldquo;Continue with Google&rdquo; sign-in for organizers and Hosts (only if you press the button)", "United States, as published by Google."],
    ["Razorpay", "Organizer payments (never participants)", "India, as published by Razorpay."],
    ["The IT Services payment service (itservices-rajat-agarwal.pages.dev)", "Records each payment for the organizer&rsquo;s invoice and the accounts (never participants)", "Cloudflare, as above."],
    ["GitHub", "Runs the scheduled jobs and holds a private copy of the payment records (never participants)", "United States, as published by GitHub."],
  ], sections: [
    ["notes", "Also used", [
      "drand: public random numbers. Your phone contacts it; IT Services sends it no personal data.",
      "YouTube (privacy mode): only if an organizer adds a video break. The participant&rsquo;s phone contacts YouTube.",
      "Google Sign-In: only if an organizer or Host presses Continue with Google. Google confirms the e-mail; IT Services keeps that address and nothing else. Participants never meet Google.",
    ]],
    ["change", "Changes", ["IT Services updates this page when the list changes."]],
  ] },
  "partner-terms.html": { title: "Partner terms", h1: "Partner terms", lead: "For Refer &amp; earn partners.", sections: [
    ["role", "Your role", [
      "You are an independent partner. You are not the employee or agent.",
      "You may share your link. You may not make false promises about Corporate Housie (Tambola).",
      "No spam. Message only people who expect to hear from you.",
    ]],
    ["pay", "Commission", [
      "You earn up to half of the software price on every game a company buys through your link, including repeat purchases within 12 months.",
      "Commission rates can change from time to time under the management policy. A change applies to purchases made after it and is shown on your partner page.",
      "No payment from the buyer, no commission.",
      "A sale stays as earned if the buyer cancels the game. A cancelled payment comes back as Moneypenny Credits, valid for 365 days; a wrong or double charge is refunded in full.",
      "Using credit is not a new sale and earns no new commission.",
      "IT Services may refuse or reverse commission for self-referral or misuse.",
    ]],
    ["tax", "Tax (TDS note)", [
      "Tax may be deducted at source from your commission, as the law requires.",
      "You are responsible for your own taxes.",
      "IT Services keeps the details IT Services needs for payment and tax records.",
    ]],
    ["data", "Your details", ["IT Services uses your mobile number to run your partner account. See the <a href=\"/privacy.html\">Privacy Policy</a>.", "You may stop at any time."]],
  ] },
  "organizer-guide.html": { title: "Organizer guide", h1: "Organizer guide", lead: "Short notes for a safe, simple game.", sections: [
    ["rules", "Keep it a private game", [
      "Invite people you know: employees, families, dealers, customers.",
      "Never ask for a fee, a purchase or a donation to take part.",
      "Taking part must be voluntary.",
      "Participants are 18 or older.",
    ]],
    ["law", "Check the law", [
      "Some countries and states restrict games with prizes. You must check yours.",
      "In the United States, prize promotions above a certain value may need registration. Check your state.",
      "In India, prizes above INR 10,000 may carry tax deducted at source. Check with your tax adviser.",
      "You are responsible for tax on the prizes you give.",
    ]],
    ["prizes", "Prizes", [
      "You provide the prizes and hand them over.",
      "Winners confirm their details on their own phone. Tick &ldquo;Prize given&rdquo; in your console.",
    ]],
    ["data", "Your participants&rsquo; data", [
      "Tell your participants what you do with their details.",
      "Names and numbers are deleted within 24 hours after the game. Details of winners are the exception: they are kept 365 days. Open your report before then.",
      "To delete earlier, use your console.",
    ]],
    ["pay", "Payment", ["Build and publish before paying. The game does not begin until it is paid for.", "You can pay at any time until the guest data is auto-deleted. A late payment starts the game 2 minutes after it is confirmed.", "To cancel, tap Cancel this game in your console.", "IT Services does not give refunds. If you cancel a paid game before it starts, your payment stays as credit for 365 days. This credit cannot be used to pay for another game here. To ask about an unused credit, write to hello@corporatetambola.com. Unused credit lapses at the end of day 365.", "Once the start time has passed, a paid game cannot be cancelled.", "Want another game like this one? Tap Create a new game like this one. This credit cannot be used to pay for another game here. To ask about an unused credit, write to hello@corporatetambola.com."]],
  ] },
};

for (const [file, p] of Object.entries(PAGES)) {
  if (p.frag) { // a ready-made page body (tools/legal/): inside the site's own page head and footer
    const page = head.replace(/<title>[^<]*<\/title>/, `<title>${p.title} | Corporate Housie (Tambola)</title>`) + `<main class="legal doc">${nl}${frag(p.frag).replace(/\n/g, nl)}${nl}` + newFoot;
    writeFileSync(new URL(file, PUB), withSeo(page, file));
    continue;
  }
  const toc = p.sections.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("");
  const table = p.table ? `  <section id="list" aria-labelledby="lh"><h2 id="lh">Providers</h2>${nl}    <ul>${nl}${p.table.map(([n, w, l]) => `      <li><b>${n}</b>: ${w}. ${l}</li>`).join(nl)}${nl}    </ul></section>${nl}${nl}` : "";
  const secs = p.sections.map(([id, t, items]) => `  <section id="${id}" aria-labelledby="${id}h"><h2 id="${id}h">${t}</h2>${nl}    <ul>${nl}${items.map((i) => `      <li>${i}</li>`).join(nl)}${nl}    </ul></section>`).join(nl + nl);
  const html = head.replace(/<title>[^<]*<\/title>/, `<title>${p.title} | Corporate Housie (Tambola)</title>`) +
    `<main class="legal">${nl}  <div class="eyebrow">Plain English</div>${nl}  <h1>${p.title}</h1>${nl}  <p class="muted">${p.lead}</p>${nl}${p.table ? "" : `  <div class="toc">${toc}</div>${nl}`}${nl}${table}${secs}${nl}` + newFoot;
  writeFileSync(new URL(file, PUB), withSeo(html, file));
}
// the footer navigation of legal.html and the home page links to every document
for (const f of ["legal.html", "index.html"]) {
  const u = new URL(f, PUB); let s = readFileSync(u, "utf8");
  const next = s.replace(/<nav class="fl" aria-label="Legal">[\s\S]*?<\/nav>/, f === "index.html" ? FOOTNAV : FOOTNAV);
  if (next === s && !s.includes('href="/terms.html"')) throw new Error("footer nav not found in " + f);
  writeFileSync(u, f === "legal.html" ? withSeo(next, f) : next);
}
console.log("legal pages written, terms version", TERMS_VERSION);
