import { Injectable } from '@nestjs/common';
import type { Entry, PlayerResult } from './types';
import { scoreSquad, type SquadScore } from './squad-scoring';
import { validateSquad } from './squad-validation';
import { normalizeGrades } from './normalize';

export interface ScoredEntry {
  entryId: string;
  userId: string;
  rawScore: number;
  grade: number; // 0..100 within this field
  rank: number; // 1 = best
  detail: SquadScore;
}

/**
 * The fantasy scoring engine. Given a field of entries (one format, one
 * gameweek) and the footballers' results, it scores every squad, normalizes to
 * 0–100 grades, and ranks — producing exactly what the two consumers need:
 * grades for General Points, and an ordered address list for TournamentPool
 * settlement.
 *
 * Pure and deterministic; all football-data/persistence lives outside.
 */
@Injectable()
export class FantasyService {
  /** Score + normalize + rank one format's field for a gameweek. */
  scoreGameweek(
    entries: Entry[],
    results: Record<string, PlayerResult>,
  ): ScoredEntry[] {
    const scored = entries.map((e) => ({
      entryId: e.entryId,
      userId: e.userId,
      detail: scoreSquad(e.squad, results),
    }));

    const grades = new Map(
      normalizeGrades(
        scored.map((s) => ({ id: s.entryId, score: s.detail.total })),
      ).map((g) => [g.id, g.grade]),
    );

    return scored
      .map((s) => ({
        entryId: s.entryId,
        userId: s.userId,
        rawScore: s.detail.total,
        grade: grades.get(s.entryId) ?? 0,
        detail: s.detail,
        rank: 0,
      }))
      .sort((a, b) => b.rawScore - a.rawScore)
      .map((s, i) => ({ ...s, rank: i + 1 }));
  }

  /**
   * The ranking a paid pool's settlement needs: manager addresses best-first.
   * Ties are broken by grade then entryId so the order is deterministic.
   */
  rankingForSettlement(scored: ScoredEntry[]): string[] {
    return [...scored]
      .sort(
        (a, b) =>
          b.rawScore - a.rawScore ||
          b.grade - a.grade ||
          a.entryId.localeCompare(b.entryId),
      )
      .map((s) => s.userId);
  }

  /** Validate a submitted squad before accepting it. */
  validate(entry: Entry) {
    return validateSquad(entry.squad);
  }
}
