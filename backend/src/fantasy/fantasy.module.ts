import { Module } from '@nestjs/common';
import { FantasyService } from './fantasy.service';

/** Pure fantasy scoring engine. No controllers yet — squad persistence,
 *  transfer windows, and endpoints are the next Phase-2 step; this exposes the
 *  engine for the settlement service and future fantasy module to consume. */
@Module({
  providers: [FantasyService],
  exports: [FantasyService],
})
export class FantasyModule {}
