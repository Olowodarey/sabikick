import { Injectable } from '@nestjs/common';
import type {
  FootballProvider,
  ProviderPlayer,
  ProviderStat,
} from './football-provider';
import type { Position } from '../fantasy/types';

/** A realistic EPL + LaLiga sample pool — real-ish names + prices, so the full
 *  pipeline is testable with no API key while leagues are off-season. */
const P = (
  id: string,
  name: string,
  position: Position,
  price: number,
  league: string,
  team: string,
): ProviderPlayer => ({ id, name, position, price, league, team });

const PLAYERS: ProviderPlayer[] = [
  P('gk1', 'A. Becker', 'GK', 6.0, 'EPL', 'Liverpool'),
  P('gk2', 'Ederson', 'GK', 5.5, 'EPL', 'Man City'),
  P('gk3', 'T. Courtois', 'GK', 5.5, 'LALIGA', 'Real Madrid'),
  P('gk4', 'M. ter Stegen', 'GK', 5.0, 'LALIGA', 'Barcelona'),
  P('df1', 'W. Saliba', 'DEF', 6.0, 'EPL', 'Arsenal'),
  P('df2', 'T. Alexander-Arnold', 'DEF', 7.0, 'EPL', 'Liverpool'),
  P('df3', 'R. Dias', 'DEF', 5.5, 'EPL', 'Man City'),
  P('df4', 'A. Robertson', 'DEF', 6.0, 'EPL', 'Liverpool'),
  P('df5', 'A. Rudiger', 'DEF', 5.0, 'LALIGA', 'Real Madrid'),
  P('df6', 'R. Araujo', 'DEF', 5.0, 'LALIGA', 'Barcelona'),
  P('df7', 'D. Carvajal', 'DEF', 5.5, 'LALIGA', 'Real Madrid'),
  P('df8', 'J. Kounde', 'DEF', 5.0, 'LALIGA', 'Barcelona'),
  P('mf1', 'M. Salah', 'MID', 13.0, 'EPL', 'Liverpool'),
  P('mf2', 'K. De Bruyne', 'MID', 9.5, 'EPL', 'Man City'),
  P('mf3', 'B. Saka', 'MID', 10.0, 'EPL', 'Arsenal'),
  P('mf4', 'C. Palmer', 'MID', 10.5, 'EPL', 'Chelsea'),
  P('mf5', 'Rodri', 'MID', 6.5, 'EPL', 'Man City'),
  P('mf6', 'Rodrygo', 'MID', 7.0, 'LALIGA', 'Real Madrid'),
  P('mf7', 'Pedri', 'MID', 6.0, 'LALIGA', 'Barcelona'),
  P('mf8', 'J. Bellingham', 'MID', 9.5, 'LALIGA', 'Real Madrid'),
  P('mf9', 'Vinicius Jr', 'MID', 11.0, 'LALIGA', 'Real Madrid'),
  P('fw1', 'E. Haaland', 'FWD', 14.0, 'EPL', 'Man City'),
  P('fw2', 'A. Isak', 'FWD', 8.5, 'EPL', 'Newcastle'),
  P('fw3', 'O. Watkins', 'FWD', 9.0, 'EPL', 'Aston Villa'),
  P('fw4', 'R. Lewandowski', 'FWD', 9.0, 'LALIGA', 'Barcelona'),
  P('fw5', 'A. Griezmann', 'FWD', 8.0, 'LALIGA', 'Atletico'),
  P('fw6', 'L. Yamal', 'FWD', 8.5, 'LALIGA', 'Barcelona'),
];

@Injectable()
export class SampleProvider implements FootballProvider {
  readonly name = 'sample';

  getPlayers(): Promise<ProviderPlayer[]> {
    return Promise.resolve(PLAYERS);
  }

  /** Deterministic-but-varied stats seeded by (gameweek, player) so each sync of
   *  the same gameweek yields the same result, and different gameweeks differ. */
  getGameweekStats(gameweek: number): Promise<ProviderStat[]> {
    const out: ProviderStat[] = PLAYERS.map((p, i) => {
      const rng = mulberry32(gameweek * 1000 + i + 1);
      const played = rng() > 0.1; // 90% feature
      if (!played) return { playerId: p.id, stats: { minutes: 0 } };

      const minutes = rng() > 0.15 ? 90 : 60;
      const s: ProviderStat['stats'] = { minutes };

      if (p.position === 'FWD') {
        s.goals = pick(rng(), [0.45, 0.35, 0.2]); // 0,1,2
        if (rng() > 0.7) s.assists = 1;
      } else if (p.position === 'MID') {
        if (rng() > 0.65) s.goals = 1;
        if (rng() > 0.6) s.assists = 1;
      } else {
        // GK / DEF
        s.cleanSheet = rng() > 0.55;
        s.goalsConceded = s.cleanSheet ? 0 : pick(rng(), [0.5, 0.35, 0.15]);
        if (p.position === 'GK') s.saves = Math.floor(rng() * 6);
        if (rng() > 0.9) s.goals = 1;
      }
      if (rng() > 0.88) s.yellowCards = 1;
      return { playerId: p.id, stats: s };
    });
    return Promise.resolve(out);
  }
}

function pick(r: number, weights: number[]): number {
  let acc = 0;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i];
    if (r < acc) return i;
  }
  return weights.length - 1;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
