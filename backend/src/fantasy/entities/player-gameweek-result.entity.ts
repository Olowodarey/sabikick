import { Column, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * A footballer's computed result for a gameweek. `points` is derived from the
 * raw `stats` using the catalog position (source of truth), so it can't be
 * spoofed; `stats` is kept as JSON for audit / re-scoring.
 */
@Entity('player_gameweek_results')
@Index(['gameweek'])
export class PlayerGameweekResult {
  @PrimaryColumn('int')
  gameweek: number;

  @PrimaryColumn()
  playerId: string;

  @Column('int')
  minutes: number;

  @Column('int')
  points: number;

  @Column('text')
  stats: string;

  @UpdateDateColumn()
  updatedAt: Date;
}
