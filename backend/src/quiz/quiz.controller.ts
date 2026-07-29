import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import { IsEthereumAddress } from 'class-validator';
import { QuizService } from './quiz.service';
import { SubmitQuizDto } from './dto/submit-quiz.dto';

class AddressDto {
  @IsEthereumAddress()
  address!: string;
}

@Controller('quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  /** The two daily-reward tracks (show-up streak + win streak) for a wallet. */
  @Get('streaks/:address')
  streaks(@Param('address') address: string) {
    return this.quiz.getStreaks(address);
  }

  /** Spend a freeze token to shield the missed day threatening the show-up
   *  streak. Returns the refreshed streaks. */
  @Post('freeze')
  freeze(@Body() dto: AddressDto) {
    return this.quiz.applyFreeze(dto.address);
  }

  /** Issue a signed daily check-in voucher WITHOUT requiring the quiz — for the
   *  Streak page's "Mark today" button. Submit it to submitDailyQuiz on-chain. */
  @Post('checkin')
  async checkin(@Body() dto: AddressDto) {
    const voucher = await this.quiz.signDailyCheckIn(dto.address);
    if (!voucher) {
      throw new ServiceUnavailableException('Check-in signing is not configured.');
    }
    return voucher;
  }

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
