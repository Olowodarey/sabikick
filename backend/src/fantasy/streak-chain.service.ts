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
}
