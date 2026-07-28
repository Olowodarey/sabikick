import { Module } from '@nestjs/common';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import { QuizModule } from '../quiz/quiz.module';

@Module({
  imports: [QuizModule], // reuse QuizService for points / leaderboard
  controllers: [ProfileController],
  providers: [ProfileService],
})
export class ProfileModule {}
