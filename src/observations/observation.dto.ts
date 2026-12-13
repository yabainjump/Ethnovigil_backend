import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { AGE_GROUPS, AGE_LIMITS, AGE_UNITS } from './age-groups.js';
import {
  ADMINISTRATION_ROUTES, BODY_SYSTEMS, CONCOMITANT_STATUSES, CONCOMITANT_TYPES, DOSE_STATUSES, EVENT_CONSEQUENCES, EVENT_EVOLUTIONS,
  MAX_ADVERSE_EVENTS, MAX_CONCOMITANT_PRODUCTS, PLANT_CONTINUATIONS, PLANT_ORIGINS, PLANT_PARTS, PREPARATION_METHODS,
  RECHALLENGE_OUTCOMES, SEVERITIES, DOSE_COMPARISONS, HARVEST_PLACES, HARVEST_SEASONS, INFORMANT_PROFILES, KNOWLEDGE_ANSWERS,
  MAX_FORM_NUMBER_LENGTH, MAX_INTAKES, MAX_TREATMENT_DAYS, MIXTURE_FREQUENCIES, MIXTURE_STATUSES, MIXTURE_SUBSTANCES, ONSET_CATEGORIES,
  SEXES, YES_NO_UNKNOWN, MAX_NORMALIZED_TERM_LENGTH, NORMALIZATION_ACTORS, NORMALIZATION_STATUSES,
  DOSE_UNITS, MAX_DOSE_AMOUNT,
} from './field-vocabulary.js';

// J5.3 (ADR-0021) : tous les champs de la fiche terrain sont facultatifs. Une clé absente (client J5) conserve la
// valeur serveur; `null` efface explicitement un nombre.

export class UseDto {
  @IsUUID() id: string;
  @IsString() @MinLength(1) @MaxLength(120) category: string;
  @IsString() @MaxLength(4000) reportedIndication: string;
  @IsString() @MaxLength(120) plantPart: string;
  @IsString() @MaxLength(4000) reportedPreparation: string;
  @IsString() @MaxLength(4000) reportedAdministration: string;
  @IsString() @MaxLength(200) reportedFrequency: string;
  @IsString() @MaxLength(4000) reportedPrecautions: string;
  @IsString() @MaxLength(4000) notes: string;
  // J5.1 : facultatifs pour rester compatibles avec les clients antérieurs (ADR-0019).
  @IsOptional() @IsArray() @ArrayMaxSize(PLANT_PARTS.length) @ArrayUnique() @IsIn(PLANT_PARTS, { each: true }) plantParts?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(PREPARATION_METHODS.length) @ArrayUnique() @IsIn(PREPARATION_METHODS, { each: true }) preparationMethods?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(ADMINISTRATION_ROUTES.length) @ArrayUnique() @IsIn(ADMINISTRATION_ROUTES, { each: true }) administrationRoutes?: string[];
  @IsOptional() @IsString() @MaxLength(200) plantQuantity?: string;
  @IsOptional() @IsString() @MaxLength(200) preparedQuantity?: string;
  @IsOptional() @IsString() @MaxLength(200) administeredQuantity?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_DOSE_AMOUNT) administeredAmount?: number | null;
  @IsOptional() @IsIn(DOSE_UNITS) administeredUnit?: string;
  @IsOptional() @IsString() @MaxLength(200) useDuration?: string;
  @IsOptional() @IsIn(DOSE_STATUSES) doseStatus?: string;
  @IsOptional() @IsIn(MIXTURE_STATUSES) mixtureStatus?: string;
  @IsOptional() @IsString() @MaxLength(500) mixturePlants?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(MIXTURE_SUBSTANCES.length) @ArrayUnique() @IsIn(MIXTURE_SUBSTANCES, { each: true }) mixtureSubstances?: string[];
  @IsOptional() @IsIn(MIXTURE_FREQUENCIES) mixtureFrequency?: string;
}

export class ConcomitantProductDto {
  @IsUUID() id: string;
  @IsIn(CONCOMITANT_TYPES) type: string;
  @IsString() @MinLength(1) @MaxLength(200) name: string;
  @IsString() @MaxLength(500) notes: string;
}

export class AdverseEventDto {
  @IsUUID() id: string;
  @IsOptional() @IsUUID() relatedUseId?: string | null;
  @IsString() @MinLength(1) @MaxLength(500) reportedTerm: string;
  @IsIn(BODY_SYSTEMS) bodySystem: string;
  @IsString() @MaxLength(200) onsetPeriod: string;
  @IsString() @MaxLength(200) onsetDelay: string;
  @IsString() @MaxLength(200) duration: string;
  @IsString() @MaxLength(200) perceivedIntensity: string;
  @IsIn(EVENT_EVOLUTIONS) evolution: string;
  @IsIn(PLANT_CONTINUATIONS) plantContinuation: string;
  @IsIn(RECHALLENGE_OUTCOMES) rechallenge: string;
  @IsIn(SEVERITIES) severity: string;
  @IsArray() @ArrayMaxSize(EVENT_CONSEQUENCES.length) @ArrayUnique() @IsIn(EVENT_CONSEQUENCES, { each: true }) consequences: string[];
  @IsString() @MaxLength(1000) consequenceNotes: string;
  @IsIn(CONCOMITANT_STATUSES) concomitantStatus: string;
  @IsArray() @ArrayMaxSize(MAX_CONCOMITANT_PRODUCTS) @ValidateNested({ each: true }) @Type(() => ConcomitantProductDto) concomitantProducts: ConcomitantProductDto[];
  @IsString() @MaxLength(2000) otherFactors: string;
  @IsString() @MaxLength(2000) notes: string;
  @IsOptional() @IsArray() @ArrayMaxSize(BODY_SYSTEMS.length) @ArrayUnique() @IsIn(BODY_SYSTEMS, { each: true }) bodySystems?: string[];
  @IsOptional() @IsIn(ONSET_CATEGORIES) onsetCategory?: string;
  @IsOptional() @IsString() @MaxLength(200) doseAtEvent?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(MAX_DOSE_AMOUNT) doseAtEventAmount?: number | null;
  @IsOptional() @IsIn(DOSE_UNITS) doseAtEventUnit?: string;
  @IsOptional() @IsIn(DOSE_COMPARISONS) doseComparison?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_INTAKES) intakesBeforeEvent?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_TREATMENT_DAYS) treatmentDurationDays?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(Math.max(...Object.values(AGE_LIMITS))) patientAgeValue?: number | null;
  @IsOptional() @IsIn(AGE_UNITS) patientAgeUnit?: string;
  @IsOptional() @IsIn(AGE_GROUPS) patientAgeGroup?: string;
  @IsOptional() @IsIn(YES_NO_UNKNOWN) pregnancy?: string;
  @IsOptional() @IsInt() @Min(1) @Max(9) pregnancyMonth?: number | null;
  @IsOptional() @IsIn(YES_NO_UNKNOWN) breastfeeding?: string;
  // J6.1 (ADR-0024) : décision de normalisation; le terme rapporté reste inchangé.
  @IsOptional() @IsString() @MaxLength(MAX_NORMALIZED_TERM_LENGTH) proposedTerm?: string;
  @IsOptional() @IsString() @MaxLength(MAX_NORMALIZED_TERM_LENGTH) normalizedTerm?: string;
  @IsOptional() @IsUUID() normalizedTermId?: string | null;
  @IsOptional() @IsIn(NORMALIZATION_STATUSES) normalizationStatus?: string;
  @IsOptional() @IsIn(NORMALIZATION_ACTORS) normalizationBy?: string;
}

export class SourceDto {
  @IsUUID() id: string;
  @IsIn(['direct-observation', 'interview', 'literature', 'other']) type: string;
  @IsString() @MaxLength(120) respondentAlias: string;
  @IsISO8601({ strict: true }) collectedAt: string;
  @IsIn(['not-applicable', 'obtained', 'refused', 'not-documented']) consent: string;
  @IsString() @MaxLength(4000) provenanceNotes: string;
  @IsOptional() @IsIn(INFORMANT_PROFILES) informantProfile?: string;
  @IsOptional() @IsIn(SEXES) informantSex?: string;
  @IsOptional() @IsInt() @Min(0) @Max(AGE_LIMITS.years) informantAgeYears?: number | null;
  @IsOptional() @IsIn(AGE_GROUPS) informantAgeGroup?: string;
  @IsOptional() @IsIn(KNOWLEDGE_ANSWERS) pregnancyAdvice?: string;
  @IsOptional() @IsString() @MaxLength(500) pregnancyAdvicePlants?: string;
  @IsOptional() @IsIn(KNOWLEDGE_ANSWERS) childAdvice?: string;
  @IsOptional() @IsString() @MaxLength(500) childAdvicePlants?: string;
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
  @IsOptional() @IsArray() @ArrayMaxSize(PLANT_ORIGINS.length) @ArrayUnique() @IsIn(PLANT_ORIGINS, { each: true }) plantOrigins?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ADVERSE_EVENTS) @ValidateNested({ each: true }) @Type(() => AdverseEventDto) adverseEvents?: AdverseEventDto[];
  @IsOptional() @IsString() @MaxLength(MAX_FORM_NUMBER_LENGTH) formNumber?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(HARVEST_PLACES.length) @ArrayUnique() @IsIn(HARVEST_PLACES, { each: true }) harvestPlaces?: string[];
  @IsOptional() @IsString() @MaxLength(200) harvestVillage?: string;
  @IsOptional() @IsIn(HARVEST_SEASONS) harvestSeason?: string;
  @IsOptional() @IsInt() @Min(1) @Max(12) harvestMonth?: number | null;
  // J11 (ADR-0035), point 14 : l'accord du répondant pour l'envoi d'une photographie à un service d'identification.
  // Facultatif, et faux par défaut : un client qui ignore ce champ ne peut pas ouvrir la fonction sans le dire.
  @IsOptional() @IsBoolean() aiPhotoConsent?: boolean;
}
