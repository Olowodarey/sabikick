import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEthereumAddress,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class AnswerDto {
  @IsString()
  questionId!: string;

  /** Selected option index (0-3). */
  @IsInt()
  @Min(0)
  @Max(3)
  choice!: number;
}

export class SubmitQuizDto {
  /** Player wallet address — the same one that signs the on-chain check-in. */
  @IsEthereumAddress()
  address!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => AnswerDto)
  answers!: AnswerDto[];

  /** Total time the player took, in ms — drives the speed bonus. Optional. */
  @IsOptional()
  @IsInt()
  @Min(0)
  elapsedMs?: number;
}
