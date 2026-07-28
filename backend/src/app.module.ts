import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { QuizModule } from './quiz/quiz.module';
import { ProfileModule } from './profile/profile.module';
import { PrismaModule } from './prisma/prisma.module';
import { SettlementModule } from './settlement/settlement.module';

@Module({
  imports: [PrismaModule, QuizModule, ProfileModule, SettlementModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
