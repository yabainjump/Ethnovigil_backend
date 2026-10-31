import { IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCatalogPackageDto {
  @IsString() @MinLength(3) @MaxLength(120) slug: string;
  @IsString() @MinLength(3) @MaxLength(240) name: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsIn(['region', 'family', 'custom']) scopeType: 'region' | 'family' | 'custom';
  @IsObject() filters: { region?: string; family?: string; genus?: string };
}
