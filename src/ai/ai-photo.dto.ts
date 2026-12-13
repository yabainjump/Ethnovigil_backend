import { Type } from 'class-transformer';
import { IsInt, IsUUID, Max, Min } from 'class-validator';

/**
 * J11 (ADR-0035). La demande ne porte que deux identifiants : rien de ce que l'enquêteur a saisi n'entre dans la
 * requête, et rien de ce que le client enverrait en plus ne serait lu.
 */
export class StartPhotoIdentificationDto {
  @IsUUID() observationId!: string;
  @IsUUID() photoId!: string;
}

/** Point 13 : les bornes réglées par l'administrateur, dans les mêmes plages que la contrainte de la migration. */
export class AiPhotoQuotaSettingsDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(10) maxActivePerUser!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) maxDailyPerUser!: number;
}
