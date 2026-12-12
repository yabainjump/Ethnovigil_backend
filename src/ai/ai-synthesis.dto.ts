import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

/** J10 (ADR-0034) : une synthèse porte sur une espèce validée qui a des affirmations acceptées. Rien d'autre n'entre. */
export class StartSynthesisDto {
  @IsUUID() speciesId: string;
}

/** La décision d'un réviseur sur une synthèse produite. La note reste facultative et bornée. */
export class ReviewSynthesisDto {
  @IsIn(['accepted', 'rejected']) decision: 'accepted' | 'rejected';
  @IsOptional() @IsString() @MaxLength(2_000) note?: string;
}

/**
 * Les deux bornes du quota d'IA (point 9 de l'ADR-0034), réglées par l'administrateur. Mêmes plages que les
 * quotas d'analyses de J7, dont ce quota réutilise la table et l'écran.
 */
export class AiQuotaSettingsDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(20) maxActivePerUser!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(500) maxDailyPerUser!: number;
}
