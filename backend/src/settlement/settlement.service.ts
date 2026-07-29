import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { Hex } from 'viem';
import { TournamentDistribution } from './entities/tournament-distribution.entity';
import { TournamentClaim } from './entities/tournament-claim.entity';
import { PoolStatus } from './tournament.abi';
import { TournamentChainService } from './tournament-chain.service';
import { computeSplit } from './prize-split';
import { buildDistribution } from './merkle';

export interface SettleResult {
  poolId: number;
  merkleRoot: string;
  prizePool: string;
  winnerCount: number;
  entrantCount: number;
  finalizedTx: string | null;
}

/**
 * Settles a paid/sponsored pool: reads it on-chain, computes the top-heavy
 * split, builds the merkle distribution, persists the claims+proofs, then posts
 * finalize() as the oracle. Persistence happens BEFORE the on-chain call so a
 * failed finalize can be retried without losing (recomputable) proofs.
 */
@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);

  constructor(
    @InjectRepository(TournamentDistribution)
    private readonly distributions: Repository<TournamentDistribution>,
    @InjectRepository(TournamentClaim)
    private readonly claims: Repository<TournamentClaim>,
    private readonly dataSource: DataSource,
    private readonly chain: TournamentChainService,
  ) {}

  async settle(poolId: number, ranked: string[]): Promise<SettleResult> {
    const winners = ranked.map((a) => a.toLowerCase());

    // Retry path: a distribution already exists.
    const existing = await this.distributions.findOne({ where: { poolId } });
    if (existing?.finalizedTx) {
      throw new ConflictException('Pool already finalized.');
    }

    const pool = await this.chain.readPool(poolId);
    if (pool.status !== PoolStatus.Open) {
      throw new ConflictException('Pool is not open for settlement.');
    }
    if (Math.floor(Date.now() / 1000) < pool.lockTime) {
      throw new BadRequestException('Pool entries have not closed yet.');
    }

    let root: Hex;

    if (existing) {
      // Reuse the stored root so a re-settle can't diverge from what winners
      // may already hold proofs for; just retry the on-chain finalize.
      root = existing.merkleRoot as Hex;
    } else {
      const prizePool = this.chain.prizePoolOf(pool);
      const shares = computeSplit({
        prizePool,
        entrantCount: pool.entrantCount,
        entryFee: pool.entryFee,
        ranked: winners,
      });
      if (shares.length === 0) {
        throw new BadRequestException('Nothing to distribute for this pool.');
      }

      const dist = buildDistribution(shares);
      root = dist.root as Hex;

      await this.dataSource.transaction(async (manager) => {
        await manager.insert(TournamentDistribution, {
          poolId,
          merkleRoot: dist.root,
          prizePool: prizePool.toString(),
          entrantCount: pool.entrantCount,
          winnerCount: dist.claims.length,
        });
        await manager.insert(
          TournamentClaim,
          dist.claims.map((c) => ({
            poolId,
            index: c.index,
            address: c.account,
            amount: c.amount,
            proof: JSON.stringify(c.proof),
          })),
        );
      });
    }

    // Post on-chain (best-effort; proofs are already safely persisted).
    let finalizedTx: string | null = null;
    try {
      const tx = await this.chain.finalize(poolId, root);
      finalizedTx = tx;
      await this.distributions.update({ poolId }, { finalizedTx: tx });
    } catch (e) {
      this.logger.error(
        `Distribution for pool ${poolId} persisted (root ${root}) but finalize() failed: ${
          e instanceof Error ? e.message : String(e)
        }. Retry settle to re-post.`,
      );
    }

    const summary = await this.distributions.findOneOrFail({ where: { poolId } });
    return {
      poolId,
      merkleRoot: summary.merkleRoot,
      prizePool: summary.prizePool,
      winnerCount: summary.winnerCount,
      entrantCount: summary.entrantCount,
      finalizedTx,
    };
  }

  /** A winner's claim payload (index, amount, proof) for the on-chain claim(). */
  async getClaim(poolId: number, address: string) {
    const row = await this.claims.findOne({
      where: { poolId, address: address.toLowerCase() },
    });
    if (!row) throw new NotFoundException('No claim for this address in pool.');
    return {
      poolId: row.poolId,
      index: row.index,
      account: row.address,
      amount: row.amount,
      proof: JSON.parse(row.proof) as string[],
    };
  }

  async getDistribution(poolId: number) {
    const d = await this.distributions.findOne({ where: { poolId } });
    if (!d) throw new NotFoundException('No distribution for this pool.');
    return {
      poolId: d.poolId,
      merkleRoot: d.merkleRoot,
      prizePool: d.prizePool,
      entrantCount: d.entrantCount,
      winnerCount: d.winnerCount,
      finalizedTx: d.finalizedTx,
    };
  }
}
