import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettlementController } from './settlement.controller';
import { SettlementService } from './settlement.service';
import { PoolMetaService } from './pool-meta.service';
import { TournamentChainService } from './tournament-chain.service';
import { TournamentDistribution } from './entities/tournament-distribution.entity';
import { TournamentClaim } from './entities/tournament-claim.entity';
import { PoolMeta } from './entities/pool-meta.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([TournamentDistribution, TournamentClaim, PoolMeta]),
  ],
  controllers: [SettlementController],
  providers: [SettlementService, PoolMetaService, TournamentChainService],
  exports: [SettlementService, PoolMetaService],
})
export class SettlementModule {}
