import {
  IsEthereumAddress,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Min,
} from 'class-validator';

const SIG = /^0x[0-9a-fA-F]+$/;
const FORMATS = ['FIVE_ASIDE', 'CLASSIC'];

// --- create a challenge ---
export class CreateRivalChallengeDto {
  @IsEthereumAddress()
  challenger!: string;

  @IsEthereumAddress()
  opponent!: string;

  @IsInt()
  @Min(1)
  gameweek!: number;

  @IsIn(FORMATS)
  format!: string;

  /** Set when this challenge is a rematch of a previous one. */
  @IsOptional()
  @IsUUID()
  parentId?: string;
}
export class CreateRivalDto extends CreateRivalChallengeDto {
  @Matches(SIG, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}

// --- accept / decline / cancel ---
export class RivalRespondChallengeDto {
  @IsEthereumAddress()
  address!: string;
}
export class RivalRespondDto extends RivalRespondChallengeDto {
  @Matches(SIG, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}
