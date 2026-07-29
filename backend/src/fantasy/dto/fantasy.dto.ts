import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEthereumAddress,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'];
const FORMATS = ['FIVE_ASIDE', 'CLASSIC'];
const CHIPS = ['NONE', 'TRIPLE_CAPTAIN', 'BENCH_BOOST'];

/** The squad a manager submits — players referenced by id only; the server
 *  resolves position + price from the catalog. */
export class SquadSubmissionDto {
  @IsInt()
  @Min(1)
  gameweek!: number;

  @IsIn(FORMATS)
  format!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  starters!: string[];

  @IsArray()
  @IsString({ each: true })
  subs!: string[];

  @IsString()
  captainId!: string;

  @IsString()
  viceId!: string;

  @IsOptional()
  @IsIn(CHIPS)
  chip?: string;
}

/** Step 1: get a nonce + message to sign for this exact squad. */
export class SquadChallengeDto extends SquadSubmissionDto {
  @IsEthereumAddress()
  address!: string;
}

/** Step 2: submit the signed squad. */
export class SquadSubmitDto extends SquadChallengeDto {
  @Matches(/^0x[0-9a-fA-F]+$/, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}

class PlayerUpsertDto {
  @IsString() id!: string;
  @IsString() name!: string;
  @IsIn(POSITIONS) position!: string;
  @IsNumber() @Min(0) price!: number;
  @IsString() league!: string;
  @IsString() team!: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class PlayersUpsertDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => PlayerUpsertDto)
  players!: PlayerUpsertDto[];
}

export class SetDeadlineDto {
  @IsInt()
  @Min(1)
  gameweek!: number;

  /** ISO-8601 datetime. */
  @IsString()
  deadline!: string;
}

class MatchStatsDto {
  @IsInt() @Min(0) minutes!: number;
  @IsOptional() @IsInt() @Min(0) goals?: number;
  @IsOptional() @IsInt() @Min(0) assists?: number;
  @IsOptional() @IsBoolean() cleanSheet?: boolean;
  @IsOptional() @IsInt() @Min(0) goalsConceded?: number;
  @IsOptional() @IsInt() @Min(0) ownGoals?: number;
  @IsOptional() @IsInt() @Min(0) penaltiesSaved?: number;
  @IsOptional() @IsInt() @Min(0) penaltiesMissed?: number;
  @IsOptional() @IsInt() @Min(0) yellowCards?: number;
  @IsOptional() @IsInt() @Min(0) redCards?: number;
  @IsOptional() @IsInt() @Min(0) saves?: number;
  @IsOptional() @IsInt() bonus?: number;
}

class PlayerResultInputDto {
  @IsString() playerId!: string;

  @ValidateNested()
  @Type(() => MatchStatsDto)
  stats!: MatchStatsDto;
}

export class RecordResultsDto {
  @IsInt()
  @Min(1)
  gameweek!: number;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => PlayerResultInputDto)
  players!: PlayerResultInputDto[];
}

export class SettleGameweekDto {
  @IsInt()
  @Min(1)
  poolId!: number;
}
