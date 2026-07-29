import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TournamentDistribution } from './tournament-distribution.entity';

/**
 * One winner's claimable leaf in a distribution, with its merkle proof.
 * `proof` is a JSON array of 0x-prefixed sibling hashes.
 */
@Entity('tournament_claims')
@Index(['poolId', 'address'])
export class TournamentClaim {
  @PrimaryColumn('int')
  poolId: number;

  @PrimaryColumn('int')
  index: number;

  @Column()
  address: string;

  @Column()
  amount: string;

  @Column('text')
  proof: string;

  @ManyToOne(() => TournamentDistribution, (dist) => dist.claims, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'poolId', referencedColumnName: 'poolId' })
  distribution: TournamentDistribution;
}
