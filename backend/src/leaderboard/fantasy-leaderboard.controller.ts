import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { IsIn, IsInt, Min } from 'class-validator';
import { FantasyLeaderboardService, type Period } from './fantasy-leaderboard.service';

class SettleLeaderboardDto {
  @IsIn(['month', 'season'])
  period!: Period;

  @IsInt()
  @Min(1)
  poolId!: number;
}

@Controller('leaderboard')
export class FantasyLeaderboardController {
  constructor(private readonly board: FantasyLeaderboardService) {}

  /** Public: the competitive fantasy leaderboard for a period (month|season). */
  @Get('fantasy')
  fantasy(@Query('period') period?: string) {
    const p: Period = period === 'season' ? 'season' : 'month';
    return this.board.getBoard(p);
  }

  /** Admin: pay top finishers in cUSD by settling a funded pool to the board. */
  @Post('fantasy/settle')
  settle(@Body() dto: SettleLeaderboardDto, @Headers('x-settle-key') key?: string) {
    const expected = process.env.SETTLE_ADMIN_KEY;
    if (!expected || key !== expected) {
      throw new UnauthorizedException('Invalid or missing settle key.');
    }
    return this.board.settle(dto.period, dto.poolId);
  }
}
