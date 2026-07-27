import { BadRequestException, Injectable } from '@nestjs/common';
import { QUIZ_BANK, QuizQuestion } from './quiz.data';
import { SubmitQuizDto } from './dto/submit-quiz.dto';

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
}

@Injectable()
export class QuizService {
  /** In-memory submissions: key `${address}:${day}` -> result. Swap for a DB later. */
  private readonly submissions = new Map<string, QuizResult>();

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

  hasSubmittedToday(address: string): boolean {
    return this.submissions.has(this.key(address, this.getDayIndex()));
  }

  getTodayResult(address: string): QuizResult | undefined {
    return this.submissions.get(this.key(address, this.getDayIndex()));
  }

  /** Grades a submission off-chain and records it. Idempotent per address/day. */
  grade(dto: SubmitQuizDto): QuizResult {
    const day = this.getDayIndex();
    const key = this.key(dto.address, day);

    const existing = this.submissions.get(key);
    if (existing) return { ...existing, alreadySubmitted: true };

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
    const speedBonus =
      correct > 0 ? this.speedBonus(dto.elapsedMs) : 0;

    const result: QuizResult = {
      day,
      correct,
      total: todays.length,
      baseScore,
      speedBonus,
      score: baseScore + speedBonus,
      answers: graded,
      alreadySubmitted: false,
    };

    this.submissions.set(key, result);
    return result;
  }

  // ---------------------------------------------------------------------

  private key(address: string, day: number): string {
    return `${address.toLowerCase()}:${day}`;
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
