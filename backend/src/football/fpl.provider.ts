import { Injectable, Logger } from '@nestjs/common';
import type {
  FootballProvider,
  ProviderPlayer,
  ProviderStat,
} from './football-provider';
import type { Position } from '../fantasy/types';

const POS: Record<number, Position> = { 1: 'GK', 2: 'DEF', 3: 'MID', 4: 'FWD' };

/**
 * Official Fantasy Premier League feed — FREE, no key. Gives the REAL EPL
 * player prices (`now_cost`), positions and teams from `bootstrap-static`, and
 * per-gameweek raw stats from `event/{gw}/live`. EPL only.
 *
 * Prices are authentic today (even pre-season). Live gameweek stats are only
 * populated once the current season's gameweek is played — for off-season
 * RESULTS testing use the `sample` or `api` (past-season) provider.
 */
@Injectable()
export class FplProvider implements FootballProvider {
  readonly name = 'fpl';
  private readonly logger = new Logger(FplProvider.name);
  private readonly base = 'https://fantasy.premierleague.com/api';

  private async get<T>(path: string): Promise<T> {
    const res = await fetch(`${this.base}${path}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (SabiKick)' },
    });
    if (!res.ok) throw new Error(`fpl ${path} -> ${res.status}`);
    return res.json() as Promise<T>;
  }

  async getPlayers(): Promise<ProviderPlayer[]> {
    const boot = await this.get<Bootstrap>('/bootstrap-static/');
    const teams = new Map(boot.teams.map((t) => [t.id, t.name]));
    const players = boot.elements
      .filter((e) => POS[e.element_type])
      .map((e) => ({
        id: `fpl_${e.id}`,
        name: e.web_name,
        position: POS[e.element_type],
        team: teams.get(e.team) ?? '',
        league: 'EPL',
        price: e.now_cost / 10, // REAL FPL price (e.g. 155 -> 15.5)
      }));
    this.logger.log(`FPL: ${players.length} EPL players with real prices.`);
    return players;
  }

  async getGameweekStats(gameweek: number): Promise<ProviderStat[]> {
    const live = await this.get<Live>(`/event/${gameweek}/live/`);
    return live.elements.map((el) => ({
      playerId: `fpl_${el.id}`,
      stats: {
        minutes: el.stats.minutes ?? 0,
        goals: el.stats.goals_scored ?? 0,
        assists: el.stats.assists ?? 0,
        cleanSheet: (el.stats.clean_sheets ?? 0) > 0,
        goalsConceded: el.stats.goals_conceded ?? 0,
        ownGoals: el.stats.own_goals ?? 0,
        penaltiesSaved: el.stats.penalties_saved ?? 0,
        penaltiesMissed: el.stats.penalties_missed ?? 0,
        yellowCards: el.stats.yellow_cards ?? 0,
        redCards: el.stats.red_cards ?? 0,
        saves: el.stats.saves ?? 0,
      },
    }));
  }
}

// ---- FPL response shapes (partial) -----------------------------------
interface Bootstrap {
  teams: { id: number; name: string }[];
  elements: {
    id: number;
    web_name: string;
    element_type: number;
    team: number;
    now_cost: number;
  }[];
}
interface Live {
  elements: {
    id: number;
    stats: {
      minutes?: number;
      goals_scored?: number;
      assists?: number;
      clean_sheets?: number;
      goals_conceded?: number;
      own_goals?: number;
      penalties_saved?: number;
      penalties_missed?: number;
      yellow_cards?: number;
      red_cards?: number;
      saves?: number;
    };
  }[];
}
