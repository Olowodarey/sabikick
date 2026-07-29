import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A manager's submitted squad for one (gameweek, format). `starters`/`subs` are
 * JSON arrays of SquadSlot ({ playerId, position, price }) — resolved from the
 * Player catalog at submit time so scoring can rebuild the squad without a
 * re-lookup.
 */
@Entity('fantasy_entries')
@Unique(['userId', 'gameweek', 'format'])
@Index(['gameweek', 'format'])
export class FantasyEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Wallet address, lowercased. */
  @Column()
  userId: string;

  @Column('int')
  gameweek: number;

  /** FIVE_ASIDE | CLASSIC */
  @Column()
  format: string;

  /** JSON SquadSlot[] */
  @Column('text')
  starters: string;

  /** JSON SquadSlot[] */
  @Column('text')
  subs: string;

  @Column()
  captainId: string;

  @Column()
  viceId: string;

  /** One-shot chip played this gameweek: NONE | TRIPLE_CAPTAIN | BENCH_BOOST. */
  @Column({ default: 'NONE' })
  chip: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
