import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { RivalsService } from './rivals.service';
import {
  CreateRivalChallengeDto,
  CreateRivalDto,
  RivalRespondChallengeDto,
  RivalRespondDto,
} from './dto/rivals.dto';
import type { FormatId } from '../fantasy/types';

@Controller('rivals')
export class RivalsController {
  constructor(private readonly rivals: RivalsService) {}

  // --- create (challenger, signature-gated) --------------------------

  @Post('challenge/create')
  challengeCreate(@Body() dto: CreateRivalChallengeDto) {
    return this.rivals.challengeCreate(
      dto.challenger,
      dto.opponent,
      dto.gameweek,
      dto.format as FormatId,
    );
  }

  @Post()
  create(@Body() dto: CreateRivalDto) {
    return this.rivals.create(
      dto.challenger,
      dto.opponent,
      dto.gameweek,
      dto.format as FormatId,
      dto.signature,
      dto.parentId,
    );
  }

  // --- reads ---------------------------------------------------------

  @Get()
  list(@Query('address') address: string) {
    return this.rivals.list(address);
  }

  // --- accept (opponent, signature-gated) ----------------------------

  @Post(':id/challenge/accept')
  challengeAccept(@Param('id') id: string, @Body() dto: RivalRespondChallengeDto) {
    return this.rivals.challengeRespond(id, dto.address, 'accept');
  }

  @Post(':id/accept')
  accept(@Param('id') id: string, @Body() dto: RivalRespondDto) {
    return this.rivals.accept(id, dto.address, dto.signature);
  }

  // --- decline (opponent, signature-gated) ---------------------------

  @Post(':id/challenge/decline')
  challengeDecline(@Param('id') id: string, @Body() dto: RivalRespondChallengeDto) {
    return this.rivals.challengeRespond(id, dto.address, 'decline');
  }

  @Post(':id/decline')
  decline(@Param('id') id: string, @Body() dto: RivalRespondDto) {
    return this.rivals.decline(id, dto.address, dto.signature);
  }

  // --- cancel (challenger, signature-gated) --------------------------

  @Post(':id/challenge/cancel')
  challengeCancel(@Param('id') id: string, @Body() dto: RivalRespondChallengeDto) {
    return this.rivals.challengeRespond(id, dto.address, 'cancel');
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: RivalRespondDto) {
    return this.rivals.cancel(id, dto.address, dto.signature);
  }
}
