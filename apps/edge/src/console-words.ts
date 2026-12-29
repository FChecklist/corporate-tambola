// 1.17.4 round 4 (owner ruling 5 Dec 2026, audit D3): the words for "payments are made in the console" (PAY_VIA_CONSOLE=1), kept in one small leaf
// module so the AI texts (ai-facts, ai-functions, ai-link: static, no env) and the server (credit.ts, cancel.ts) say the same thing.
// The static AI texts are true in both states: they name the switch the AI can read (GET /api/payments/status answers viaConsole) and say what
// changes when it is on. FALSIFIED BY: a fact, function or manual line that promises a pay link or "Use my credit" with no console condition.

/** THE refund sentence (owner answer 28 Dec 2026, "All say credits"; replaces the D-06 sentence of 23 Dec), exact: the one sentence every page, mail, help text and AI text uses. CHG WO-10, 1.17.20. */
export const REFUND_LINE = "A cancelled payment comes back as Moneypenny Credits, valid for 365 days; a wrong or double charge is refunded in full.";

/** Credit that this game itself holds (not a console payment) still stays with the game, so mails about it keep the earlier true sentence. */
export const HELD_REFUND_LINE = "A cancelled or unused amount stays with the game as credit for 365 days; a wrong or double charge is refunded in full.";

/** With console payments the credit words are the same owner sentence (one refund sentence everywhere). */
export const MONEYPENNY_CREDIT_LINE = REFUND_LINE;

/** Said wherever this game mentions credit it holds itself. That credit can no longer be spent here; no refund is promised. */
export const HELD_CREDIT_LINE = "This credit cannot be used to pay for another game here. To ask about an unused credit, write to hello@corporatetambola.com.";

/** the condition the AI can check itself */
export const WHEN_CONSOLE = "If GET /api/payments/status says viaConsole: true";

/** no pay link: the Organizer pays in the console */
export const CONSOLE_NO_PAYLINK = `${WHEN_CONSOLE}, the Organizer pays in the console: show them the payment page address with the amount to pay.`;

/** no pay link, no Use my credit, and the owner's credit sentence instead of the Housie credit lines */
export const CONSOLE_PAY_NOTE = `${WHEN_CONSOLE}, the Organizer pays in the console (no Use my credit), and instead: ${MONEYPENNY_CREDIT_LINE}`;

/** Short forms for facts 8 and 9 only (audit E3: the AI front door's first 7,000 characters must hold all 10 facts even with the real, longer origin). The switch itself is said once, in FACT_RULES (CONSOLE_FACT_RULE). */
export const FACT8_CONSOLE = "For a published game still waiting for payment, it can show you the payment page address with the amount to pay; you open it and pay yourself. It never pays.";
export const FACT9_CONSOLE = "With console payments the Organizer pays there.";
export const CONSOLE_FACT_RULE = "Console payments: GET /api/payments/status says viaConsole: true (facts 8 and 9).";
