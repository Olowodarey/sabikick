import { Injectable, Logger } from '@nestjs/common';
import { createPublicClient, http, type Hex, type PublicClient } from 'viem';

/** Just the V3 budget-boost read the fantasy budget needs. */
const STREAK_ABI = [
  {
    type: 'function',
    name: 'budgetBoostBps',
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
}
