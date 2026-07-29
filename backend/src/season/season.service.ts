import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { Season } from './entities/season.entity';
import { QuizSubmission } from '../quiz/quiz-submission.entity';
import { FantasyEntry } from '../fantasy/entities/fantasy-entry.entity';
import { RivalChallenge } from '../rivals/entities/rival-challenge.entity';
import {
  PASS_TIERS,
  XP_WEIGHTS,
  tierProgress,
  type PassTier,
} from './season-pass';

export interface SeasonView {
  id: string;
  name: string;
  startsAt: number;
  endsAt: number;
  live: boolean; // now is within [startsAt, endsAt]
}

export interface XpBreakdown {
  quiz: number;
  fantasy: number;
  rivals: number;
}

export interface PassProgress {
  season: SeasonView | null;
  xp: number;
  breakdown: XpBreakdown;
  tier: number;
  xpIntoTier: number;
  xpForTier: number;
  nextTierXp: number | null;
  tiers: (PassTier & { unlocked: boolean })[];
}

/**
 * Season Pass — a personal progression track over the admin-defined season
 * window. XP is derived on-read from existing activity (quiz score, fantasy
 * squads, accepted Rivals) so there's no separate XP ledger to keep in sync.
 */
@Injectable()
export class SeasonService {
  constructor(
    @InjectRepository(Season)
    private readonly seasons: Repository<Season>,
    @InjectRepository(QuizSubmission)
    private readonly quiz: Repository<QuizSubmission>,
    @InjectRepository(FantasyEntry)
    private readonly entries: Repository<FantasyEntry>,
    @InjectRepository(RivalChallenge)
    private readonly rivals: Repository<RivalChallenge>,
  ) {}

  /** Admin: set the active season window (deactivates any previous). */
  async createSeason(name: string, startsAt: string, endsAt: string): Promise<SeasonView> {
    const start = new Date(startsAt);
    const end = new Date(endsAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid start/end datetime.');
    }
    if (end.getTime() <= start.getTime()) {
      throw new BadRequestException('Season end must be after its start.');
    }
    await this.seasons.update({ active: true }, { active: false });
    const row = await this.seasons.save(
      this.seasons.create({ name: name.trim(), startsAt: start, endsAt: end, active: true }),
    );
    return this.toView(row);
  }

  async getActiveSeason(): Promise<Season | null> {
    return this.seasons.findOne({
      where: { active: true },
      order: { createdAt: 'DESC' },
    });
  }

  /** A wallet's Pass progress for the active season. */
  async getProgress(address: string): Promise<PassProgress> {
    const season = await this.getActiveSeason();
    if (!season) {
      return {
        season: null,
        xp: 0,
        breakdown: { quiz: 0, fantasy: 0, rivals: 0 },
        tier: 0,
        xpIntoTier: 0,
        xpForTier: 0,
        nextTierXp: PASS_TIERS[0]?.xpRequired ?? null,
        tiers: PASS_TIERS.map((t) => ({ ...t, unlocked: false })),
      };
    }

    const breakdown = await this.computeXp(address, season);
    const xp = breakdown.quiz + breakdown.fantasy + breakdown.rivals;
    const { tier, xpIntoTier, xpForTier, nextTierXp } = tierProgress(xp);

    return {
      season: this.toView(season),
      xp,
      breakdown,
      tier,
      xpIntoTier,
      xpForTier,
      nextTierXp,
      tiers: PASS_TIERS.map((t) => ({ ...t, unlocked: xp >= t.xpRequired })),
    };
  }

  // --- XP from existing activity within the season window --------------

  private async computeXp(address: string, season: Season): Promise<XpBreakdown> {
    const addr = address.toLowerCase();
    const s = season.startsAt;
    const e = season.endsAt;

    const quizRow = await this.quiz
      .createQueryBuilder('q')
      .select('COALESCE(SUM(q.score), 0)', 'sum')
      .where('LOWER(q.address) = :addr', { addr })
      .andWhere('q.createdAt BETWEEN :s AND :e', { s, e })
      .getRawOne<{ sum: string }>();
    const quizPoints = Number(quizRow?.sum ?? 0);

    const squadCount = await this.entries.count({
      where: { userId: addr, createdAt: Between(s, e) },
    });

    const rivalCount = await this.rivals.count({
      where: [
        { challenger: addr, status: 'ACCEPTED', createdAt: Between(s, e) },
        { opponent: addr, status: 'ACCEPTED', createdAt: Between(s, e) },
      ],
    });

    return {
      quiz: quizPoints * XP_WEIGHTS.quizPerPoint,
      fantasy: squadCount * XP_WEIGHTS.fantasyPerSquad,
      rivals: rivalCount * XP_WEIGHTS.rivalPerBattle,
    };
  }

  private toView(s: Season): SeasonView {
    const now = Date.now();
    return {
      id: s.id,
      name: s.name,
      startsAt: s.startsAt.getTime(),
      endsAt: s.endsAt.getTime(),
      live: now >= s.startsAt.getTime() && now <= s.endsAt.getTime(),
    };
  }
}
