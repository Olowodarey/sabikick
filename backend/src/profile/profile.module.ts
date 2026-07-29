import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import { Profile } from './profile.entity';
import { QuizModule } from '../quiz/quiz.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Profile]),
    QuizModule, // reuse QuizService for points / leaderboard
  ],
  controllers: [ProfileController],
  providers: [ProfileService],
})
export class ProfileModule {}
