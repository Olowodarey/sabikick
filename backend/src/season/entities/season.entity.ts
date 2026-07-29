import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * A Season — the admin-defined time window the Season Pass runs over and
 * (later) that leaderboards reset around. Exactly one is `active` at a time.
 */
@Entity('seasons')
export class Season {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'timestamptz' })
  startsAt: Date;

  @Column({ type: 'timestamptz' })
  endsAt: Date;

  /** The current season the app displays. Setting a new one deactivates others. */
  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
