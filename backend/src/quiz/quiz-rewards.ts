/** Two DISTINCT daily-reward tracks off the same quiz:
 *
 *  1. Show-up streak (attendance)  — earned just by ATTEMPTING the quiz, score
 *     irrelevant. Runs on loss aversion ("don't break the chain"). Forgiving.
 *     Rewards are steady/economic (Budget Boost) — the reliable grind payout.
 *
 *  2. Win streak (performance)     — earned only by ACING the quiz (see WIN_RATIO).
 *     Runs on mastery/achievement. Rewards are tactical (Chips) + bragging badges.
 *
 *  Same daily action, two different psychological hooks, two different reward
 *  currencies — so casuals keep a streak by showing up while sharp players chase
 *  perfect runs. Both feed the Season Pass; neither touches the competitive
 *  (fantasy-only) leaderboard. */

export interface StreakMilestone {
  days: number;
  reward: {
    type: 'XP' | 'BUDGET_BOOST_VOUCHER' | 'BUDGET_BOOST' | 'CHIP' | 'COSMETIC';
    label: string;
  };
}

/** Attendance ladder — consistency. Steady economic rewards. */
export const SHOW_UP_MILESTONES: StreakMilestone[] = [
  { days: 3, reward: { type: 'XP', label: '+30 Pass XP' } },
  { days: 7, reward: { type: 'BUDGET_BOOST_VOUCHER', label: 'Free +5% Budget Boost' } },
  { days: 14, reward: { type: 'BUDGET_BOOST', label: '+5% budget (auto on-chain)' } },
  { days: 30, reward: { type: 'CHIP', label: 'Free chip token' } },
  { days: 60, reward: { type: 'BUDGET_BOOST', label: '+5% budget (auto on-chain)' } },
];

/** Performance ladder — mastery. Tactical rewards + prestige. */
export const WIN_MILESTONES: StreakMilestone[] = [
  { days: 3, reward: { type: 'XP', label: '+50 Pass XP' } },
  { days: 5, reward: { type: 'CHIP', label: 'Free chip token' } },
  { days: 10, reward: { type: 'COSMETIC', label: 'Sharpshooter badge 🎯' } },
];

/** A day counts as a "win" when you ace at least this share of the quiz. */
export const WIN_RATIO = 0.8; // 4 of 5

export function isWin(correct: number, total: number): boolean {
  return total > 0 && correct >= Math.ceil(total * WIN_RATIO);
}

/** Longest consecutive run of day-indices ending at (and including) `endDay`,
 *  or 0 if `endDay` isn't in the set. */
export function runEndingAt(days: Iterable<number>, endDay: number): number {
  const set = days instanceof Set ? days : new Set(days);
  if (!set.has(endDay)) return 0;
  let run = 0;
  let d = endDay;
  while (set.has(d)) {
    run++;
    d--;
  }
  return run;
}

/** The *active* streak: the run ending today, or ending yesterday if today
 *  hasn't been played yet (the chain is still alive until a full day is missed).
 *  Returns 0 once a whole day has been skipped. */
export function activeStreak(days: number[], today: number): number {
  const set = new Set(days);
  if (set.has(today)) return runEndingAt(set, today);
  if (set.has(today - 1)) return runEndingAt(set, today - 1);
  return 0;
}

// --- Streak-freeze tokens --------------------------------------------
//
// A freeze token shields a single missed day so the show-up streak survives.
// Tokens are EARNED by reaching streak milestones — reaching 25 grants one,
// pushing on to 30 grants another (so a token you earned at 25 can be what
// carries you to 30 and the next token).

export const FREEZE_TOKEN_GRANTS: { atStreak: number; tokens: number }[] = [
  { atStreak: 25, tokens: 1 },
  { atStreak: 30, tokens: 1 },
];

/** How recent a missed day must be to still be shieldable (prevents reviving
 *  ancient streaks). A ≤2-day lapse can be bridged. */
export const FREEZE_WINDOW_DAYS = 2;

/** Total freeze tokens earned for a best-ever streak. */
export function freezeTokensEarned(bestStreak: number): number {
  return FREEZE_TOKEN_GRANTS.reduce(
    (sum, g) => (bestStreak >= g.atStreak ? sum + g.tokens : sum),
    0,
  );
}

/** The single missed day a freeze could shield right now, or null if there's
 *  nothing to protect (played recently) or the lapse is too old. Freezing this
 *  day extends the covered run by one; call again to bridge a 2-day lapse. */
export function nextFreezableDay(coveredDays: number[], today: number): number | null {
  if (coveredDays.length === 0) return null;
  const set = new Set(coveredDays);
  let latest = -Infinity;
  for (const d of coveredDays) if (d <= today && d > latest) latest = d;
  if (latest === -Infinity) return null;
  const gap = latest + 1;
  if (gap >= today) return null; // played today/yesterday — nothing to shield
  if (set.has(gap)) return null; // already covered
  if (gap < today - FREEZE_WINDOW_DAYS) return null; // lapse too old
  return gap;
}

/** Longest run ever recorded in the set. */
export function longestStreak(days: number[]): number {
  if (days.length === 0) return 0;
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    run = sorted[i] === sorted[i - 1] + 1 ? run + 1 : 1;
    if (run > best) best = run;
  }
  return best;
}
