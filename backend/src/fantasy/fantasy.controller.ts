import {
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { FantasyStoreService } from './fantasy-store.service';
import { SquadSubmissionService } from './squad-submission.service';
import { GameweekService } from './gameweek.service';
import {
  PlayersUpsertDto,
  RecordResultsDto,
  SetDeadlineDto,
  SettleGameweekDto,
  SquadChallengeDto,
  SquadSubmitDto,
} from './dto/fantasy.dto';
import type { ChipId, FormatId, Position } from './types';

@Controller('fantasy')
export class FantasyController {
  constructor(
    private readonly store: FantasyStoreService,
    private readonly submission: SquadSubmissionService,
    private readonly gameweek: GameweekService,
  ) {}

  // --- Player catalog -------------------------------------------------

  /** Public: browse the cross-league player pool. */
  @Get('players')
  players(
    @Query('league') league?: string,
    @Query('position') position?: string,
  ) {
    return this.store.listPlayers({ league, position });
  }

  /** Admin: upsert players (the data job or a manual seed). */
  @Post('players')
  async upsertPlayers(
    @Body() dto: PlayersUpsertDto,
    @Headers('x-admin-key') key?: string,
  ) {
    this.assertAdmin(key);
    const count = await this.store.upsertPlayers(
      dto.players.map((p) => ({ ...p, position: p.position as Position })),
    );
    return { upserted: count };
  }

  /** Admin: set a gameweek's submission deadline. */
  @Post('deadline')
  async setDeadline(
    @Body() dto: SetDeadlineDto,
    @Headers('x-admin-key') key?: string,
  ) {
    this.assertAdmin(key);
    const date = new Date(dto.deadline);
    if (Number.isNaN(date.getTime())) {
      throw new NotFoundException('Invalid deadline datetime.');
    }
    await this.store.setDeadline(dto.gameweek, date);
    return { gameweek: dto.gameweek, deadline: date.toISOString() };
  }

  // --- Squad submission (wallet-signature gated) ----------------------

  /** Step 1: get the message to sign for this squad. */
  @Post('entries/challenge')
  challenge(@Body() dto: SquadChallengeDto) {
    return this.submission.challenge({
      ...dto,
      format: dto.format as FormatId,
      chip: dto.chip as ChipId | undefined,
    });
  }

  /** Step 2: submit the signed squad. Upserts the entry for (user, gw, format). */
  @Post('entries')
  async submit(@Body() dto: SquadSubmitDto) {
    const squad = await this.submission.submit(
      {
        ...dto,
        format: dto.format as FormatId,
        chip: dto.chip as ChipId | undefined,
      },
      dto.signature,
    );
    return { ok: true, squad };
  }

  // --- Reads ----------------------------------------------------------

  /** A manager's effective budget for a format: base + on-chain boost. */
  @Get('budget/:address/:format')
  budget(
    @Param('address') address: string,
    @Param('format') format: string,
  ) {
    return this.submission.effectiveBudget(address, format as FormatId);
  }

  /** A manager's Triple Captain standing this season (allowance / played / left). */
  @Get('triple-captain/:address')
  tripleCaptain(@Param('address') address: string) {
    return this.submission.tripleCaptainStatus(address);
  }

  /** All of a manager's entries. */
  @Get('entries/:address')
  entries(@Param('address') address: string) {
    return this.store.listEntries(address);
  }

  /** One specific entry (the squad) for (user, gameweek, format). */
  @Get('entries/:address/:gameweek/:format')
  async entry(
    @Param('address') address: string,
    @Param('gameweek', ParseIntPipe) gameweek: number,
    @Param('format') format: string,
  ) {
    const e = await this.store.getEntry(address, gameweek, format as FormatId);
    if (!e) throw new NotFoundException('No squad for that user/gameweek/format.');
    return e;
  }

  // --- Gameweek results, scoring, settlement --------------------------

  /** Admin: record footballers' results for a gameweek (points computed here). */
  @Post('results')
  async recordResults(
    @Body() dto: RecordResultsDto,
    @Headers('x-admin-key') key?: string,
  ) {
    this.assertAdmin(key);
    const count = await this.gameweek.recordResults(dto.gameweek, dto.players);
    return { recorded: count };
  }

  /** Public: scored + graded + ranked field for a gameweek/format. */
  @Get('gameweek/:gameweek/:format/scores')
  async scores(
    @Param('gameweek', ParseIntPipe) gameweek: number,
    @Param('format') format: string,
  ) {
    const scored = await this.gameweek.scoreField(gameweek, format as FormatId);
    return scored.map((s) => ({
      entryId: s.entryId,
      userId: s.userId,
      rawScore: s.rawScore,
      grade: s.grade,
      rank: s.rank,
    }));
  }

  /** Money action: settle a paid pool from this field's ranking. Gated by the
   *  settlement secret since it triggers on-chain finalize(). */
  @Post('gameweek/:gameweek/:format/settle')
  settle(
    @Param('gameweek', ParseIntPipe) gameweek: number,
    @Param('format') format: string,
    @Body() dto: SettleGameweekDto,
    @Headers('x-settle-key') key?: string,
  ) {
    this.assertSettle(key);
    return this.gameweek.settlePool(gameweek, format as FormatId, dto.poolId);
  }

  private assertAdmin(key?: string): void {
    const expected = process.env.FANTASY_ADMIN_KEY;
    if (!expected || key !== expected) {
      throw new UnauthorizedException('Invalid or missing admin key.');
    }
  }

  private assertSettle(key?: string): void {
    const expected = process.env.SETTLE_ADMIN_KEY;
    if (!expected || key !== expected) {
      throw new UnauthorizedException('Invalid or missing settle key.');
    }
  }
}
