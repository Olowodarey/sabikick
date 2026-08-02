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

// --- Persistent squad + transfers -------------------------------------

/** Build the FIRST squad of the season (players by id; server prices them). */
export class BuildSquadDto {
  @IsEthereumAddress()
  address!: string;

  @IsIn(FORMATS)
  format!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  starters!: string[];

  @IsArray()
  @IsString({ each: true })
  subs!: string[];

  @IsString() captainId!: string;
  @IsString() viceId!: string;

  @IsOptional() @IsIn(CHIPS) chip?: string;
}

export class BuildSquadSubmitDto extends BuildSquadDto {
  @Matches(/^0x[0-9a-fA-F]+$/, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}

class TransferMoveDto {
  @IsString() out!: string;
  @IsString() in!: string;
}

/** Apply a set of buy/sell swaps to the persistent squad. */
export class TransfersDto {
  @IsEthereumAddress()
  address!: string;

  @IsIn(FORMATS)
  format!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => TransferMoveDto)
  moves!: TransferMoveDto[];

  @IsString() captainId!: string;
  @IsString() viceId!: string;

  @IsOptional() @IsIn(CHIPS) chip?: string;
}

export class TransfersSubmitDto extends TransfersDto {
  @Matches(/^0x[0-9a-fA-F]+$/, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}

/** Update starters / captain / vice / chip without any transfer. */
export class LineupDto {
  @IsEthereumAddress()
  address!: string;

  @IsIn(FORMATS)
  format!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  starterIds!: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  benchIds?: string[];

  @IsString() captainId!: string;
  @IsString() viceId!: string;

  @IsOptional() @IsIn(CHIPS) chip?: string;
}

export class LineupSubmitDto extends LineupDto {
  @Matches(/^0x[0-9a-fA-F]+$/, { message: 'signature must be 0x-prefixed hex' })
  signature!: string;
}

// --- Budget-boost sale gate + reward grants (admin) -------------------

/** Open/close the paid budget-boost sale (a "drop"), with an optional window. */
export class SetBoostSaleDto {
  @IsBoolean()
  saleOpen!: boolean;

  @IsOptional() @IsString() opensAt?: string; // ISO-8601
  @IsOptional() @IsString() closesAt?: string; // ISO-8601
  @IsOptional() @IsString() note?: string;
}

/** Grant free +5% boost vouchers to explicit wallets and/or everyone at/above a
 *  streak. At least one of `addresses` / `minStreak` is required. */
export class GrantBoostDto {
  @IsOptional()
  @IsArray()
  @IsEthereumAddress({ each: true })
  addresses?: string[];

  @IsOptional() @IsInt() @Min(1) minStreak?: number;

  @IsOptional() @IsString() reason?: string;

  @IsOptional() @IsInt() @Min(1) windowDays?: number;
}
