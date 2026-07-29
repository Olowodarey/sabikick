import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { RoomsService } from './rooms.service';
import {
  CreateChallengeDto,
  CreateRoomDto,
  InviteChallengeDto,
  InviteDto,
  RespondChallengeDto,
  RespondDto,
} from './dto/rooms.dto';
import type { FormatId } from '../fantasy/types';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  // --- create (signature-gated) --------------------------------------

  @Post('challenge/create')
  challengeCreate(@Body() dto: CreateChallengeDto) {
    return this.rooms.challengeCreate(dto.ownerAddress, dto.name, dto.format as FormatId);
  }

  @Post()
  create(@Body() dto: CreateRoomDto) {
    return this.rooms.create(dto.name, dto.format as FormatId, dto.ownerAddress, dto.signature);
  }

  // --- reads ---------------------------------------------------------

  @Get()
  list(@Query('address') address: string) {
    return this.rooms.listForUser(address);
  }

  @Get('my-invites')
  myInvites(@Query('address') address: string) {
    return this.rooms.pendingInvites(address);
  }

  @Get(':code')
  get(@Param('code') code: string, @Query('address') address?: string) {
    return this.rooms.view(code.toUpperCase(), address);
  }

  @Get(':code/invites')
  invites(@Param('code') code: string, @Query('address') address: string) {
    return this.rooms.roomInvites(code.toUpperCase(), address);
  }

  @Get(':code/leaderboard')
  leaderboard(
    @Param('code') code: string,
    @Query('address') address: string,
    @Query('gameweek') gameweek = '1',
  ) {
    return this.rooms.leaderboard(code.toUpperCase(), Number(gameweek) || 1, address);
  }

  // --- invite (owner, signature-gated) -------------------------------

  @Post(':code/challenge/invite')
  challengeInvite(@Param('code') code: string, @Body() dto: InviteChallengeDto) {
    return this.rooms.challengeInvite(code.toUpperCase(), dto.ownerAddress, dto.inviteeAddress);
  }

  @Post(':code/invite')
  invite(@Param('code') code: string, @Body() dto: InviteDto) {
    return this.rooms.invite(code.toUpperCase(), dto.ownerAddress, dto.inviteeAddress, dto.signature);
  }

  // --- accept / reject (invitee, signature-gated) --------------------

  @Post(':code/challenge/accept')
  challengeAccept(@Param('code') code: string, @Body() dto: RespondChallengeDto) {
    return this.rooms.challengeAccept(code.toUpperCase(), dto.address);
  }

  @Post(':code/accept')
  accept(@Param('code') code: string, @Body() dto: RespondDto) {
    return this.rooms.accept(code.toUpperCase(), dto.address, dto.signature);
  }

  @Post(':code/challenge/reject')
  challengeReject(@Param('code') code: string, @Body() dto: RespondChallengeDto) {
    return this.rooms.challengeReject(code.toUpperCase(), dto.address);
  }

  @Post(':code/reject')
  reject(@Param('code') code: string, @Body() dto: RespondDto) {
    return this.rooms.reject(code.toUpperCase(), dto.address, dto.signature);
  }
}
