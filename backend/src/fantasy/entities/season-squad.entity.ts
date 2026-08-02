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
 * A manager's PERSISTENT squad for one (format, season) — the FPL-style team you
 * build once and then only transfer into/out of. Distinct from {FantasyEntry},
 * which is the per-gameweek snapshot that scoring reads: on every build/transfer/
 * lineup change we snapshot this squad into the open gameweek's entry, so scoring
 * and settlement stay unchanged.
 *
 * `roster` stores each owned player with the PRICE THEY PAID (`purchasePrice`),
 * captured at buy time and independent of the live catalog price — that's what
 * the sell-value formula compares against. `bank` is the leftover budget.
 */
@Entity('fantasy_season_squads')
@Unique(['userId', 'format', 'seasonId'])
@Index(['seasonId', 'format'])
export class SeasonSquad {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Wallet address, lowercased. */
  @Column()
  userId: string;

  /** FIVE_ASIDE | CLASSIC */
  @Column()
  format: string;

  /** Active season id (or 'default' when no season window is set). */
  @Column()
  seasonId: string;

  /** JSON RosterSlot[] — { playerId, position, purchasePrice }. */
  @Column('text')
  roster: string;

  /** JSON string[] — the subset of roster playerIds currently in the XI. */
  @Column('text')
  starterIds: string;

  /** JSON string[] — the bench playerIds in AUTO-SUB PRIORITY order (FPL bench
   *  order: the first eligible sub replaces a non-playing starter first). */
  @Column('text', { default: '[]' })
  benchIds: string;

  @Column()
  captainId: string;

  @Column()
  viceId: string;

  /** One-shot chip played on the open gameweek: NONE | TRIPLE_CAPTAIN | BENCH_BOOST. */
  @Column({ default: 'NONE' })
  chip: string;

  /** Leftover budget (virtual credits) not tied up in players. */
  @Column('double precision', { default: 0 })
  bank: number;

  /** Free transfers available now (1 per gameweek, bankable up to 5). */
  @Column('int', { default: 1 })
  freeTransfers: number;

  /** Paid (emergency) transfers already made in `paidGw`. */
  @Column('int', { default: 0 })
  paidThisGw: number;

  /** The gameweek `paidThisGw` counts for (reset on rollover). */
  @Column('int', { default: 0 })
  paidGw: number;

  /** Last gameweek we rolled free transfers forward for (idempotent rollover). */
  @Column('int', { default: 0 })
  lastRolloverGw: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
