// Regression test (CORP_TAMBOLA 1.17.17, 22 Dec 2026): times are printed with lowercase "am"/"pm" on every runner.
// Why: the runtime's locale data (ICU) prints "PM"/"AM" in capitals on some machines and lowercase on others; a test environment printed capitals; this test pins the lowercase output.
// So this test makes the runtime print CAPITALS on purpose and checks the product still says "4:00 pm" / "11:30 am".
// On the old code (no lowercase step) this test fails; with the fix it passes on any machine.
import { afterEach, describe, expect, test } from "bun:test";
import { GENESIS_S, describeChanges } from "../src/modes";
import { istClock, lowerAmPm } from "../src/ampm";

const realLocaleString = Date.prototype.toLocaleString;
afterEach(() => { Date.prototype.toLocaleString = realLocaleString; });
/** Pretend to be a runner whose locale data prints AM/PM in capitals. */
const shoutAmPm = () => { Date.prototype.toLocaleString = function (this: Date, ...a: any[]) { return (realLocaleString as any).apply(this, a).replace(/\b([ap])m\b/g, (m: string) => m.toUpperCase()); } as any; };

const UTC = (h: number, m: number) => Date.UTC(2026, 11, 22, h, m, 30); // 22 Dec 2026, HH:MM:30 UTC (30 seconds so the round rounding never changes the minute)
const roundAt = (ms: number) => Math.round((ms / 1000 - GENESIS_S) / 3) + 1; // the game round that starts at that moment
const view = (ms: number) => ({ start_round: roundAt(ms), call_seconds: 3, cap: 10, closed: null, cfg: { callMode: "auto", startMode: "auto" } as any });
const change = (fromMs: number, toMs: number) => describeChanges(view(fromMs), view(toMs))[0]!;

describe("lowercase am/pm on every runner", () => {
  test("16:00 IST (10:30 UTC) reads 4:00 pm and 11:30 IST (06:00 UTC) reads 11:30 am, even when the runtime prints capitals", () => {
    shoutAmPm();
    expect(new Date(0).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true })).toMatch(/AM$/); // the simulation really shouts
    const text = change(UTC(6, 0), UTC(10, 30));
    expect(text).toContain("11:30 am IST");
    expect(text).toContain("4:00 pm IST");
    expect(text).not.toMatch(/\b(AM|PM)\b/);
  });
  test("the helper: istClock and lowerAmPm", () => {
    shoutAmPm();
    expect(istClock(UTC(10, 30))).toBe("4:00 pm");
    expect(istClock(UTC(6, 0))).toBe("11:30 am");
    expect(lowerAmPm("9:30 PM and 10:00 AM, 4:00 pm")).toBe("9:30 pm and 10:00 am, 4:00 pm");
    expect(lowerAmPm("PAMPAS 2 PMS")).toBe("PAMPAS 2 PMS"); // only the day-period word changes, never other capitals
  });
});
