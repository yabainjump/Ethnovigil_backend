import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  IsInt,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
export class StartScientificImportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10000)
  @IsString({ each: true })
  names: string[];
  @IsOptional() @IsIn(['federated', 'gbif']) source?: 'federated' | 'gbif';
  @IsOptional() @IsIn(['review', 'skip_existing', 'refresh_metadata']) mergeStrategy?: 'review' | 'skip_existing' | 'refresh_metadata';
  @IsOptional() @IsString() @MaxLength(120) idempotencyKey?: string;
  @IsOptional() @IsBoolean() confirmLicenses?: boolean;
}
export class PreviewScientificImportDto extends StartScientificImportDto {}
export class ReviewScientificImportDto {
  @IsIn(['accepted', 'rejected']) decision: 'accepted' | 'rejected';
  @IsString() @MinLength(3) @MaxLength(1000) note: string;
}

export class ListScientificImportItemsDto {
  @IsOptional() @IsUUID() importId?: string;
  @IsOptional()
  @IsIn(['all', 'reviewable', 'accepted', 'rejected', 'error'])
  status: 'all' | 'reviewable' | 'accepted' | 'rejected' | 'error' = 'all';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(50) pageSize = 20;
}

export class BatchAcceptScientificImportDto {
  @IsUUID() importId: string;
  @IsString() @MinLength(3) @MaxLength(1000) note: string;
}
