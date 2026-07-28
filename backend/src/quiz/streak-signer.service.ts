import { Injectable, Logger } from '@nestjs/common';
import { privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';

type QuizSignerAccount = ReturnType<typeof privateKeyToAccount>;

/** A signed authorization the user presents to submitDailyQuiz(day,deadline,sig). */
export interface CheckInVoucher {
  day: number;
  deadline: number;
  signature: Hex;
}

/**
 * Signs EIP-712 "CheckIn" vouchers with the quizSigner key. The on-chain
 * StreakAndQuizV2 only stamps a streak when it recovers this signer, so a
 * voucher is issued ONLY after a genuine quiz submission — binding the streak
 * to real participation.
 *
 * The domain must match the contract exactly:
 *   name "SabiKick StreakAndQuiz", version "1", chainId, verifyingContract.
 */
@Injectable()
export class StreakSignerService {
  private readonly logger = new Logger(StreakSignerService.name);
  private readonly account?: QuizSignerAccount;
  private readonly chainId: number;
  private readonly verifyingContract: Hex;
  /** Voucher validity window in seconds. */
  private readonly ttlSeconds = 15 * 60;

  constructor() {
    const key = process.env.QUIZ_SIGNER_KEY as Hex | undefined;
    this.chainId = Number(process.env.CHAIN_ID ?? 11142220);
    this.verifyingContract = (process.env.STREAK_ADDRESS ??
      '0x434C6f647C154e85a842604d9Cdff88Ad19d531E') as Hex;

    if (key && /^0x[0-9a-fA-F]{64}$/.test(key)) {
      this.account = privateKeyToAccount(key);
      this.logger.log(`Quiz signer ready: ${this.account.address}`);
    } else {
      this.logger.warn(
        'QUIZ_SIGNER_KEY not set — check-in vouchers will NOT be issued.',
      );
    }
  }

  get enabled(): boolean {
    return !!this.account;
  }

  get signerAddress(): string | undefined {
    return this.account?.address;
  }

  /** Sign a check-in voucher for `user` on `day` (UTC day index). */
  async signCheckIn(user: Hex, day: number): Promise<CheckInVoucher | null> {
    const account = this.account;
    if (!account) return null;

    const deadline = Math.floor(Date.now() / 1000) + this.ttlSeconds;
    const signature = await account.signTypedData({
      domain: {
        name: 'SabiKick StreakAndQuiz',
        version: '1',
        chainId: this.chainId,
        verifyingContract: this.verifyingContract,
      },
      types: {
        CheckIn: [
          { name: 'user', type: 'address' },
          { name: 'day', type: 'uint256' },
          { name: 'deadline', type: 'uint256' },
        ],
      },
      primaryType: 'CheckIn',
      message: {
        user,
        day: BigInt(day),
        deadline: BigInt(deadline),
      },
    });

    return { day, deadline, signature };
  }
}
