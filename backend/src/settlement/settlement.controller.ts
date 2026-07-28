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
import { SettlementService } from './settlement.service';
import { SettleDto } from './dto/settle.dto';

@Controller('tournaments')
export class SettlementController {
  constructor(private readonly settlement: SettlementService) {}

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
