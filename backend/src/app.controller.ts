import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  /** Public runtime config the frontend needs. `adminAddress` is the single
   *  source of truth for who sees the admin UI — set via the backend env, not
   *  duplicated in the frontend. It's a public wallet address, not a secret;
   *  real authority stays on-chain (`owner`) and behind the admin API key. */
  @Get('config')
  getConfig(): { adminAddress: string } {
    return { adminAddress: (process.env.ADMIN_ADDRESS ?? '').toLowerCase() };
  }
}
