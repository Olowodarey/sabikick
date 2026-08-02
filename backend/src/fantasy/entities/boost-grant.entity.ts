import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/**
 * A backend-signed FREE budget-boost voucher granted to a manager (a streak
 * reward, or an admin campaign). The manager redeems it on-chain via
 * `redeemBudgetBoost(nonce, deadline, signature)` for one +5% step (capped at
 * +15% by the contract). Whether it's been spent is read authoritatively on-chain
 * (`budgetVoucherSpent`), so this row is just the issued voucher.
 */
@Entity('fantasy_boost_grants')
@Unique(['address', 'nonce'])
@Index(['address'])
export class BoostGrant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Wallet address, lowercased. */
  @Column()
  address: string;

  /** Unique per-user voucher nonce (uint256 as decimal string). */
  @Column()
  nonce: string;

  /** Unix seconds after which the voucher is void (uint256 as decimal string). */
  @Column('bigint')
  deadline: string;

  /** EIP-712 signature over (user, nonce, deadline) by the quiz signer. */
  @Column('text')
  signature: string;

  /** Why it was granted (e.g. "7-day streak reward"), shown to the manager. */
  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
