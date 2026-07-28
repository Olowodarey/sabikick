import type { FormatId, Position } from './types';

/** Configuration for one fantasy format. Deliberately data-driven so the two
 *  formats share all scoring/validation logic (business doc §4). */
export interface FormatConfig {
  id: FormatId;
  squadSize: number; // total players in the squad
  starterCount: number; // players who score directly
  subCount: number; // ranked bench
  hasGK: boolean;
  /** Virtual budget cap (like FPL "£100m"); unitless, tunable. */
  budget: number;
  /** Minimum STARTERS per position (formation validity). */
  minStarters: Record<Position, number>;
  /** Maximum players per position in the whole SQUAD. */
  maxSquad: Record<Position, number>;
}

export const FORMATS: Record<FormatId, FormatConfig> = {
  // 5-Aside (hero format): 8-man, 5 start + 3 subs, no keeper.
  FIVE_ASIDE: {
    id: 'FIVE_ASIDE',
    squadSize: 8,
    starterCount: 5,
    subCount: 3,
    hasGK: false,
    budget: 100,
    minStarters: { GK: 0, DEF: 1, MID: 1, FWD: 1 },
    maxSquad: { GK: 0, DEF: 4, MID: 4, FWD: 4 },
  },
  // Classic (manager format): 15-man, 11 start + 4 subs, full formation.
  CLASSIC: {
    id: 'CLASSIC',
    squadSize: 15,
    starterCount: 11,
    subCount: 4,
    hasGK: true,
    budget: 100,
    minStarters: { GK: 1, DEF: 3, MID: 2, FWD: 1 },
    maxSquad: { GK: 2, DEF: 5, MID: 5, FWD: 3 },
  },
};

export function formatOf(id: FormatId): FormatConfig {
  const cfg = FORMATS[id];
  if (!cfg) throw new Error(`Unknown fantasy format: ${id}`);
  return cfg;
}
