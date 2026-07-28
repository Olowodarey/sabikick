import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { QuizService } from './quiz.service';
import { SubmitQuizDto } from './dto/submit-quiz.dto';

@Controller('quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  /** Today's 5 questions (no answers). If `address` is passed, also reports
   *  whether that wallet already submitted today and re-issues a fresh check-in
   *  voucher for a prior eligible submission (so they can still stamp on-chain). */
  @Get('today')
  async today(@Query('address') address?: string) {
    const daily = this.quiz.getTodayQuiz();
    const stored = address ? await this.quiz.getTodayResult(address) : undefined;
    const result = stored
      ? await this.quiz.attachVoucher(
          { ...stored, alreadySubmitted: true },
          address!,
        )
      : null;
    return {
      ...daily,
      alreadySubmitted: !!stored,
      result,
    };
  }

  /** Submit answers for grading (off-chain). Returns a signed check-in voucher
   *  when eligible; the client passes it to submitDailyQuiz(day,deadline,sig). */
  @Post('submit')
  submit(@Body() dto: SubmitQuizDto) {
    return this.quiz.grade(dto);
  }
}
