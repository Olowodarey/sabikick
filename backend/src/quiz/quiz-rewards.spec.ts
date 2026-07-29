import {
  activeStreak,
  freezeTokensEarned,
  isWin,
  longestStreak,
  nextFreezableDay,
} from './quiz-rewards';

describe('isWin', () => {
  it('needs ≥80% correct (4/5)', () => {
    expect(isWin(5, 5)).toBe(true);
    expect(isWin(4, 5)).toBe(true);
    expect(isWin(3, 5)).toBe(false);
    expect(isWin(0, 0)).toBe(false);
  });
});

describe('activeStreak', () => {
  it('counts the run ending today', () => {
    expect(activeStreak([8, 9, 10], 10)).toBe(3);
  });
  it('stays alive if today not played yet but yesterday was', () => {
    expect(activeStreak([8, 9, 10], 11)).toBe(3);
  });
  it('is 0 once a whole day is missed', () => {
    expect(activeStreak([8, 9, 10], 12)).toBe(0);
  });
});

describe('longestStreak', () => {
  it('finds the longest consecutive run', () => {
    expect(longestStreak([1, 2, 3, 7, 8])).toBe(3);
    expect(longestStreak([])).toBe(0);
  });
});

describe('freezeTokensEarned', () => {
  it('grants 1 at a 25 streak and 2 at 30 (per spec)', () => {
    expect(freezeTokensEarned(24)).toBe(0);
    expect(freezeTokensEarned(25)).toBe(1);
    expect(freezeTokensEarned(29)).toBe(1);
    expect(freezeTokensEarned(30)).toBe(2);
  });
});

describe('nextFreezableDay', () => {
  it('shields a recent missed day', () => {
    expect(nextFreezableDay([10], 12)).toBe(11); // missed day 11
  });
  it('has nothing to shield when played today/yesterday', () => {
    expect(nextFreezableDay([10], 11)).toBeNull();
    expect(nextFreezableDay([10], 10)).toBeNull();
  });
  it('bridges a 2-day lapse one day at a time', () => {
    expect(nextFreezableDay([10], 13)).toBe(11); // first the older gap
    expect(nextFreezableDay([10, 11], 13)).toBe(12); // then the next
  });
  it('refuses to revive an ancient (>2-day-old) lapse', () => {
    expect(nextFreezableDay([10], 14)).toBeNull();
  });
});
