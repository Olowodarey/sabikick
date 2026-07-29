import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QuizController } from './quiz.controller';
import { QuizService } from './quiz.service';
import { StreakSignerService } from './streak-signer.service';
import { QuizSubmission } from './quiz-submission.entity';

@Module({
  imports: [TypeOrmModule.forFeature([QuizSubmission])],
  controllers: [QuizController],
  providers: [QuizService, StreakSignerService],
  exports: [QuizService],
})
export class QuizModule {}
