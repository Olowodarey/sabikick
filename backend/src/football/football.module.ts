import { Module } from '@nestjs/common';
import { FootballController } from './football.controller';
import { FootballSyncService } from './football-sync.service';
import { SampleProvider } from './sample.provider';
import { ApiFootballProvider } from './api-football.provider';
import { FplProvider } from './fpl.provider';
import { LiveProvider } from './live.provider';
import { FantasyModule } from '../fantasy/fantasy.module';

/** Football-data feed. Sources (FOOTBALL_PROVIDER): `sample` (no key), `fpl`
 *  (real EPL prices, free), `api` (API-Football), `live` (FPL EPL + API LaLiga). */
@Module({
  imports: [FantasyModule],
  controllers: [FootballController],
  providers: [
    FootballSyncService,
    SampleProvider,
    ApiFootballProvider,
    FplProvider,
    LiveProvider,
  ],
})
export class FootballModule {}
