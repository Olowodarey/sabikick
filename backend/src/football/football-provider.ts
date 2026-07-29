import type { PlayerMatchStats, Position } from '../fantasy/types';

/** A footballer as delivered by a data source. */
export interface ProviderPlayer {
  id: string;
  name: string;
  position: Position;
  team: string;
  league: string; // EPL | LALIGA
  price: number; // virtual credits (data APIs don't give fantasy prices)
}

/** One footballer's raw match stats for a gameweek. */
export interface ProviderStat {
  playerId: string;
  stats: PlayerMatchStats;
}

/**
 * A pluggable football-data source. Implementations: `sample` (built-in, no key
 * — for off-season/offline testing) and `api-football` (real EPL+LaLiga feed,
 * incl. historical seasons so you can test against a completed gameweek).
 */
export interface FootballProvider {
  readonly name: string;
  getPlayers(): Promise<ProviderPlayer[]>;
  getGameweekStats(gameweek: number): Promise<ProviderStat[]>;
}
