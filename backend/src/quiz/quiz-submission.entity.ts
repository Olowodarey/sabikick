import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * One graded daily-quiz submission — a single row per (address, UTC day).
 * `answers` is the JSON-encoded GradedAnswer[].
 */
@Entity('quiz_submissions')
@Index(['address'])
export class QuizSubmission {
  @PrimaryColumn()
  address: string;

  @PrimaryColumn('int')
  day: number;

  @Column('int')
  correct: number;

  @Column('int')
  total: number;

  @Column('int')
  baseScore: number;

  @Column('int')
  speedBonus: number;

  @Column('int')
  score: number;

  @Column()
  eligibleForStreak: boolean;

  @Column('text')
  answers: string;

  @CreateDateColumn()
  createdAt: Date;
}
