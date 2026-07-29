import { Injectable, Logger } from '@nestjs/common';
import type {
  FootballProvider,
  ProviderPlayer,
  ProviderStat,
} from './football-provider';
import { FplProvider } from './fpl.provider';
import { ApiFootballProvider } from './api-football.provider';

/**
 * The real EPL + LaLiga feed: **EPL from FPL** (real prices, free) and **LaLiga
 * from API-Football** (formula prices). API-Football is limited to LaLiga here so
 * EPL never wastes its rate-limited quota.
 *
 * The LaLiga half is **best-effort**: if API-Football is misconfigured (no
 * FOOTBALL_API_KEY) or rate-limited, we log a warning and still return the EPL
 * data — a broken LaLiga key must never wipe out the working EPL catalog.
 */
@Injectable()
export class LiveProvider implements FootballProvider {
  readonly name = 'live';
  private readonly logger = new Logger(LiveProvider.name);

  constructor(
    private readonly fpl: FplProvider,
    private readonly api: ApiFootballProvider,
  ) {}

  async getPlayers(): Promise<ProviderPlayer[]> {
    const epl = await this.fpl.getPlayers();
    let laliga: ProviderPlayer[] = [];
    try {
      laliga = await this.api.getPlayers(['LALIGA']);
    } catch (e) {
      this.warnLaLiga('players', e);
    }
    return [...epl, ...laliga];
  }

  async getGameweekStats(gameweek: number): Promise<ProviderStat[]> {
    const epl = await this.fpl.getGameweekStats(gameweek);
    let laliga: ProviderStat[] = [];
    try {
      laliga = await this.api.getGameweekStats(gameweek, ['LALIGA']);
    } catch (e) {
      this.warnLaLiga('gameweek stats', e);
    }
    return [...epl, ...laliga];
  }

  private warnLaLiga(what: string, e: unknown): void {
    const msg = e instanceof Error ? e.message : String(e);
    this.logger.warn(
      `LaLiga ${what} skipped (${msg}). Set FOOTBALL_API_KEY to enable it — EPL was still synced.`,
    );
  }
}
