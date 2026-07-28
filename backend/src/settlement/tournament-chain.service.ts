import { Injectable, Logger } from '@nestjs/common';
import {
  createPublicClient,
  createWalletClient,
  http,
  type Hex,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { PoolStatus, TOURNAMENT_ABI } from './tournament.abi';

/** On-chain view of a pool, decoded to the fields settlement needs. */
export interface OnChainPool {
  entryFee: bigint;
  entryTotal: bigint;
  sponsorTotal: bigint;
  rakeBps: number;
  entrantCount: number;
  lockTime: number;
  status: PoolStatus;
}

/**
 * Reads pools from TournamentPool and posts finalize() as the oracle. Config is
 * env-driven (like the streak signer). If `TOURNAMENT_ADDRESS` / `ORACLE_KEY`
 * are unset the service still constructs — reads/writes then fail loudly — so
 * the backend boots fine before the contract is deployed.
 */
@Injectable()
export class TournamentChainService {
  private readonly logger = new Logger(TournamentChainService.name);
  private readonly publicClient: PublicClient;
  private readonly walletClient?: WalletClient;
  private readonly account?: ReturnType<typeof privateKeyToAccount>;
  private readonly address?: Hex;
  private readonly chainId: number;

  constructor() {
    const rpc =
      process.env.RPC_URL ?? 'https://forno.celo-sepolia.celo-testnet.org';
    this.chainId = Number(process.env.CHAIN_ID ?? 11142220);
    this.address = process.env.TOURNAMENT_ADDRESS as Hex | undefined;

    this.publicClient = createPublicClient({ transport: http(rpc) });

    const key = process.env.ORACLE_KEY as Hex | undefined;
    if (key && /^0x[0-9a-fA-F]{64}$/.test(key)) {
      this.account = privateKeyToAccount(key);
      this.walletClient = createWalletClient({
        account: this.account,
        transport: http(rpc),
      });
      this.logger.log(`Tournament oracle ready: ${this.account.address}`);
    } else {
      this.logger.warn(
        'ORACLE_KEY not set — finalize() cannot be posted on-chain.',
      );
    }
    if (!this.address) {
      this.logger.warn(
        'TOURNAMENT_ADDRESS not set — pool reads/settlement are disabled.',
      );
    }
  }

  get configured(): boolean {
    return !!this.address;
  }

  get canFinalize(): boolean {
    return !!this.address && !!this.walletClient;
  }

  async readPool(poolId: number): Promise<OnChainPool> {
    const p = await this.publicClient.readContract({
      address: this.requireAddress(),
      abi: TOURNAMENT_ABI,
      functionName: 'getPool',
      args: [BigInt(poolId)],
    });
    return {
      entryFee: p.entryFee,
      entryTotal: p.entryTotal,
      sponsorTotal: p.sponsorTotal,
      rakeBps: Number(p.rakeBps),
      entrantCount: Number(p.entrantCount),
      lockTime: Number(p.lockTime),
      status: Number(p.status) as PoolStatus,
    };
  }

  /** Net prize pool, computed identically to the contract's finalize(). */
  prizePoolOf(pool: OnChainPool): bigint {
    const rake = (pool.entryTotal * BigInt(pool.rakeBps)) / 10_000n;
    return pool.entryTotal - rake + pool.sponsorTotal;
  }

  /** Post the winners' root on-chain. Returns the tx hash. */
  async finalize(poolId: number, merkleRoot: Hex): Promise<Hex> {
    if (!this.walletClient || !this.account) {
      throw new Error('Oracle key not configured; cannot finalize.');
    }
    return this.walletClient.writeContract({
      chain: null,
      account: this.account,
      address: this.requireAddress(),
      abi: TOURNAMENT_ABI,
      functionName: 'finalize',
      args: [BigInt(poolId), merkleRoot],
    });
  }

  private requireAddress(): Hex {
    if (!this.address) throw new Error('TOURNAMENT_ADDRESS not configured.');
    return this.address;
  }
}
