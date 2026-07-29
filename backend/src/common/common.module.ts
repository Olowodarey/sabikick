import { Global, Module } from '@nestjs/common';
import { WalletAuthService } from './wallet-auth.service';

/** Global so any feature can inject shared cross-cutting services. */
@Global()
@Module({
  providers: [WalletAuthService],
  exports: [WalletAuthService],
})
export class CommonModule {}
