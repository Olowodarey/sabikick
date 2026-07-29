import { Column, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * The cross-league (EPL + LaLiga) footballer pool. Position/price are the
 * server's source of truth — squads reference players by id, and the server
 * resolves position + price from here (clients never assert them).
 */
@Entity('players')
@Index(['league'])
@Index(['position'])
export class Player {
  /** Provider player id. */
  @PrimaryColumn()
  id: string;

  @Column()
  name: string;

  /** GK | DEF | MID | FWD */
  @Column()
  position: string;

  /** Virtual budget units (not money). */
  @Column('double precision')
  price: number;

  /** EPL | LALIGA */
  @Column()
  league: string;

  @Column()
  team: string;

  @Column({ default: true })
  active: boolean;

  @UpdateDateColumn()
  updatedAt: Date;
}
