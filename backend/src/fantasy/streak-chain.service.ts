import { Injectable, Logger } from '@nestjs/common';
import { createPublicClient, http, type Hex, type PublicClient } from 'viem';

/** The on-chain reads the fantasy layer needs: V3 budget boost + V5 Triple
 *  Captain credits. */
const STREAK_ABI = [
  {
    type: 'function',
    name: 'budgetBoostBps',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'tripleCaptainCredits',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'emergencyUsedThisGameweek',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'users',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [
      { name: 'currentStreak', type: 'uint256' },
      { name: 'lastCheckInDay', type: 'uint256' },
      { name: 'longestStreak', type: 'uint256' },
      { name: 'vouchers', type: 'uint256' },
      { name: 'shields', type: 'uint256' },
      { name: 'forfeitedDays', type: 'uint256' },
      { name: 'lastForfeitDay', type: 'uint256' },
    ],
  },
  {
    type: 'function',
    name: 'budgetVoucherSpent',
    stateMutability: 'view',
    inputs: [
      { name: 'user', type: 'address' },
      { name: 'nonce', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const;

/**
 * Reads a manager's on-chain squad-budget boost (StreakAndQuizV3). Returns 0
 * (base budget only) if the contract isn't configured or the read fails, so the
 * fantasy app degrades gracefully.
 */
@Injectable()
export class StreakChainService {
  private readonly logger = new Logger(StreakChainService.name);
  private readonly client: PublicClient;
  private readonly address?: Hex;

  constructor() {
    const rpc =
      process.env.RPC_URL ?? 'https://forno.celo-sepolia.celo-testnet.org';
    this.address = process.env.STREAK_ADDRESS as Hex | undefined;
    this.client = createPublicClient({ transport: http(rpc) });
    if (!this.address) {
      this.logger.warn(
        'STREAK_ADDRESS not set — budget boost disabled (base budget only).',
      );
    }
  }

  /** Boost in basis points (0..1500). 0 when unavailable. */
  async budgetBoostBps(user: string): Promise<number> {
    if (!this.address) return 0;
    try {
      const bps = await this.client.readContract({
        address: this.address,
        abi: STREAK_ABI,
        functionName: 'budgetBoostBps',
        args: [user as Hex],
      });
      return Number(bps);
    } catch (e) {
      this.logger.warn(
        `budgetBoostBps read failed: ${e instanceof Error ? e.message : String(e)}`,
      );
      return 0;
    }
  }

  /**
   * A manager's season-scoped Triple Captain credits (0..2), from V5. Returns
   * `null` when the read fails — which includes the contract not yet being on
   * V5 — so callers can fall back to the legacy once-per-season chip rule until
   * the upgrade is deployed (fail-open to old behavior, not fail-closed).
   */
  async tripleCaptainCredits(user: string): Promise<number | null> {
    if (!this.address) return null;
    try {
      const credits = await this.client.readContract({
        address: this.address,
        abi: STREAK_ABI,
        functionName: 'tripleCaptainCredits',
        args: [user as Hex],
      });
      return Number(credits);
    } catch {
      // Not on V5 yet (or RPC hiccup) — signal "unknown" so the caller keeps the
      // pre-V5 once-per-season behavior instead of blocking all Triple Captains.
      return null;
    }
  }

  /**
   * Emergency (paid) transfers a manager has used in the CURRENT on-chain
   * gameweek — the ceiling for how many extra fantasy transfers they've paid for
   * this week. Returns `null` when the chain isn't configured or the read fails,
   * so callers can degrade gracefully (allow up to the format cap unverified in
   * dev) instead of hard-blocking.
   */
  async emergencyUsedThisGameweek(user: string): Promise<number | null> {
    if (!this.address) return null;
    try {
      const used = await this.client.readContract({
        address: this.address,
        abi: STREAK_ABI,
        functionName: 'emergencyUsedThisGameweek',
        args: [user as Hex],
      });
      return Number(used);
    } catch {
      return null;
    }
  }

  /** A manager's on-chain streak `{ current, longest }`. Returns null when the
   *  chain isn't configured or the read fails. */
  async userStreak(
    user: string,
  ): Promise<{ current: number; longest: number } | null> {
    if (!this.address) return null;
    try {
      const u = await this.client.readContract({
        address: this.address,
        abi: STREAK_ABI,
        functionName: 'users',
        args: [user as Hex],
      });
      return { current: Number(u[0]), longest: Number(u[2]) };
    } catch {
      return null;
    }
  }

  /** Whether a budget-boost voucher `nonce` has already been redeemed by `user`.
   *  Returns false when the chain isn't reachable (so unredeemed grants still
   *  show — the on-chain redeem is the real guard against double-spend). */
  async budgetVoucherSpent(user: string, nonce: string): Promise<boolean> {
    if (!this.address) return false;
    try {
      return await this.client.readContract({
        address: this.address,
        abi: STREAK_ABI,
        functionName: 'budgetVoucherSpent',
        args: [user as Hex, BigInt(nonce)],
      });
    } catch {
      return false;
    }
  }
}
