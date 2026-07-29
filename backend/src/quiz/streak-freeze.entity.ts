import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * One applied streak-freeze — a single UTC day a player shielded so their
 * show-up streak bridged the gap. One row per (address, day); a day can only be
 * frozen once. Off-chain: this protects the SabiKick show-up streak (and its
 * ladders / Season Pass XP). Protecting the on-chain contract streak needs the
 * separate voucher contract work (roadmap P3.2).
 */
@Entity('streak_freezes')
@Index(['address'])
export class StreakFreeze {
  @PrimaryColumn()
  address: string;

  @PrimaryColumn('int')
  day: number;

  @CreateDateColumn()
  createdAt: Date;
}
