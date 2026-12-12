import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class LocalNameDto {
  @IsString() @MinLength(1) @MaxLength(80) language: string;
  @IsString() @MinLength(1) @MaxLength(240) name: string;
}

export class ReferencePhotoDto {
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  url: string;
  @IsString() @MinLength(1) @MaxLength(120) license: string;
  @IsString() @MinLength(1) @MaxLength(240) attribution: string;
}

export class ScientificReferenceDto {
  @IsString() @MinLength(1) @MaxLength(500) title: string;
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  url: string;
}

export class SpeciesDto {
  @IsString() @MinLength(3) @MaxLength(240) scientificName: string;
  @IsString() @MinLength(1) @MaxLength(120) genus: string;
  @IsString() @MinLength(1) @MaxLength(160) family: string;
  @IsString() @MaxLength(200) taxonomicAuthor: string;
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) synonyms: string[];
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LocalNameDto)
  localNames: LocalNameDto[];
  @IsString() @MaxLength(10000) description: string;
  @IsObject() morphologicalFeatures: Record<string, string>;
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ReferencePhotoDto)
  referencePhotos: ReferencePhotoDto[];
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ScientificReferenceDto)
  scientificReferences: ScientificReferenceDto[];
  @IsOptional() @IsIn(['draft', 'validated', 'retired']) validationStatus?:
    'draft' | 'validated' | 'retired';
}
/** Décision sur une fiche d'espèce (ADR-0029) : réviseur ou administrateur, motif facultatif. */
export class SpeciesValidationDto {
  @IsIn(['draft', 'validated', 'retired']) status: 'draft' | 'validated' | 'retired';
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
export class SpeciesImportDto {
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => SpeciesDto)
  items: SpeciesDto[];
}
export class CreateAssertionDto {
  @IsIn([
    'traditional_use',
    'therapeutic_indication',
    'preparation',
    'administration',
    'toxicity',
    'adverse_effect',
    'interaction',
    'contraindication',
    'risk_population',
  ])
  category: string;
  @IsIn([
    'traditional_report',
    'field_observation',
    'experimental',
    'clinical',
    'safety_authority',
  ])
  evidenceNature: string;
  @IsString() @MinLength(3) @MaxLength(5000) statement: string;
  @IsOptional() @IsString() @MaxLength(160) plantPart?: string;
  @IsOptional() @IsString() @MaxLength(1000) preparation?: string;
  @IsOptional() @IsString() @MaxLength(300) administrationRoute?: string;
  @IsOptional() @IsString() @MaxLength(300) reportedDose?: string;
  @IsOptional() @IsString() @MaxLength(300) reportedDuration?: string;
  @IsOptional() @IsString() @MaxLength(300) population?: string;
  @IsArray() @ArrayMaxSize(20) @IsUUID('4', { each: true }) sourceIds: string[];
  /** J6.2 (ADR-0025) : terme du dictionnaire désigné par l'affirmation, pour la comparaison avec le terrain. */
  @IsOptional() @IsUUID() normalizedTermId?: string;
  /** Passage pertinent cité, commun aux références de l'affirmation (§ 19). */
  @IsOptional() @IsString() @MaxLength(2000) relevantPassage?: string;
  @IsOptional() @IsString() @MaxLength(80) relevantPage?: string;
}
export class ReviewCatalogItemDto {
  @IsIn(['accepted', 'rejected']) status: 'accepted' | 'rejected';
  @IsString() @MinLength(3) @MaxLength(1000) note: string;
}

/**
 * J10 (ADR-0034) : le résumé autorisé d'une source, saisi par un réviseur. Aucun import ne le remplit — Europe PMC,
 * PubMed et Crossref ne livrent que des métadonnées — et l'aide documentaire ne lit rien d'autre. Le réviseur
 * déclare en même temps les droits sous lesquels il le conserve : c'est lui qui atteste, pas le serveur.
 */
export class SetAuthorizedAbstractDto {
  /** Vide efface le résumé. La borne haute laisse passer un résumé long sans ouvrir la porte à un texte intégral. */
  @IsString() @MaxLength(20000) abstract: string;
  @IsOptional() @IsString() @MaxLength(500) rights?: string;
}
