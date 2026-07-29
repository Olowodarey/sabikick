import type { ChipId } from './types';

/** Metadata for the one-shot boosts ("chips") a manager can play. Data-driven so
 *  the UI, validation, and scoring all agree on what's playable. */
export interface ChipConfig {
  id: ChipId;
  label: string;
  description: string;
}

/** The playable chips. Only chips whose effect the scorer actually applies live
 *  here — we don't surface no-op chips. Each non-NONE chip is once-per-season. */
export const CHIPS: Record<ChipId, ChipConfig> = {
  NONE: {
    id: 'NONE',
    label: 'No chip',
    description: 'Play the gameweek normally.',
  },
  TRIPLE_CAPTAIN: {
    id: 'TRIPLE_CAPTAIN',
    label: 'Triple Captain',
    description: 'Your captain scores 3× instead of 2× this gameweek.',
  },
  BENCH_BOOST: {
    id: 'BENCH_BOOST',
    label: 'Bench Boost',
    description: 'Every bench player’s points count this gameweek — no auto-subs.',
  },
};

/** Chip ids a manager may actually play (excludes NONE). */
export const PLAYABLE_CHIPS: ChipId[] = (Object.keys(CHIPS) as ChipId[]).filter(
  (c) => c !== 'NONE',
);

export function isChipId(value: unknown): value is ChipId {
  return typeof value === 'string' && value in CHIPS;
}
