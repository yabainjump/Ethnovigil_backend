import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { BODY_SYSTEMS, MAX_NORMALIZED_TERM_LENGTH } from '../observations/field-vocabulary.js';

const VISIBLE_TEXT = /\S/;

export class CreateNormalizedTermDto {
  @IsString() @MinLength(1) @MaxLength(MAX_NORMALIZED_TERM_LENGTH) @Matches(VISIBLE_TEXT) label: string;
  @IsIn(BODY_SYSTEMS) bodySystem: string;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ArrayUnique() @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(120, { each: true }) @Matches(VISIBLE_TEXT, { each: true }) synonyms?: string[];
}

export class UpdateNormalizedTermDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(MAX_NORMALIZED_TERM_LENGTH) @Matches(VISIBLE_TEXT) label?: string;
  @IsOptional() @IsIn(BODY_SYSTEMS) bodySystem?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @ArrayUnique() @IsString({ each: true }) @MinLength(1, { each: true }) @MaxLength(120, { each: true }) @Matches(VISIBLE_TEXT, { each: true }) synonyms?: string[];
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsBoolean() reviewed?: boolean;
}

/** Harmonisation par un réviseur : un terme rapporté (clé de regroupement) reçoit un terme du dictionnaire, ou aucun. */
export class ApplyNormalizationDto {
  @IsString() @MinLength(1) @MaxLength(600) termKey: string;
  @ValidateIf((_, value) => value !== null) @IsUUID() normalizedTermId: string | null;
}
