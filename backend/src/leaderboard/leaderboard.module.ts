import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FantasyLeaderboardController } from './fantasy-leaderboard.controller';
import { FantasyLeaderboardService } from './fantasy-leaderboard.service';
import { FantasyModule } from '../fantasy/fantasy.module';
import { SeasonModule } from '../season/season.module';
import { SettlementModule } from '../settlement/settlement.module';
import { Profile } from '../profile/profile.entity';

/** Competitive fantasy leaderboards (monthly + season) with cUSD prizes.
 *  Reuses the fantasy scoring engine, the season window, and TournamentPool
 *  settlement — no new contract. */
@Module({
  imports: [
    TypeOrmModule.forFeature([Profile]),
    FantasyModule,
    SeasonModule,
    SettlementModule,
  ],
  controllers: [FantasyLeaderboardController],
  providers: [FantasyLeaderboardService],
})
export class LeaderboardModule {}
