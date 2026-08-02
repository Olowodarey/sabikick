import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { IsIn, IsInt, Min } from 'class-validator';
import { SettlementService } from './settlement.service';
import { PoolMetaService } from './pool-meta.service';
import { SettleDto } from './dto/settle.dto';

class PoolMetaDto {
  @IsIn(['FIVE_ASIDE', 'CLASSIC'])
  format!: string;

  @IsInt()
  @Min(1)
  gameweek!: number;
}

@Controller('tournaments')
export class SettlementController {
  constructor(
    private readonly settlement: SettlementService,
    private readonly poolMeta: PoolMetaService,
  ) {}

  // --- Pool format registry ------------------------------------------

  /** Public: which format + gameweek each pool is for (so the join UI requires
   *  the matching squad — no bringing a 5-Aside team to a Classic pool). */
  @Get('meta')
  listMeta() {
    return this.poolMeta.list();
  }

  /** Admin: tag a pool with its format + gameweek (call right after createPool). */
  @Post(':poolId/meta')
  setMeta(
    @Param('poolId', ParseIntPipe) poolId: number,
    @Body() dto: PoolMetaDto,
    @Headers('x-admin-key') key?: string,
  ) {
    const expected = process.env.FANTASY_ADMIN_KEY;
    if (!expected || key !== expected) {
      throw new UnauthorizedException('Invalid or missing admin key.');
    }
    return this.poolMeta.set(poolId, dto.format, dto.gameweek);
  }

  /** Settle a pool: compute the split, persist proofs, post finalize().
   *  Admin/oracle-triggered — guarded by the SETTLE_ADMIN_KEY shared secret. */
  @Post(':poolId/settle')
  settle(
    @Param('poolId', ParseIntPipe) poolId: number,
    @Body() dto: SettleDto,
    @Headers('x-settle-key') key?: string,
  ) {
    this.assertAdmin(key);
    return this.settlement.settle(poolId, dto.ranked);
  }

  /** The posted distribution summary (root, prize pool, counts, tx). */
  @Get(':poolId/distribution')
  distribution(@Param('poolId', ParseIntPipe) poolId: number) {
    return this.settlement.getDistribution(poolId);
  }

  /** A winner's claim payload (index, amount, proof) to pass to claim(). */
  @Get(':poolId/claim/:address')
  claim(
    @Param('poolId', ParseIntPipe) poolId: number,
    @Param('address') address: string,
  ) {
    return this.settlement.getClaim(poolId, address);
  }

  private assertAdmin(key?: string): void {
    const expected = process.env.SETTLE_ADMIN_KEY;
    // Fail closed: if no secret is configured, refuse rather than run open.
    if (!expected || key !== expected) {
      throw new UnauthorizedException('Invalid or missing settle key.');
    }
  }
}
