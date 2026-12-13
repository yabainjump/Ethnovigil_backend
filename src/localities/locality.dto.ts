import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { AREA_KINDS } from './area-kinds.js';

const VISIBLE_TEXT = /\S/;

export class CreateLocalityDto {
  @IsString() @MinLength(1) @MaxLength(160) @Matches(VISIBLE_TEXT) name: string;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) position?: number;
  @IsOptional() @IsIn(AREA_KINDS) kind?: string;
  @IsOptional() @ValidateIf((input: CreateLocalityDto) => input.parentId !== null) @IsUUID() parentId?: string | null;
}

export class UpdateLocalityDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(160) @Matches(VISIBLE_TEXT) name?: string;
  @IsOptional() @IsInt() @Min(0) @Max(10_000) position?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @ValidateIf((input: UpdateLocalityDto) => input.parentId !== null) @IsUUID() parentId?: string | null;
}
