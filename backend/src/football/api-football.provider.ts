import { Injectable, Logger } from '@nestjs/common';
import type {
  FootballProvider,
  ProviderPlayer,
  ProviderStat,
} from './football-provider';
import type { PlayerMatchStats, Position } from '../fantasy/types';
import { performancePrice } from './pricing';

/** API-Football league ids. */
const LEAGUES = [
  { id: 39, code: 'EPL' },
  { id: 140, code: 'LALIGA' },
] as const;

/**
 * Real EPL + LaLiga feed via API-Football (api-sports.io). Supports historical
 * seasons, so you can test off-season by pointing FOOTBALL_SEASON at a completed
 * season and syncing a finished gameweek (round).
 *
 * Env: FOOTBALL_API_KEY (required), FOOTBALL_API_HOST (default
 * v3.football.api-sports.io), FOOTBALL_SEASON (e.g. 2023 to test now).
 *
 * NOTE: the free tier is ~100 req/day; a full player sync is paginated and can
 * be heavy — prefer the `sample` provider for routine dev, and use this to pull
 * real data for a specific season/gameweek.
 */
@Injectable()
export class ApiFootballProvider implements FootballProvider {
  readonly name = 'api-football';
  private readonly logger = new Logger(ApiFootballProvider.name);
  private readonly host: string;
  private readonly key?: string;
  private readonly season: number;

  constructor() {
    this.host = process.env.FOOTBALL_API_HOST ?? 'v3.football.api-sports.io';
    this.key = process.env.FOOTBALL_API_KEY;
    this.season = Number(process.env.FOOTBALL_SEASON ?? 2023);
  }

  private async get<T>(path: string): Promise<T> {
    if (!this.key) {
      throw new Error('FOOTBALL_API_KEY not set — cannot use the api provider.');
    }
    const res = await fetch(`https://${this.host}/${path}`, {
      headers: { 'x-apisports-key': this.key },
    });
    if (!res.ok) throw new Error(`api-football ${path} -> ${res.status}`);
    const json = (await res.json()) as { response: T; paging?: { current: number; total: number } };
    return json as unknown as T;
  }

  private leaguesFor(codes?: string[]) {
    return codes ? LEAGUES.filter((l) => codes.includes(l.code)) : LEAGUES;
  }

  /** `codes` limits to specific leagues (e.g. ['LALIGA']) — used by the live
   *  composite so EPL comes from FPL and only LaLiga hits this (rate-limited) API. */
  async getPlayers(codes?: string[]): Promise<ProviderPlayer[]> {
    const players: ProviderPlayer[] = [];
    for (const league of this.leaguesFor(codes)) {
      let page = 1;
      let total = 1;
      do {
        const data = await this.get<{
          response: ApiPlayer[];
          paging: { current: number; total: number };
        }>(`players?league=${league.id}&season=${this.season}&page=${page}`);
        for (const r of data.response) {
          const stat = r.statistics?.[0];
          const pos = mapPosition(stat?.games?.position);
          if (!pos) continue;
          players.push({
            id: `af_${r.player.id}`,
            name: r.player.name,
            position: pos,
            team: stat?.team?.name ?? '',
            league: league.code,
            // Data APIs carry no fantasy price — derive one from performance.
            price: performancePrice({ position: pos, goals: stat?.goals?.total ?? 0 }),
          });
        }
        total = data.paging?.total ?? 1;
        page += 1;
      } while (page <= total);
      this.logger.log(`Fetched ${players.length} players so far (${league.code}).`);
    }
    return players;
  }

  async getGameweekStats(gameweek: number, codes?: string[]): Promise<ProviderStat[]> {
    const out: ProviderStat[] = [];
    for (const league of this.leaguesFor(codes)) {
      const round = encodeURIComponent(`Regular Season - ${gameweek}`);
      const fixtures = await this.get<{ response: { fixture: { id: number } }[] }>(
        `fixtures?league=${league.id}&season=${this.season}&round=${round}`,
      );
      for (const f of fixtures.response) {
        const detail = await this.get<{ response: ApiFixturePlayers[] }>(
          `fixtures/players?fixture=${f.fixture.id}`,
        );
        for (const team of detail.response) {
          for (const p of team.players) {
            out.push({ playerId: `af_${p.player.id}`, stats: mapStats(p.statistics[0]) });
          }
        }
      }
    }
    return out;
  }
}

// ---- API response shapes (partial) -----------------------------------
interface ApiPlayer {
  player: { id: number; name: string };
  statistics: {
    team?: { name: string };
    games?: { position?: string };
    goals?: { total?: number };
  }[];
}
interface ApiFixturePlayers {
  players: { player: { id: number }; statistics: ApiStat[] }[];
}
interface ApiStat {
  games?: { minutes?: number };
  goals?: { total?: number; assists?: number; conceded?: number; saves?: number };
  cards?: { yellow?: number; red?: number };
  penalty?: { saved?: number; missed?: number };
}

function mapPosition(p?: string): Position | null {
  switch (p) {
    case 'Goalkeeper':
      return 'GK';
    case 'Defender':
      return 'DEF';
    case 'Midfielder':
      return 'MID';
    case 'Attacker':
      return 'FWD';
    default:
      return null;
  }
}

function mapStats(s: ApiStat): PlayerMatchStats {
  const minutes = s.games?.minutes ?? 0;
  const conceded = s.goals?.conceded ?? 0;
  return {
    minutes,
    goals: s.goals?.total ?? 0,
    assists: s.goals?.assists ?? 0,
    goalsConceded: conceded,
    cleanSheet: minutes >= 60 && conceded === 0,
    saves: s.goals?.saves ?? 0,
    yellowCards: s.cards?.yellow ?? 0,
    redCards: s.cards?.red ?? 0,
    penaltiesSaved: s.penalty?.saved ?? 0,
    penaltiesMissed: s.penalty?.missed ?? 0,
  };
}
