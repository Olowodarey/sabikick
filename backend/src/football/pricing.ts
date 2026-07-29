import type { Position } from '../fantasy/types';

/** Base price by position, and the band the formula clamps to (credits). */
const BASE: Record<Position, number> = { GK: 4.5, DEF: 4.5, MID: 5.0, FWD: 5.5 };
const MIN = 4.0;
const MAX = 13.0;

/**
 * Performance-based price for LaLiga (and any source without real fantasy
 * prices — EPL uses the real FPL price instead). Derived from season output so
 * star attackers cost more and fringe players sit near the floor, normalized to
 * an FPL-like 4.0–13.0 band. Deliberately simple and TUNABLE.
 */
export function performancePrice(input: {
  position: Position;
  goals?: number;
  assists?: number;
}): number {
  const goals = input.goals ?? 0;
  const assists = input.assists ?? 0;
  // Value a goal more for attackers; assists count for everyone.
  const goalWeight =
    input.position === 'FWD' ? 0.6 : input.position === 'MID' ? 0.5 : 0.4;
  const value = BASE[input.position] + goals * goalWeight + assists * 0.3;
  return clamp(Math.round(value * 10) / 10, MIN, MAX);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
