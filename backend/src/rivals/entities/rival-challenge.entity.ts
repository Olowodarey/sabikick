import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A 1v1 head-to-head challenge between two managers for a single (gameweek,
 * format). The challenger issues it (signed); the opponent accepts/declines
 * (signed). The outcome is computed from the same fantasy scoring engine once
 * the gameweek's results are in — no separate scorekeeping.
 *
 * `parentId` links a rematch back to the challenge it was spawned from.
 */
@Entity('rival_challenges')
@Index(['challenger'])
@Index(['opponent'])
export class RivalChallenge {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Wallet that issued the challenge, lowercased. */
  @Column()
  challenger: string;

  /** Wallet being challenged, lowercased. */
  @Column()
  opponent: string;

  @Column('int')
  gameweek: number;

  /** FIVE_ASIDE | CLASSIC */
  @Column()
  format: string;

  /** PENDING | ACCEPTED | DECLINED | CANCELLED */
  @Column({ default: 'PENDING' })
  status: string;

  /** The challenge this one is a rematch of, if any. */
  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
