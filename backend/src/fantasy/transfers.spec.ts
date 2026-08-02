import { rosterSellTotal, round1, sellValue, type RosterSlot } from './transfers';

describe('sellValue (FPL "keep half the rise" rule)', () => {
  it('sells at the current price when the value has NOT risen', () => {
    expect(sellValue(6.0, 6.0)).toBe(6.0); // unchanged
    expect(sellValue(6.0, 5.7)).toBe(5.7); // dropped → eat the full drop
    expect(sellValue(10.0, 4.0)).toBe(4.0);
  });

  it('keeps purchase price + HALF the rise, rounded down to 0.1', () => {
    expect(sellValue(6.0, 6.1)).toBe(6.0); // +0.1 rise → half rounds down to 0
    expect(sellValue(6.0, 6.2)).toBe(6.1); // +0.2 → keep 0.1
    expect(sellValue(6.0, 6.3)).toBe(6.1); // +0.3 → half=0.15 → floor 0.1
    expect(sellValue(6.0, 6.4)).toBe(6.2); // +0.4 → keep 0.2
    expect(sellValue(5.5, 8.5)).toBe(7.0); // +3.0 → keep 1.5
  });

  it('handles floating-point tenths without drift', () => {
    expect(sellValue(4.3, 4.9)).toBe(4.6); // +0.6 → keep 0.3
    expect(round1(0.1 + 0.2)).toBe(0.3);
  });
});

describe('rosterSellTotal', () => {
  it('sums each slot at its own sell value', () => {
    const roster: RosterSlot[] = [
      { playerId: 'a', position: 'MID', purchasePrice: 6.0 },
      { playerId: 'b', position: 'FWD', purchasePrice: 8.0 },
      { playerId: 'c', position: 'DEF', purchasePrice: 4.5 },
    ];
    const current: Record<string, number> = { a: 6.4, b: 7.0, c: 4.5 };
    // a: 6.0 + 0.2 = 6.2 ; b: dropped → 7.0 ; c: unchanged 4.5
    expect(rosterSellTotal(roster, (id) => current[id])).toBe(round1(6.2 + 7.0 + 4.5));
  });
});
