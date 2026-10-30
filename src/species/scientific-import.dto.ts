import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
export class StartScientificImportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsString({ each: true })
  names: string[];
}
export class ReviewScientificImportDto {
  @IsIn(['accepted', 'rejected']) decision: 'accepted' | 'rejected';
  @IsString() @MinLength(3) @MaxLength(1000) note: string;
}
