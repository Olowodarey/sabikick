import type { PlayerMatchStats, PlayerResult, Position } from './types';

/**
 * Fantasy points table. Values follow the widely-understood FPL standard so
 * players already know the rules; the doc specifies the categories (goals,
 * assists, clean sheets, cards, minutes) but not exact values. This table is
 * the single source of truth and is TUNABLE — changing it is a decision to log.
 * Scoring is identical across EPL and LaLiga (one cross-league pool).
 */
export const SCORING = {
  appearance: { play: 1, sixtyPlus: 2 }, // 1 for playing, 2 if >= 60 min
  goal: { GK: 6, DEF: 6, MID: 5, FWD: 4 } as Record<Position, number>,
  assist: 3,
  cleanSheet: { GK: 4, DEF: 4, MID: 1, FWD: 0 } as Record<Position, number>,
  // -1 for every 2 goals conceded (GK/DEF only).
  concededPer2: { GK: -1, DEF: -1, MID: 0, FWD: 0 } as Record<Position, number>,
  savePer3: 1, // GK: +1 per 3 saves
  penaltySave: 5, // GK
  penaltyMiss: -2,
  yellow: -1,
  red: -3,
  ownGoal: -2,
} as const;

/** Points a footballer earns from one match. Returns 0 if they didn't play
 *  (a 0-minute starter is handled by auto-subs, not scored here). */
export function scorePlayerMatch(
  position: Position,
  s: PlayerMatchStats,
): number {
  if (s.minutes <= 0) return 0;

  let pts = s.minutes >= 60 ? SCORING.appearance.sixtyPlus : SCORING.appearance.play;

  pts += (s.goals ?? 0) * SCORING.goal[position];
  pts += (s.assists ?? 0) * SCORING.assist;

  if (s.minutes >= 60 && s.cleanSheet) pts += SCORING.cleanSheet[position];

  pts += Math.floor((s.goalsConceded ?? 0) / 2) * SCORING.concededPer2[position];

  if (position === 'GK') {
    pts += Math.floor((s.saves ?? 0) / 3) * SCORING.savePer3;
    pts += (s.penaltiesSaved ?? 0) * SCORING.penaltySave;
  }

  pts += (s.penaltiesMissed ?? 0) * SCORING.penaltyMiss;
  pts += (s.yellowCards ?? 0) * SCORING.yellow;
  pts += (s.redCards ?? 0) * SCORING.red;
  pts += (s.ownGoals ?? 0) * SCORING.ownGoal;
  pts += s.bonus ?? 0;

  return pts;
}

/** Convenience: turn raw stats for a set of footballers into results keyed by
 *  player id, ready for squad scoring. */
export function computeResults(
  players: { playerId: string; position: Position; stats: PlayerMatchStats }[],
): Record<string, PlayerResult> {
  const out: Record<string, PlayerResult> = {};
  for (const p of players) {
    out[p.playerId] = {
      points: scorePlayerMatch(p.position, p.stats),
      minutes: p.stats.minutes,
    };
  }
  return out;
}
