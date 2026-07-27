import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { QuizService } from './quiz.service';
import { SubmitQuizDto } from './dto/submit-quiz.dto';

@Controller('quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  /** Today's 5 questions (no answers). If `address` is passed, also reports
   *  whether that wallet already submitted today. */
  @Get('today')
  today(@Query('address') address?: string) {
    const daily = this.quiz.getTodayQuiz();
    const submitted = address ? this.quiz.hasSubmittedToday(address) : false;
    return {
      ...daily,
      alreadySubmitted: submitted,
      result: address ? (this.quiz.getTodayResult(address) ?? null) : null,
    };
  }

  /** Submit answers for grading (off-chain). The on-chain streak stamp
   *  (`submitDailyQuiz`) is sent separately by the client after this returns. */
  @Post('submit')
  submit(@Body() dto: SubmitQuizDto) {
    return this.quiz.grade(dto);
  }
}
