import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min,
} from 'class-validator';

export const EVIDENCE_LEVELS = ['reported', 'identified', 'quantified'] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];
export const REVIEW_DECISIONS = ['accepted', 'rejected'] as const;
export const ANALYSIS_STATUSES = ['pending', 'running', 'awaiting_validation', 'completed', 'failed', 'cancelled'] as const;
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];
export const ACTIVE_STATUSES: readonly AnalysisStatus[] = ['pending', 'running'];
/** DOI au sens de doi.org (préfixe 10.xxxx/), éventuellement donné sous forme d'URL ; normalisé par le service. */
export const DOI_INPUT = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)?10\.\d{4,9}\/\S{1,240}$/i;

export class StartPhytochemistryDto {
  @IsUUID() speciesId!: string;
  @IsOptional() @IsBoolean() useGbifSynonyms?: boolean;
}

export class ManualMetaboliteDto {
  @IsUUID() speciesId!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(2_147_483_646) pubchemCid!: number;
  @IsString() @MaxLength(280) @Matches(DOI_INPUT) referenceDoi!: string;
  @IsIn(EVIDENCE_LEVELS) evidenceLevel!: EvidenceLevel;
  @IsOptional() @IsString() @MaxLength(120) plantPart?: string;
  @IsOptional() @IsString() @MaxLength(120) extractType?: string;
  @IsOptional() @IsString() @MaxLength(200) method?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

/** Vérification des liens des références d'une plante (ADR-0033). Le job ne prend qu'une espèce : il est borné. */
export class CheckReferencesDto {
  @IsUUID() speciesId!: string;
}

export class ReviewEvidenceDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsUUID('all', { each: true }) ids!: string[];
  @IsIn(REVIEW_DECISIONS) decision!: (typeof REVIEW_DECISIONS)[number];
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class EvidenceQueryDto {
  @IsOptional() @IsIn(['pending', 'accepted', 'rejected', 'all']) status?: 'pending' | 'accepted' | 'rejected' | 'all';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize?: number;
}

export class InsilicoSettingsDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(20) maxActivePerUser!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(500) maxDailyPerUser!: number;
}

export class PageQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
}
