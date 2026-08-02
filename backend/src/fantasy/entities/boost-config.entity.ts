import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Singleton config controlling whether the PAID budget-boost is on sale — an
 * admin-run "drop": managers can only buy while the sale is open (and inside the
 * optional window). Free voucher rewards are NOT gated by this. There is always
 * exactly one row (`id = 'default'`).
 */
@Entity('fantasy_boost_config')
export class BoostConfig {
  @PrimaryColumn()
  id: string; // always 'default'

  /** Master on/off switch for buying budget boost. */
  @Column({ default: false })
  saleOpen: boolean;

  /** Optional window start — before this the sale reads closed even if `saleOpen`. */
  @Column({ type: 'timestamptz', nullable: true })
  opensAt: Date | null;

  /** Optional window end — after this the sale reads closed. */
  @Column({ type: 'timestamptz', nullable: true })
  closesAt: Date | null;

  /** Admin message shown to managers (e.g. "🔥 +5% boost is live today only!"). */
  @Column({ type: 'text', nullable: true })
  note: string | null;

  @UpdateDateColumn()
  updatedAt: Date;
}
