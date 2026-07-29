/** Season Pass configuration — the tier ladder and how activity converts to XP.
 *
 *  The Pass is a *personal progression track*, NOT a ranking: anyone who plays
 *  enough climbs it. XP is derived from existing activity inside the season
 *  window (quiz, fantasy squads, Rivals), so nothing extra needs instrumenting.
 *  Competitive ranking (who's best) lives in the fantasy leaderboards — a
 *  separate feature — keeping the two reward systems cleanly split. */

export type PassRewardType =
  | 'BADGE'
  | 'BUDGET_BOOST_VOUCHER'
  | 'CHIP'
  | 'TOURNAMENT_TICKET'
  | 'COSMETIC';

export interface PassReward {
  type: PassRewardType;
  label: string;
}

export interface PassTier {
  tier: number;
  xpRequired: number; // cumulative XP to reach this tier
  reward: PassReward;
}

/** How activity converts to Pass XP. Quiz/streak feed the Pass (and your tools),
 *  never the competitive leaderboard. */
export const XP_WEIGHTS = {
  /** 1 quiz score point = 1 XP (rewards playing the daily quiz well). */
  quizPerPoint: 1,
  /** Each gameweek squad submitted in the season. */
  fantasyPerSquad: 40,
  /** Each accepted 1v1 Rivals battle. */
  rivalPerBattle: 30,
} as const;

const XP_PER_TIER = 150;
const TIER_COUNT = 30;

/** Standout rewards at milestone tiers; every other tier grants a badge. */
const MILESTONES: Record<number, PassReward> = {
  5: { type: 'BUDGET_BOOST_VOUCHER', label: 'Free +5% Budget Boost' },
  10: { type: 'CHIP', label: 'Free chip token' },
  15: { type: 'TOURNAMENT_TICKET', label: 'Free tournament entry' },
  20: { type: 'BUDGET_BOOST_VOUCHER', label: 'Free +5% Budget Boost' },
  25: { type: 'CHIP', label: 'Free chip token' },
  30: { type: 'COSMETIC', label: 'Legendary season badge + frame' },
};

/** The full tier ladder (cumulative XP thresholds). */
export const PASS_TIERS: PassTier[] = Array.from({ length: TIER_COUNT }, (_, i) => {
  const tier = i + 1;
  return {
    tier,
    xpRequired: tier * XP_PER_TIER,
    reward: MILESTONES[tier] ?? { type: 'BADGE', label: `Tier ${tier} badge` },
  };
});

/** Highest tier reached for a given XP total (0 = not yet at tier 1). */
export function tierForXp(xp: number): number {
  let tier = 0;
  for (const t of PASS_TIERS) {
    if (xp >= t.xpRequired) tier = t.tier;
    else break;
  }
  return tier;
}

/** Progress within the current tier band, for the progress bar. */
export function tierProgress(xp: number): {
  tier: number;
  xpIntoTier: number;
  xpForTier: number;
  nextTierXp: number | null;
} {
  const tier = tierForXp(xp);
  const floor = tier > 0 ? PASS_TIERS[tier - 1].xpRequired : 0;
  const next = PASS_TIERS[tier]; // undefined once maxed
  return {
    tier,
    xpIntoTier: xp - floor,
    xpForTier: next ? next.xpRequired - floor : 0,
    nextTierXp: next ? next.xpRequired : null,
  };
}
