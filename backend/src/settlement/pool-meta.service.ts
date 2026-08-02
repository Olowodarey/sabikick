import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PoolMeta } from './entities/pool-meta.entity';

export interface PoolMetaView {
  poolId: number;
  format: string;
  gameweek: number;
}

/** Stores which fantasy format + gameweek each on-chain pool is for. */
@Injectable()
export class PoolMetaService {
  constructor(
    @InjectRepository(PoolMeta)
    private readonly repo: Repository<PoolMeta>,
  ) {}

  async set(poolId: number, format: string, gameweek: number): Promise<PoolMetaView> {
    await this.repo.upsert({ poolId, format, gameweek }, ['poolId']);
    return { poolId, format, gameweek };
  }

  async get(poolId: number): Promise<PoolMetaView | null> {
    const row = await this.repo.findOne({ where: { poolId } });
    return row ? { poolId: row.poolId, format: row.format, gameweek: row.gameweek } : null;
  }

  async list(): Promise<PoolMetaView[]> {
    const rows = await this.repo.find({ order: { poolId: 'DESC' } });
    return rows.map((r) => ({ poolId: r.poolId, format: r.format, gameweek: r.gameweek }));
  }
}
