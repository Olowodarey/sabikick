import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { TournamentClaim } from './tournament-claim.entity';

/**
 * A settled TournamentPool pool: the merkle root posted on-chain plus the
 * off-chain metadata needed to serve proofs. One row per on-chain poolId.
 * Amounts are cUSD wei stored as decimal strings (18-dec exceeds int range).
 */
@Entity('tournament_distributions')
export class TournamentDistribution {
  @PrimaryColumn('int')
  poolId: number;

  @Column()
  merkleRoot: string;

  @Column()
  prizePool: string;

  @Column('int')
  entrantCount: number;

  @Column('int')
  winnerCount: number;

  /** finalize() tx hash, once broadcast. */
  @Column({ type: 'varchar', nullable: true })
  finalizedTx: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => TournamentClaim, (claim) => claim.distribution)
  claims: TournamentClaim[];
}
