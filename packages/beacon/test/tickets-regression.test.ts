// 1.14.0 (3 tickets per participant): a game that does not choose 3 tickets must behave byte for byte as before.
// tickets-golden-1.13.0.json was written ONCE by fixtures/tickets-snapshot.ts from the 1.13.0 code, before any change. The new code must reproduce it exactly:
// ticket numbers (seat ids and older plain ids, 1 and 2 tickets), the cleaned config and the exact words for a corpus of inputs, the brand-moment allowances,
// the prize keys and labels (@1, @2), and who wins what in a whole game with 1 and 2 tickets, in the whole-log settlement and in the incremental engine.
import { describe, expect, test } from "bun:test";
import golden from "./fixtures/tickets-golden-1.13.0.json";
import { snapshot } from "./fixtures/tickets-snapshot";

describe("1 and 2 tickets: identical to 1.13.0", () => {
  const now = JSON.parse(JSON.stringify(snapshot())) as Record<string, any>;
  const was = golden as Record<string, any>;
  test("ticket numbers for 1 and 2 tickets, in 4 games, 60 seat ids and 40 older ids each", () => { expect(now.tix).toEqual(was.tix); expect(now.sample).toEqual(was.sample); expect(Object.keys(now.tix).length).toBe(16); });
  test("the stored config and every answer or message for a corpus of 25 inputs on two starting configs", () => { expect(Object.keys(was.cfg).length).toBe(50); expect(now.cfg).toEqual(was.cfg); });
  test("brand-moment allowances for 1 and 2 tickets", () => { expect(now.allowances).toEqual(was.allowances); });
  test("prize keys, ticket numbers of keys, labels and the order of the houses in play", () => { expect(now.houses).toEqual(was.houses); expect(now.keys).toEqual(was.keys); });
  test("a whole game of 80 players with 1 and with 2 tickets (share and next): the same winners, whole-log and incremental", () => {
    expect(now.log).toBe(was.log);
    expect(now.games).toEqual(was.games);
    for (const g of Object.values(now.games) as any[]) { expect(g.settle).toBe(g.engine); expect(g.n).toBeGreaterThan(20); }
  });
});
