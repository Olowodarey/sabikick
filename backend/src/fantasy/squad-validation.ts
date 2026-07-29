import { formatOf } from './formats';
import type { Position, Squad, SquadSlot } from './types';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate a squad against its format: sizes, unique players, starter position
 * minimums, squad-level position maxima, budget, and a valid captain/vice.
 * Pure — used both when a manager submits a squad and before scoring.
 */
export function validateSquad(
  squad: Squad,
  budgetOverride?: number,
): ValidationResult {
  const cfg = formatOf(squad.format);
  const budget = budgetOverride ?? cfg.budget;
  const errors: string[] = [];

  const all: SquadSlot[] = [...squad.starters, ...squad.subs];

  if (squad.starters.length !== cfg.starterCount) {
    errors.push(`expected ${cfg.starterCount} starters, got ${squad.starters.length}`);
  }
  if (squad.subs.length !== cfg.subCount) {
    errors.push(`expected ${cfg.subCount} subs, got ${squad.subs.length}`);
  }

  // Unique players.
  const ids = new Set(all.map((s) => s.playerId));
  if (ids.size !== all.length) errors.push('squad has duplicate players');
  if (all.length !== cfg.squadSize) {
    errors.push(`expected ${cfg.squadSize} players, got ${all.length}`);
  }

  // Starter position minimums (the formation must be legal as submitted).
  const startCounts = countPositions(squad.starters);
  for (const p of positions()) {
    if (startCounts[p] < cfg.minStarters[p]) {
      errors.push(`need at least ${cfg.minStarters[p]} ${p} starter(s)`);
    }
  }

  // Squad-level position maxima.
  const squadCounts = countPositions(all);
  for (const p of positions()) {
    if (squadCounts[p] > cfg.maxSquad[p]) {
      errors.push(`at most ${cfg.maxSquad[p]} ${p} allowed, got ${squadCounts[p]}`);
    }
  }

  // Exactly one starting GK in a keeper format.
  if (cfg.hasGK && startCounts.GK !== 1) {
    errors.push('exactly one starting goalkeeper required');
  }

  // Captain / vice must be distinct starters.
  const starterIds = new Set(squad.starters.map((s) => s.playerId));
  if (!starterIds.has(squad.captainId)) errors.push('captain must be a starter');
  if (!starterIds.has(squad.viceId)) errors.push('vice-captain must be a starter');
  if (squad.captainId === squad.viceId) {
    errors.push('captain and vice-captain must differ');
  }

  // Budget (only enforced when prices are provided on every slot). `budget` is
  // the manager's effective budget (base + any on-chain boost).
  if (all.every((s) => typeof s.price === 'number')) {
    const spend = all.reduce((sum, s) => sum + (s.price ?? 0), 0);
    if (spend > budget) {
      errors.push(`over budget: ${spend} > ${budget}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

function positions(): Position[] {
  return ['GK', 'DEF', 'MID', 'FWD'];
}

function countPositions(slots: SquadSlot[]): Record<Position, number> {
  const counts: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const s of slots) counts[s.position] += 1;
  return counts;
}
