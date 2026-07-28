import { formatOf } from './formats';
import type { PlayerResult, Position, Squad, SquadSlot } from './types';

export interface SquadScore {
  total: number;
  /** Final scoring XI after auto-subs (player ids). */
  finalXI: string[];
  /** Subs applied: which bench player replaced which non-playing starter. */
  autoSubs: { out: string; in: string }[];
  /** Who wore the armband and got doubled (captain, or vice, or null). */
  captainApplied: string | null;
}

/**
 * Score a manager's squad for the gameweek (business doc §4):
 *  - a 0-minute starter is replaced by the highest-ranked bench player who
 *    played AND keeps the formation's position minimums valid;
 *  - the keeper sub only replaces the keeper (Classic);
 *  - the captain scores double, or the vice if the captain played 0 minutes.
 *
 * `results` maps player id -> { points, minutes }. Missing players score 0 and
 * count as not having played.
 */
export function scoreSquad(
  squad: Squad,
  results: Record<string, PlayerResult>,
): SquadScore {
  const cfg = formatOf(squad.format);
  const played = (id: string) => (results[id]?.minutes ?? 0) > 0;
  const pointsOf = (id: string) => results[id]?.points ?? 0;

  const xi: SquadSlot[] = [...squad.starters];
  const autoSubs: { out: string; in: string }[] = [];

  const idxOf = (id: string) => xi.findIndex((s) => s.playerId === id);

  // 1) Keeper swap (Classic only).
  if (cfg.hasGK) {
    const startGk = xi.find((s) => s.position === 'GK');
    const benchGk = squad.subs.find((s) => s.position === 'GK');
    if (startGk && !played(startGk.playerId) && benchGk && played(benchGk.playerId)) {
      xi[idxOf(startGk.playerId)] = benchGk;
      autoSubs.push({ out: startGk.playerId, in: benchGk.playerId });
    }
  }

  // 2) Outfield subs, in ranked order, that keep the formation valid.
  const outfieldBench = squad.subs.filter((s) => s.position !== 'GK');
  for (const bench of outfieldBench) {
    if (!played(bench.playerId)) continue; // can't bring in a non-player
    const target = xi.find(
      (s) => s.position !== 'GK' && !played(s.playerId),
    );
    if (!target) break; // no non-playing outfield starter left to replace
    const candidate = xi.map((s) =>
      s.playerId === target.playerId ? bench : s,
    );
    if (satisfiesMinimums(candidate, cfg.minStarters)) {
      xi[idxOf(target.playerId)] = bench;
      autoSubs.push({ out: target.playerId, in: bench.playerId });
    }
  }

  // 3) Captain / vice armband.
  let captainApplied: string | null = null;
  if (played(squad.captainId)) captainApplied = squad.captainId;
  else if (played(squad.viceId)) captainApplied = squad.viceId;

  let total = xi.reduce((sum, s) => sum + pointsOf(s.playerId), 0);
  if (captainApplied) total += pointsOf(captainApplied);

  return { total, finalXI: xi.map((s) => s.playerId), autoSubs, captainApplied };
}

/** Whether an XI meets the per-position minimums for its format. */
function satisfiesMinimums(
  xi: SquadSlot[],
  min: Record<Position, number>,
): boolean {
  const counts: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const s of xi) counts[s.position] += 1;
  return (['GK', 'DEF', 'MID', 'FWD'] as Position[]).every(
    (p) => counts[p] >= min[p],
  );
}
