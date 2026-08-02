import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Off-chain metadata for an on-chain TournamentPool: which fantasy **format**
 * (5-Aside vs Classic) and gameweek it's for. The pool contract is
 * format-agnostic, so this is what stops a 5-Aside squad entering a Classic pool
 * — the join UI reads it to require the matching squad, and settlement scores
 * that format.
 */
@Entity('pool_meta')
export class PoolMeta {
  /** On-chain pool id (1-based). */
  @PrimaryColumn('int')
  poolId: number;

  /** FIVE_ASIDE | CLASSIC */
  @Column()
  format: string;

  @Column('int')
  gameweek: number;

  @UpdateDateColumn()
  updatedAt: Date;
}
