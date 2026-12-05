// 1.17.4 round 4 (owner ruling 5 Dec 2026, audit D3): the words for "payments are made in the console" (PAY_VIA_CONSOLE=1), kept in one small leaf
// module so the AI texts (ai-facts, ai-functions, ai-link: static, no env) and the server (credit.ts, cancel.ts) say the same thing.
// The static AI texts are true in both states: they name the switch the AI can read (GET /api/payments/status answers viaConsole) and say what
// changes when it is on. FALSIFIED BY: a fact, function or manual line that promises a pay link or "Use my credit" with no console condition.

/** the owner's sentence (5 Dec 2026), exact */
export const MONEYPENNY_CREDIT_LINE = "If you cancel a paid game before it starts, your payment comes back as Moneypenny Credits, valid for 365 days. Unused credits end at the end of the 365th day.";

/** the condition the AI can check itself */
export const WHEN_CONSOLE = "If GET /api/payments/status says viaConsole: true";

/** no pay link: the Organizer pays in the console */
export const CONSOLE_NO_PAYLINK = `${WHEN_CONSOLE}, there is no pay link: the Organizer pays in the console.`;

/** no pay link, no Use my credit, and the owner's credit sentence instead of the Housie credit lines */
export const CONSOLE_PAY_NOTE = `${WHEN_CONSOLE}, the Organizer pays in the console (no pay link, no Use my credit), and instead: ${MONEYPENNY_CREDIT_LINE}`;

/** Short forms for facts 8 and 9 only (audit E3: the AI front door's first 7,000 characters must hold all 10 facts even with the real, longer origin). The switch itself is said once, in FACT_RULES (CONSOLE_FACT_RULE). */
export const FACT8_CONSOLE = "With console payments there is no pay link.";
export const FACT9_CONSOLE = `With console payments the Organizer pays there, and: ${MONEYPENNY_CREDIT_LINE}`;
export const CONSOLE_FACT_RULE = "Console payments: GET /api/payments/status says viaConsole: true (facts 8 and 9).";
