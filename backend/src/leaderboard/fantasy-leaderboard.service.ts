import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { FantasyStoreService } from '../fantasy/fantasy-store.service';
import { FantasyService } from '../fantasy/fantasy.service';
import { bestGradePerManager } from '../fantasy/normalize';
import { SeasonService } from '../season/season.service';
import { SettlementService, type SettleResult } from '../settlement/settlement.service';
import { Profile } from '../profile/profile.entity';
import type { FormatId } from '../fantasy/types';

export type Period = 'month' | 'season';
const FORMATS: FormatId[] = ['FIVE_ASIDE', 'CLASSIC'];
/** How many top ranks are prize places (display + who settlement pays). */
const PRIZE_PLACES = 10;

export interface LeaderboardRow {
  rank: number;
  address: string;
  username: string | null;
  points: number; // sum of best per-gameweek grades (0–100 each), fantasy only
  gameweeks: number; // scored gameweeks contributed to
  inPrizes: boolean;
}

export interface LeaderboardWindow {
  period: Period;
  label: string;
  startsAt: number;
  endsAt: number;
}

export interface FantasyBoard {
  window: LeaderboardWindow | null;
  prizePlaces: number;
  rows: LeaderboardRow[];
}

/**
 * The COMPETITIVE fantasy leaderboards — ranked by fantasy skill only (quiz /
 * streak never contribute). Fairness reuses the General-Points design: within
 * each gameweek/format a manager's raw score becomes a 0–100 grade, we take
 * their BEST format that gameweek, then sum those best grades across the window.
 * So 5-Aside and Classic reach the same ceiling and nothing stacks.
 *
 * Windows are the admin-defined season, or the current calendar month clipped to
 * it. Top finishers are paid in cUSD by reusing the TournamentPool settlement —
 * a leaderboard prize is just a pool whose ranking is this board.
 */
@Injectable()
export class FantasyLeaderboardService {
  constructor(
    private readonly store: FantasyStoreService,
    private readonly fantasy: FantasyService,
    private readonly season: SeasonService,
    private readonly settlement: SettlementService,
    @InjectRepository(Profile)
    private readonly profiles: Repository<Profile>,
  ) {}

  /** Resolve the [start,end] window for a period from the active season. */
  private async windowFor(period: Period): Promise<LeaderboardWindow | null> {
    const s = await this.season.getActiveSeason();
    if (!s) return null;
    const seasonStart = s.startsAt.getTime();
    const seasonEnd = s.endsAt.getTime();

    if (period === 'season') {
      return { period, label: s.name, startsAt: seasonStart, endsAt: seasonEnd };
    }

    // Current calendar month (UTC), clipped to the season bounds.
    const now = new Date();
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
    const monthEnd = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - 1;
    const label = now.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return {
      period,
      label,
      startsAt: Math.max(monthStart, seasonStart),
      endsAt: Math.min(monthEnd, seasonEnd),
    };
  }

  /** Gameweeks whose deadline falls in the window AND have recorded results. */
  private async scoredGameweeksIn(startsAt: number, endsAt: number): Promise<number[]> {
    const deadlines = await this.store.listDeadlines();
    const inWindow = deadlines
      .filter((d) => {
        const t = d.deadline.getTime();
        return t >= startsAt && t <= endsAt;
      })
      .map((d) => d.gameweek);

    const scored: number[] = [];
    for (const gw of inWindow) {
      const results = await this.store.getResults(gw);
      if (Object.keys(results).length > 0) scored.push(gw);
    }
    return scored;
  }

  /** Rank managers for a window: sum of best per-gameweek grades. */
  private async computeRows(startsAt: number, endsAt: number): Promise<Omit<LeaderboardRow, 'rank' | 'username' | 'inPrizes'>[]> {
    const gameweeks = await this.scoredGameweeksIn(startsAt, endsAt);
    const totals = new Map<string, { points: number; gameweeks: number }>();

    for (const gw of gameweeks) {
      const results = await this.store.getResults(gw);
      // Grade every entry across BOTH formats, then keep each manager's best
      // grade for this gameweek (cross-format fairness — nothing stacks).
      const graded: { userId: string; grade: number }[] = [];
      for (const format of FORMATS) {
        const field = await this.store.getField(gw, format);
        if (field.length === 0) continue;
        const scored = this.fantasy.scoreGameweek(field, results);
        for (const s of scored) graded.push({ userId: s.userId, grade: s.grade });
      }
      const best = bestGradePerManager(graded);
      for (const [addr, grade] of best) {
        const cur = totals.get(addr) ?? { points: 0, gameweeks: 0 };
        cur.points += grade;
        cur.gameweeks += 1;
        totals.set(addr, cur);
      }
    }

    return [...totals.entries()]
      .map(([address, v]) => ({ address, points: Math.round(v.points * 10) / 10, gameweeks: v.gameweeks }))
      .sort((a, b) => b.points - a.points);
  }

  /** The full board for a period, with usernames + prize flags. */
  async getBoard(period: Period): Promise<FantasyBoard> {
    const window = await this.windowFor(period);
    if (!window) return { window: null, prizePlaces: PRIZE_PLACES, rows: [] };

    const base = await this.computeRows(window.startsAt, window.endsAt);
    const names = await this.usernames(base.map((r) => r.address));
    const rows: LeaderboardRow[] = base.map((r, i) => ({
      rank: i + 1,
      address: r.address,
      username: names.get(r.address) ?? null,
      points: r.points,
      gameweeks: r.gameweeks,
      inPrizes: i < PRIZE_PLACES,
    }));
    return { window, prizePlaces: PRIZE_PLACES, rows };
  }

  /** Addresses best-first — the ranking fed to pool settlement. */
  async ranking(period: Period): Promise<string[]> {
    const window = await this.windowFor(period);
    if (!window) throw new BadRequestException('No active season to rank.');
    const base = await this.computeRows(window.startsAt, window.endsAt);
    return base.map((r) => r.address);
  }

  /** Pay top finishers in cUSD: settle a funded pool to this board's ranking. */
  async settle(period: Period, poolId: number): Promise<SettleResult> {
    const ranking = await this.ranking(period);
    if (ranking.length === 0) {
      throw new BadRequestException('No ranked managers to settle.');
    }
    return this.settlement.settle(poolId, ranking);
  }

  private async usernames(addresses: string[]): Promise<Map<string, string | null>> {
    const map = new Map<string, string | null>();
    const unique = [...new Set(addresses)];
    if (unique.length === 0) return map;
    const rows = await this.profiles.find({
      where: { address: In(unique) },
      select: { address: true, username: true },
    });
    for (const r of rows) map.set(r.address, r.username);
    return map;
  }
}
