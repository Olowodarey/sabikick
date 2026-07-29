import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One submission deadline per gameweek (first kickoff across both leagues).
 * If no row exists for a gameweek, submissions are open.
 */
@Entity('fantasy_deadlines')
export class FantasyDeadline {
  @PrimaryColumn('int')
  gameweek: number;

  @Column({ type: 'timestamptz' })
  deadline: Date;
}
