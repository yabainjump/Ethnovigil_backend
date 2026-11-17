import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class PreviewScientificEnrichmentDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsUUID('4', { each: true })
  speciesIds: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(5)
  @IsIn(['gbif', 'inaturalist', 'europe_pmc', 'pubmed', 'crossref'], { each: true })
  providers?: string[];
}

export class StartScientificEnrichmentDto extends PreviewScientificEnrichmentDto {
  @IsString() @MinLength(8) @MaxLength(120) idempotencyKey: string;
}

export class ReviewScientificEnrichmentDto {
  @IsIn(['accepted', 'rejected']) decision: 'accepted' | 'rejected';
  @IsString() @MinLength(3) @MaxLength(1000) note: string;
}

export class ListScientificEnrichmentResultsDto {
  @IsOptional() @IsUUID() jobId?: string;
  @IsOptional() @IsIn(['all', 'review_pending', 'conflict', 'no_change', 'accepted', 'rejected', 'error'])
  status: 'all' | 'review_pending' | 'conflict' | 'no_change' | 'accepted' | 'rejected' | 'error' = 'all';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(50) pageSize = 20;
}
