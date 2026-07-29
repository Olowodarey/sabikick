import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { QuizModule } from './quiz/quiz.module';
import { ProfileModule } from './profile/profile.module';
import { DatabaseModule } from './database/database.module';
import { SettlementModule } from './settlement/settlement.module';
import { FantasyModule } from './fantasy/fantasy.module';
import { CommonModule } from './common/common.module';
import { RoomsModule } from './rooms/rooms.module';
import { RivalsModule } from './rivals/rivals.module';
import { SeasonModule } from './season/season.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { FootballModule } from './football/football.module';

@Module({
  imports: [
    DatabaseModule,
    CommonModule,
    QuizModule,
    ProfileModule,
    SettlementModule,
    FantasyModule,
    RoomsModule,
    RivalsModule,
    SeasonModule,
    LeaderboardModule,
    FootballModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
