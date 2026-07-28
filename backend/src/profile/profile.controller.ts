import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ProfileService } from './profile.service';
import { QuizService } from '../quiz/quiz.service';
import { SetUsernameDto, UsernameChallengeDto } from './dto/set-username.dto';

@Controller()
export class ProfileController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly quiz: QuizService,
  ) {}

  /** Full dashboard payload for one wallet: username + off-chain quiz stats.
   *  (On-chain streak stats are read directly from the contract by the client.) */
  @Get('profile/:address')
  async profile(@Param('address') address: string) {
    const [p, quizPoints, daysPlayed] = await Promise.all([
      this.profiles.get(address),
      this.quiz.getPoints(address),
      this.quiz.getDaysPlayed(address),
    ]);
    return { ...p, quizPoints, daysPlayed };
  }

  /** Step 1 of setting a username: get a one-time nonce + message to sign. */
  @Post('profile/username/challenge')
  challenge(@Body() dto: UsernameChallengeDto) {
    return this.profiles.issueChallenge(dto.address, dto.username);
  }

  /** Step 2: set the caller's username, gated by a wallet signature. */
  @Post('profile/username')
  setUsername(@Body() dto: SetUsernameDto) {
    return this.profiles.setUsername(dto.address, dto.username, dto.signature);
  }

  /** Quiz leaderboard: players ranked by cumulative quiz points, with usernames. */
  @Get('leaderboard')
  async leaderboard(@Query('limit') limit = '50') {
    const top = Number(limit) || 50;
    const entries = await this.quiz.leaderboardEntries();
    const ranked = entries.sort((a, b) => b.points - a.points).slice(0, top);
    const names = await this.profiles.getUsernames(ranked.map((e) => e.address));
    return ranked.map((e, i) => ({
      rank: i + 1,
      ...e,
      username: names.get(e.address) ?? null,
    }));
  }
}
