import {
  Body,
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { IsInt, Min } from 'class-validator';
import { FootballSyncService } from './football-sync.service';

class SyncGameweekDto {
  @IsInt()
  @Min(1)
  gameweek!: number;
}

/** Admin-triggered football-data sync (reuses the fantasy admin key). */
@Controller('football')
export class FootballController {
  constructor(private readonly sync: FootballSyncService) {}

  /** Pull the player catalog from the configured source. */
  @Post('sync/players')
  syncPlayers(@Headers('x-admin-key') key?: string) {
    this.assertAdmin(key);
    return this.sync.syncPlayers();
  }

  /** Pull one gameweek's results from the configured source. */
  @Post('sync/gameweek')
  syncGameweek(@Body() dto: SyncGameweekDto, @Headers('x-admin-key') key?: string) {
    this.assertAdmin(key);
    return this.sync.syncGameweek(dto.gameweek);
  }

  private assertAdmin(key?: string): void {
    const expected = process.env.FANTASY_ADMIN_KEY;
    if (!expected || key !== expected) {
      throw new UnauthorizedException('Invalid or missing admin key.');
    }
  }
}
