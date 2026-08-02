import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FantasyController } from './fantasy.controller';
import { FantasyService } from './fantasy.service';
import { FantasyStoreService } from './fantasy-store.service';
import { SquadSubmissionService } from './squad-submission.service';
import { TransferService } from './transfer.service';
import { BoostService } from './boost.service';
import { GameweekClockService } from './gameweek-clock.service';
import { GameweekService } from './gameweek.service';
import { StreakChainService } from './streak-chain.service';
import { Player } from './entities/player.entity';
import { FantasyEntry } from './entities/fantasy-entry.entity';
import { FantasyDeadline } from './entities/fantasy-deadline.entity';
import { PlayerGameweekResult } from './entities/player-gameweek-result.entity';
import { SeasonSquad } from './entities/season-squad.entity';
import { BoostConfig } from './entities/boost-config.entity';
import { BoostGrant } from './entities/boost-grant.entity';
import { SettlementModule } from '../settlement/settlement.module';
import { SeasonModule } from '../season/season.module';

/** Fantasy engine + squad persistence/endpoints + the gameweek settle flow
 *  (getField → scoreGameweek → settle). Imports SettlementModule to reuse its
 *  SettlementService (no cycle: settlement never imports fantasy). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Player,
      FantasyEntry,
      FantasyDeadline,
      PlayerGameweekResult,
      SeasonSquad,
      BoostConfig,
      BoostGrant,
    ]),
    SettlementModule,
    SeasonModule,
  ],
  controllers: [FantasyController],
  providers: [
    FantasyService,
    FantasyStoreService,
    SquadSubmissionService,
    TransferService,
    BoostService,
    GameweekClockService,
    GameweekService,
    StreakChainService,
  ],
  exports: [FantasyService, FantasyStoreService],
})
export class FantasyModule {}
