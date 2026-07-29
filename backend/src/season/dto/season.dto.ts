import { IsDateString, Matches } from 'class-validator';

/** Admin: define the active season window. */
export class CreateSeasonDto {
  @Matches(/^.{2,40}$/, { message: 'name must be 2-40 characters' })
  name!: string;

  /** ISO-8601 datetime the season opens. */
  @IsDateString()
  startsAt!: string;

  /** ISO-8601 datetime the season closes. */
  @IsDateString()
  endsAt!: string;
}
