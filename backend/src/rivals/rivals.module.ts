import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RivalsController } from './rivals.controller';
import { RivalsService } from './rivals.service';
import { RivalChallenge } from './entities/rival-challenge.entity';
import { Profile } from '../profile/profile.entity';
import { FantasyModule } from '../fantasy/fantasy.module';

/** 1v1 head-to-head challenges. Reuses the fantasy engine (FantasyService) +
 *  store to settle outcomes from existing squads — no separate scorekeeping. */
@Module({
  imports: [
    TypeOrmModule.forFeature([RivalChallenge, Profile]),
    FantasyModule,
  ],
  controllers: [RivalsController],
  providers: [RivalsService],
})
export class RivalsModule {}
