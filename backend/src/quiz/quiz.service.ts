import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Hex } from 'viem';
import { QUIZ_BANK, QuizQuestion } from './quiz.data';
import { SubmitQuizDto } from './dto/submit-quiz.dto';
import { CheckInVoucher, StreakSignerService } from './streak-signer.service';
import { QuizSubmission } from './quiz-submission.entity';

/** Number of questions served per day. */
const QUESTIONS_PER_DAY = 5;
/** Points awarded per correct answer (off-chain General-Points input). */
const POINTS_PER_CORRECT = 100;
/** Max speed bonus added to the whole run when answered quickly. */
const SPEED_BONUS_MAX = 50;
/** Window (ms) over which the speed bonus decays to zero (5 questions). */
const SPEED_WINDOW_MS = 60_000;

/** A question with the answer stripped — safe to send to the client. */
export type PublicQuestion = Omit<QuizQuestion, 'answerIndex'>;

export interface DailyQuiz {
  day: number; // UTC day index — matches the contract's block.timestamp / 1 days
  questions: PublicQuestion[];
}

export interface GradedAnswer {
  questionId: string;
  yourChoice: number;
  correctChoice: number;
  correct: boolean;
}

export interface QuizResult {
  day: number;
  correct: number;
  total: number;
  baseScore: number;
  speedBonus: number;
  score: number;
  answers: GradedAnswer[];
  /** True when this was already submitted earlier today (idempotent replay). */
  alreadySubmitted: boolean;
  /** True when all 5 were answered — the rule for earning the streak stamp. */
  eligibleForStreak: boolean;
  /** Signed check-in voucher to pass to submitDailyQuiz on-chain. Null if not
   *  eligible or the signer isn't configured. */
  checkIn: CheckInVoucher | null;
}

@Injectable()
export class QuizService {
  constructor(
    private readonly signer: StreakSignerService,
    @InjectRepository(QuizSubmission)
    private readonly submissions: Repository<QuizSubmission>,
  ) {}

  /** UTC day index — identical basis to the on-chain streak clock. */
  getDayIndex(now: number = Date.now()): number {
    return Math.floor(now / 86_400_000);
  }

  /** The 5 questions for the current UTC day (deterministic — same for everyone). */
  getTodayQuiz(): DailyQuiz {
    const day = this.getDayIndex();
    const picked = this.pickForDay(day);
    return {
      day,
      questions: picked.map(({ answerIndex: _a, ...pub }) => pub),
    };
  }

  async hasSubmittedToday(address: string): Promise<boolean> {
    return (await this.getTodayResult(address)) !== undefined;
  }

  async getTodayResult(address: string): Promise<QuizResult | undefined> {
    const row = await this.submissions.findOne({
      where: { address: address.toLowerCase(), day: this.getDayIndex() },
    });
    return row ? this.rowToResult(row) : undefined;
  }

  /** Cumulative quiz points earned by an address across all days. */
  async getPoints(address: string): Promise<number> {
    const row = await this.submissions
      .createQueryBuilder('q')
      .select('COALESCE(SUM(q.score), 0)', 'sum')
      .where('q.address = :address', { address: address.toLowerCase() })
      .getRawOne<{ sum: string }>();
    return Number(row?.sum ?? 0);
  }

  /** Days this address has played (submitted). */
  async getDaysPlayed(address: string): Promise<number> {
    return this.submissions.count({
      where: { address: address.toLowerCase() },
    });
  }

  /** Aggregate every player's quiz points + days played (for the leaderboard). */
  async leaderboardEntries(): Promise<
    { address: string; points: number; daysPlayed: number }[]
  > {
    const rows = await this.submissions
      .createQueryBuilder('q')
      .select('q.address', 'address')
      .addSelect('COALESCE(SUM(q.score), 0)', 'points')
      .addSelect('COUNT(*)', 'daysPlayed')
      .groupBy('q.address')
      .getRawMany<{ address: string; points: string; daysPlayed: string }>();
    return rows.map((g) => ({
      address: g.address,
      points: Number(g.points),
      daysPlayed: Number(g.daysPlayed),
    }));
  }

  /** Returns a copy of `result` with a freshly-signed check-in voucher when the
   *  player is eligible (answered all 5). Vouchers are short-lived, so we mint a
   *  new one each time rather than persist a stale signature. */
  async attachVoucher(
    result: QuizResult,
    address: string,
  ): Promise<QuizResult> {
    if (!result.eligibleForStreak) return { ...result, checkIn: null };
    const checkIn = await this.signer.signCheckIn(
      address as Hex,
      result.day,
    );
    return { ...result, checkIn };
  }

  /** Grades a submission off-chain and records it. Idempotent per address/day.
   *  Issues a signed check-in voucher when all 5 were answered. */
  async grade(dto: SubmitQuizDto): Promise<QuizResult> {
    const day = this.getDayIndex();
    const address = dto.address.toLowerCase();

    const existing = await this.getTodayResult(address);
    if (existing) {
      return this.attachVoucher(
        { ...existing, alreadySubmitted: true },
        dto.address,
      );
    }

    const todays = this.pickForDay(day);
    const byId = new Map(todays.map((q) => [q.id, q]));

    // Every answer must reference a question from today's set.
    for (const a of dto.answers) {
      if (!byId.has(a.questionId)) {
        throw new BadRequestException(
          `Question "${a.questionId}" is not in today's quiz.`,
        );
      }
    }

    const graded: GradedAnswer[] = todays.map((q) => {
      const given = dto.answers.find((a) => a.questionId === q.id);
      const yourChoice = given ? given.choice : -1;
      return {
        questionId: q.id,
        yourChoice,
        correctChoice: q.answerIndex,
        correct: yourChoice === q.answerIndex,
      };
    });

    const correct = graded.filter((g) => g.correct).length;
    const baseScore = correct * POINTS_PER_CORRECT;
    const speedBonus = correct > 0 ? this.speedBonus(dto.elapsedMs) : 0;
    // Streak eligibility = a genuine attempt at all 5 (score doesn't matter).
    const eligibleForStreak = graded.every((g) => g.yourChoice !== -1);

    const result: QuizResult = {
      day,
      correct,
      total: todays.length,
      baseScore,
      speedBonus,
      score: baseScore + speedBonus,
      answers: graded,
      alreadySubmitted: false,
      eligibleForStreak,
      checkIn: null, // minted fresh on the way out (not persisted)
    };

    // Persist. `insert` (not upsert) so a genuine race still keeps the first
    // graded submission for the day; a duplicate just replays the stored one.
    try {
      await this.submissions.insert({
        address,
        day,
        correct,
        total: result.total,
        baseScore,
        speedBonus,
        score: result.score,
        eligibleForStreak,
        answers: JSON.stringify(graded),
      });
    } catch {
      const raced = await this.getTodayResult(address);
      if (raced) {
        return this.attachVoucher(
          { ...raced, alreadySubmitted: true },
          dto.address,
        );
      }
      throw new BadRequestException('Could not record submission. Try again.');
    }

    return this.attachVoucher(result, dto.address);
  }

  // ---------------------------------------------------------------------

  /** Reconstruct the API-shaped result from a stored row. */
  private rowToResult(row: {
    day: number;
    correct: number;
    total: number;
    baseScore: number;
    speedBonus: number;
    score: number;
    eligibleForStreak: boolean;
    answers: string;
  }): QuizResult {
    return {
      day: row.day,
      correct: row.correct,
      total: row.total,
      baseScore: row.baseScore,
      speedBonus: row.speedBonus,
      score: row.score,
      answers: JSON.parse(row.answers) as GradedAnswer[],
      alreadySubmitted: false,
      eligibleForStreak: row.eligibleForStreak,
      checkIn: null,
    };
  }

  private speedBonus(elapsedMs?: number): number {
    if (elapsedMs === undefined) return 0;
    const remaining = 1 - Math.min(elapsedMs, SPEED_WINDOW_MS) / SPEED_WINDOW_MS;
    return Math.round(SPEED_BONUS_MAX * remaining);
  }

  /** Deterministically pick the day's questions (seeded by the UTC day index). */
  private pickForDay(day: number): QuizQuestion[] {
    const rng = mulberry32(day + 1);
    const pool = [...QUIZ_BANK];
    // Fisher-Yates with a seeded PRNG -> same order for a given day.
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, QUESTIONS_PER_DAY);
  }
}

/** Small deterministic PRNG so a given day always yields the same questions. */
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
