import { Injectable, Logger } from '@nestjs/common';
import { FantasyStoreService } from '../fantasy/fantasy-store.service';
import { scorePlayerMatch } from '../fantasy/scoring-rules';
import { SampleProvider } from './sample.provider';
import { ApiFootballProvider } from './api-football.provider';
import { FplProvider } from './fpl.provider';
import { LiveProvider } from './live.provider';
import type { FootballProvider } from './football-provider';

/**
 * Pulls players + gameweek results from the configured football-data source into
 * our catalog (`Player`) and results table (`PlayerGameweekResult`). Points are
 * computed HERE via the fantasy scoring rules from the provider's raw stats, so
 * scoring stays consistent regardless of source.
 *
 * Provider chosen by FOOTBALL_PROVIDER (`sample` default, or `api`).
 */
@Injectable()
export class FootballSyncService {
  private readonly logger = new Logger(FootballSyncService.name);

  constructor(
    private readonly store: FantasyStoreService,
    private readonly sample: SampleProvider,
    private readonly api: ApiFootballProvider,
    private readonly fpl: FplProvider,
    private readonly live: LiveProvider,
  ) {}

  private provider(): FootballProvider {
    switch (process.env.FOOTBALL_PROVIDER) {
      case 'fpl':
        return this.fpl; // real EPL prices, free
      case 'api':
        return this.api; // API-Football (both leagues)
      case 'live':
        return this.live; // EPL (FPL) + LaLiga (API-Football)
      default:
        return this.sample; // built-in, no key
    }
  }

  /** Sync the player catalog. Run before syncing a gameweek. */
  async syncPlayers(): Promise<{
    provider: string;
    players: number;
    byLeague: Record<string, number>;
  }> {
    const provider = this.provider();
    const players = await provider.getPlayers();
    await this.store.upsertPlayers(
      players.map((p) => ({
        id: p.id,
        name: p.name,
        position: p.position,
        price: p.price,
        league: p.league,
        team: p.team,
      })),
    );
    const byLeague = players.reduce<Record<string, number>>((acc, p) => {
      acc[p.league] = (acc[p.league] ?? 0) + 1;
      return acc;
    }, {});
    this.logger.log(
      `Synced ${players.length} players from ${provider.name} (${
        Object.entries(byLeague)
          .map(([l, n]) => `${l}=${n}`)
          .join(', ') || 'none'
      }).`,
    );
    return { provider: provider.name, players: players.length, byLeague };
  }

  /** Sync one gameweek's results. Reads positions from the catalog (source of
   *  truth) and computes points from the provider's raw stats. */
  async syncGameweek(
    gameweek: number,
  ): Promise<{ provider: string; recorded: number; skipped: number }> {
    const provider = this.provider();
    const stats = await provider.getGameweekStats(gameweek);

    const catalog = await this.store.getPlayersByIds(stats.map((s) => s.playerId));
    let skipped = 0;
    const rows = stats
      .map((s) => {
        const player = catalog.get(s.playerId);
        if (!player) {
          skipped += 1;
          return null;
        }
        return {
          playerId: s.playerId,
          minutes: s.stats.minutes,
          points: scorePlayerMatch(player.position, s.stats),
          stats: JSON.stringify(s.stats),
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    await this.store.upsertResults(gameweek, rows);
    this.logger.log(
      `Synced GW${gameweek}: ${rows.length} results from ${provider.name} (${skipped} unknown players skipped).`,
    );
    return { provider: provider.name, recorded: rows.length, skipped };
  }
}
