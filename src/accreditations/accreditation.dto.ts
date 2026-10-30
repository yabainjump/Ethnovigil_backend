import { IsDateString, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CreateAccreditationDto {
  @IsString() @MinLength(2) @MaxLength(200) issuingBody: string;
  @IsString() @MinLength(2) @MaxLength(120) type: string;
  @IsString() @MinLength(2) @MaxLength(120) referenceNumber: string;
  @IsOptional() @IsDateString() validUntil?: string;
}
export class ReviewAccreditationDto {
  @IsIn(['verified','rejected']) status: 'verified' | 'rejected';
  @IsString() @MinLength(3) @MaxLength(1000) reviewNote: string;
}
