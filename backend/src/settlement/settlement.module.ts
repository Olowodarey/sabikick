import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettlementController } from './settlement.controller';
import { SettlementService } from './settlement.service';
import { TournamentChainService } from './tournament-chain.service';
import { TournamentDistribution } from './entities/tournament-distribution.entity';
import { TournamentClaim } from './entities/tournament-claim.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([TournamentDistribution, TournamentClaim]),
  ],
  controllers: [SettlementController],
  providers: [SettlementService, TournamentChainService],
  exports: [SettlementService],
})
export class SettlementModule {}
