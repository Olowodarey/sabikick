import { Module } from '@nestjs/common';
import { SettlementController } from './settlement.controller';
import { SettlementService } from './settlement.service';
import { TournamentChainService } from './tournament-chain.service';

@Module({
  controllers: [SettlementController],
  providers: [SettlementService, TournamentChainService],
  exports: [SettlementService],
})
export class SettlementModule {}
