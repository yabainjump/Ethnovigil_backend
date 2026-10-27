import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

class UseDto {
  @IsUUID() id: string;
  @IsString() @MinLength(1) @MaxLength(120) category: string;
  @IsString() @MaxLength(4000) reportedIndication: string;
  @IsString() @MaxLength(120) plantPart: string;
  @IsString() @MaxLength(4000) reportedPreparation: string;
  @IsString() @MaxLength(4000) reportedAdministration: string;
  @IsString() @MaxLength(200) reportedFrequency: string;
  @IsString() @MaxLength(4000) reportedPrecautions: string;
  @IsString() @MaxLength(4000) notes: string;
}

class SourceDto {
  @IsUUID() id: string;
  @IsIn(['direct-observation', 'interview', 'literature', 'other']) type: string;
  @IsString() @MaxLength(120) respondentAlias: string;
  @IsISO8601({ strict: true }) collectedAt: string;
  @IsIn(['not-applicable', 'obtained', 'refused', 'not-documented']) consent: string;
  @IsString() @MaxLength(4000) provenanceNotes: string;
}

class LocationDto {
  @IsNumber({ maxDecimalPlaces: 8 }) @Min(-90) @Max(90) latitude: number;
  @IsNumber({ maxDecimalPlaces: 8 }) @Min(-180) @Max(180) longitude: number;
  @IsOptional() @IsNumber() @Min(0) accuracy?: number;
  @IsOptional() @IsNumber() altitude?: number;
  @IsISO8601({ strict: true }) capturedAt: string;
  @IsIn(['automatic', 'manual']) acquisitionMode: string;
  @IsString() @MaxLength(2000) notes: string;
}

export class CreateObservationDto {
  @IsUUID() id: string;
  @IsISO8601({ strict: true }) createdAt: string;
  @IsISO8601({ strict: true }) updatedAt: string;
  @IsString() @MinLength(1) @MaxLength(160) localName: string;
  @IsString() @MaxLength(80) localNameLanguage: string;
  @IsString() @MaxLength(200) presumedScientificName: string;
  @IsString() @MaxLength(160) botanicalFamily: string;
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) @MaxLength(160, { each: true }) otherLocalNames: string[];
  @IsIn(['unknown', 'low', 'medium', 'high']) identificationCertainty: string;
  @IsIn(['unknown', 'provisional', 'confirmed']) identificationStatus: string;
  @IsString() @MaxLength(4000) identificationNotes: string;
  @IsIn(['tree', 'shrub', 'herb', 'liana', 'other', 'unknown']) lifeForm: string;
  @IsString() @MaxLength(10_000) generalDescription: string;
  @IsString() @MaxLength(10_000) leavesDescription: string;
  @IsString() @MaxLength(10_000) flowersDescription: string;
  @IsString() @MaxLength(10_000) fruitsDescription: string;
  @IsString() @MaxLength(10_000) barkOrStemDescription: string;
  @IsString() @MaxLength(10_000) rootsDescription: string;
  @IsString() @MaxLength(4000) observedHabitat: string;
  @IsString() @MaxLength(2000) plantCondition: string;
  @IsString() @MaxLength(10_000) additionalNotes: string;
  @IsOptional() @IsString() @MaxLength(64) legacyId?: string;
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => UseDto) uses: UseDto[];
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => SourceDto) sources: SourceDto[];
  @IsOptional() @ValidateNested() @Type(() => LocationDto) location?: LocationDto;
}
