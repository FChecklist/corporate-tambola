/**
 * Project: CORP_TAMBOLA | Version 1.17.17 | Change CHG-CORP_TAMBOLA-20261222-001 | 22 Dec 2026
 * Purpose: print "am" / "pm" in lowercase on every machine.
 * Why: the time text comes from the runtime's locale data (ICU). Some machines (for example the CI runner)
 * print "PM"/"AM" in capitals, others print "pm"/"am". The product wording is lowercase, so we lowercase
 * the day-period word after formatting. Nothing else in the text changes.
 */
export const lowerAmPm = (s: string): string => s.replace(/\b([AP])M\b/g, (m) => m.toLowerCase());

/** A time in India (IST) as the product writes it, for example "4:00 pm" (same lowercase on every runner). */
export const istClock = (ms: number): string =>
  lowerAmPm(new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }));
