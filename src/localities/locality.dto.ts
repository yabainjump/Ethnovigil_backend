import { IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const VISIBLE_TEXT = /\S/;

export class CreateLocalityDto {
  @IsString() @MinLength(1) @MaxLength(160) @Matches(VISIBLE_TEXT) name: string;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) position?: number;
}

export class UpdateLocalityDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(160) @Matches(VISIBLE_TEXT) name?: string;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) position?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}
