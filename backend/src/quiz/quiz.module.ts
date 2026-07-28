import { Module } from '@nestjs/common';
import { QuizController } from './quiz.controller';
import { QuizService } from './quiz.service';
import { StreakSignerService } from './streak-signer.service';

@Module({
  controllers: [QuizController],
  providers: [QuizService, StreakSignerService],
  exports: [QuizService],
})
export class QuizModule {}
