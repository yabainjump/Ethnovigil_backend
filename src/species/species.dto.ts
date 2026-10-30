import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsObject, IsOptional, IsString, IsUrl, MaxLength, MinLength, ValidateNested } from 'class-validator';

export class LocalNameDto {
  @IsString() @MinLength(1) @MaxLength(80) language:string;
  @IsString() @MinLength(1) @MaxLength(240) name:string;
}

export class ReferencePhotoDto {
  @IsUrl({ protocols:['https'], require_protocol:true }) @MaxLength(2000) url:string;
  @IsString() @MinLength(1) @MaxLength(120) license:string;
  @IsString() @MinLength(1) @MaxLength(240) attribution:string;
}

export class ScientificReferenceDto {
  @IsString() @MinLength(1) @MaxLength(500) title:string;
  @IsUrl({ protocols:['https'], require_protocol:true }) @MaxLength(2000) url:string;
}

export class SpeciesDto {
  @IsString() @MinLength(3) @MaxLength(240) scientificName:string; @IsString() @MinLength(1) @MaxLength(120) genus:string; @IsString() @MinLength(1) @MaxLength(160) family:string;
  @IsString() @MaxLength(200) taxonomicAuthor:string;
  @IsArray() @ArrayMaxSize(100) @IsString({each:true}) synonyms:string[];
  @IsArray() @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>LocalNameDto) localNames:LocalNameDto[];
  @IsString() @MaxLength(10000) description:string;
  @IsObject() morphologicalFeatures:Record<string,string>;
  @IsArray() @ArrayMaxSize(50) @ValidateNested({each:true}) @Type(()=>ReferencePhotoDto) referencePhotos:ReferencePhotoDto[];
  @IsArray() @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>ScientificReferenceDto) scientificReferences:ScientificReferenceDto[];
  @IsOptional() @IsIn(['draft','validated','retired']) validationStatus?:'draft'|'validated'|'retired';
}
export class SpeciesImportDto { @IsArray() @ArrayMaxSize(200) @ValidateNested({each:true}) @Type(()=>SpeciesDto) items:SpeciesDto[]; }
