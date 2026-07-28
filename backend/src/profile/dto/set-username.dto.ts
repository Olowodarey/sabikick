import { IsEthereumAddress, Matches } from 'class-validator';

/** Step 1: ask the server for a nonce + message to sign for `username`. */
export class UsernameChallengeDto {
  @IsEthereumAddress()
  address!: string;

  @Matches(/^[a-zA-Z0-9_]{3,20}$/, {
    message: 'username must be 3-20 characters: letters, numbers, or underscore',
  })
  username!: string;
}

/** Step 2: submit the signed challenge to actually set the username. */
export class SetUsernameDto {
  @IsEthereumAddress()
  address!: string;

  /** 3-20 chars, letters/numbers/underscore. Shown on the leaderboard. */
  @Matches(/^[a-zA-Z0-9_]{3,20}$/, {
    message: 'username must be 3-20 characters: letters, numbers, or underscore',
  })
  username!: string;

  /** Wallet signature over the challenge message (0x-prefixed hex). */
  @Matches(/^0x[0-9a-fA-F]+$/, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}
