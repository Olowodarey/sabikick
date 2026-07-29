import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SeasonController } from './season.controller';
import { SeasonService } from './season.service';
import { Season } from './entities/season.entity';
import { QuizSubmission } from '../quiz/quiz-submission.entity';
import { FantasyEntry } from '../fantasy/entities/fantasy-entry.entity';
import { RivalChallenge } from '../rivals/entities/rival-challenge.entity';

/** Season Pass — a progression track over the admin-set season window. Reads
 *  existing activity (quiz / fantasy / Rivals) to derive XP; no XP ledger. */
@Module({
  imports: [
    TypeOrmModule.forFeature([Season, QuizSubmission, FantasyEntry, RivalChallenge]),
  ],
  controllers: [SeasonController],
  providers: [SeasonService],
  exports: [SeasonService],
})
export class SeasonModule {}
