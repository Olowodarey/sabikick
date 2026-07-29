import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Off-chain player profile. Keyed by the lowercased wallet address.
 * `usernameLower` enforces case-insensitive uniqueness while `username`
 * preserves the display casing the player chose.
 */
@Entity('profiles')
export class Profile {
  @PrimaryColumn()
  address: string;

  @Column({ type: 'varchar', nullable: true })
  username: string | null;

  @Column({ type: 'varchar', nullable: true, unique: true })
  usernameLower: string | null;

  /** When the username was first set (null until then). */
  @Column({ type: 'timestamptz', nullable: true })
  joinedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
