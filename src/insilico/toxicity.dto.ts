import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsISO8601, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

/** Outils reconnus pour l'import contrôlé (J8, ADR-0027). Le profil de lecture vit dans `science/toxicity-profiles.json`. */
export const TOXICITY_TOOLS = ['protox3', 'generic'] as const;
export type ToxicityTool = (typeof TOXICITY_TOOLS)[number];
export const SUBMISSION_STATUSES = ['awaiting_results', 'importing', 'awaiting_validation', 'completed', 'failed', 'cancelled'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];
export const PREDICTION_CATEGORIES = ['acute', 'organ', 'endpoint', 'pathway', 'mie', 'target', 'metabolism', 'other'] as const;

export class CreateToxicitySubmissionDto {
  @IsUUID() speciesId!: string;
  @IsIn(TOXICITY_TOOLS) tool!: ToxicityTool;
  /** Version exacte de l'outil utilisée par le chercheur : elle est archivée avec chaque prédiction. */
  @IsString() @MaxLength(60) @Matches(/^[\w .+-]+$/) toolVersion!: string;
  @IsOptional() @IsISO8601() predictedOn?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ReviewPredictionsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @IsUUID('all', { each: true }) ids!: string[];
  @IsIn(['accepted', 'rejected']) decision!: 'accepted' | 'rejected';
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class UploadResultsQueryDto {
  @IsString() @MaxLength(255) @Matches(/^[\w .()-]+\.(csv|txt|tsv)$/i) fileName!: string;
  @IsOptional() @Type(() => String) @IsString() @Matches(/^[0-9a-f]{64}$/i) sha256?: string;
}
