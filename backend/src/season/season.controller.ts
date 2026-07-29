import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { SeasonService } from './season.service';
import { CreateSeasonDto } from './dto/season.dto';
import { PASS_TIERS } from './season-pass';

@Controller('season')
export class SeasonController {
  constructor(private readonly season: SeasonService) {}

  /** Public: the active season window (or null if the admin hasn't set one). */
  @Get('active')
  async active() {
    const s = await this.season.getActiveSeason();
    return s
      ? { id: s.id, name: s.name, startsAt: s.startsAt.getTime(), endsAt: s.endsAt.getTime() }
      : null;
  }

  /** Public: the full tier ladder (static config). */
  @Get('tiers')
  tiers() {
    return PASS_TIERS;
  }

  /** Public: a wallet's Season Pass progress (XP, tier, unlocked rewards). */
  @Get('progress/:address')
  progress(@Param('address') address: string) {
    return this.season.getProgress(address);
  }

  /** Admin: set the active season window. */
  @Post()
  create(@Body() dto: CreateSeasonDto, @Headers('x-admin-key') key?: string) {
    this.assertAdmin(key);
    return this.season.createSeason(dto.name, dto.startsAt, dto.endsAt);
  }

  private assertAdmin(key?: string): void {
    const expected = process.env.FANTASY_ADMIN_KEY;
    if (!expected || key !== expected) {
      throw new UnauthorizedException('Invalid or missing admin key.');
    }
  }
}
