import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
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
