import { BadRequestException, Injectable } from '@nestjs/common';
import { FantasyStoreService } from './fantasy-store.service';
import { FantasyService, type ScoredEntry } from './fantasy.service';
import { SettlementService, type SettleResult } from '../settlement/settlement.service';
import { scorePlayerMatch } from './scoring-rules';
import type { FormatId, PlayerMatchStats } from './types';

/**
 * Ties the pieces together per gameweek:
 *   record results  →  getField + getResults  →  scoreGameweek  →  settle.
 *
 * Match `stats` are recorded (admin-posted until the football-data feed lands),
 * but each player's POINTS are computed here from the catalog position — the
 * server's source of truth — so results can't be spoofed either.
 */
@Injectable()
export class GameweekService {
  constructor(
    private readonly store: FantasyStoreService,
    private readonly fantasy: FantasyService,
    private readonly settlement: SettlementService,
  ) {}

  /** Record footballers' gameweek results (computing points from the catalog). */
  async recordResults(
    gameweek: number,
    inputs: { playerId: string; stats: PlayerMatchStats }[],
  ): Promise<number> {
    const ids = inputs.map((i) => i.playerId);
    const catalog = await this.store.getPlayersByIds(ids);
    const missing = ids.filter((id) => !catalog.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown player(s): ${missing.join(', ')}`);
    }

    const rows = inputs.map((i) => {
      const position = catalog.get(i.playerId)!.position;
      return {
        playerId: i.playerId,
        minutes: i.stats.minutes,
        points: scorePlayerMatch(position, i.stats),
        stats: JSON.stringify(i.stats),
      };
    });
    return this.store.upsertResults(gameweek, rows);
  }

  /** Score + grade + rank a (gameweek, format) field from stored squads+results. */
  async scoreField(gameweek: number, format: FormatId): Promise<ScoredEntry[]> {
    const [field, results] = await Promise.all([
      this.store.getField(gameweek, format),
      this.store.getResults(gameweek),
    ]);
    return this.fantasy.scoreGameweek(field, results);
  }

  /**
   * Settle a paid pool from a gameweek's fantasy result: score the field, derive
   * the ranked address list, and hand it to the settlement service (which reads
   * the pool, computes the split, builds the root, and posts finalize).
   */
  async settlePool(
    gameweek: number,
    format: FormatId,
    poolId: number,
  ): Promise<SettleResult> {
    const scored = await this.scoreField(gameweek, format);
    if (scored.length === 0) {
      throw new BadRequestException('No entries to settle for this field.');
    }
    const ranking = this.fantasy.rankingForSettlement(scored);
    return this.settlement.settle(poolId, ranking);
  }
}
