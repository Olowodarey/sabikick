import { IsEthereumAddress, IsIn, Matches } from 'class-validator';

const SIG = /^0x[0-9a-fA-F]+$/;

// --- create ---
export class CreateChallengeDto {
  @Matches(/^.{2,30}$/, { message: 'name must be 2-30 characters' })
  name!: string;

  @IsIn(['FIVE_ASIDE', 'CLASSIC'])
  format!: string;

  @IsEthereumAddress()
  ownerAddress!: string;
}
export class CreateRoomDto extends CreateChallengeDto {
  @Matches(SIG, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}

// --- invite ---
export class InviteChallengeDto {
  @IsEthereumAddress()
  ownerAddress!: string;

  @IsEthereumAddress()
  inviteeAddress!: string;
}
export class InviteDto extends InviteChallengeDto {
  @Matches(SIG, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}

// --- accept / reject ---
export class RespondChallengeDto {
  @IsEthereumAddress()
  address!: string;
}
export class RespondDto extends RespondChallengeDto {
  @Matches(SIG, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}
