import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FantasyController } from './fantasy.controller';
import { FantasyService } from './fantasy.service';
import { FantasyStoreService } from './fantasy-store.service';
import { SquadSubmissionService } from './squad-submission.service';
import { GameweekService } from './gameweek.service';
import { StreakChainService } from './streak-chain.service';
import { Player } from './entities/player.entity';
import { FantasyEntry } from './entities/fantasy-entry.entity';
import { FantasyDeadline } from './entities/fantasy-deadline.entity';
import { PlayerGameweekResult } from './entities/player-gameweek-result.entity';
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
    ]),
    SettlementModule,
    SeasonModule,
  ],
  controllers: [FantasyController],
  providers: [
    FantasyService,
    FantasyStoreService,
    SquadSubmissionService,
    GameweekService,
    StreakChainService,
  ],
  exports: [FantasyService, FantasyStoreService],
})
export class FantasyModule {}
