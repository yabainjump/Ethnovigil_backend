import { IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreateSurveyDto {
  @IsUUID() id: string;
  @Matches(/^ENQ-[0-9]{4}-[A-Z0-9]{8}$/) code: string;
  @IsString() @MinLength(1) @MaxLength(200) title: string;
  @IsString() @MinLength(1) @MaxLength(120) investigatorName: string;
  @IsString() @MaxLength(120) region: string;
  @IsString() @MaxLength(120) department: string;
  @IsString() @MaxLength(120) subdivision: string;
  @IsString() @MaxLength(160) locality: string;
  @IsString() @MaxLength(4000) objective: string;
  @IsString() @MaxLength(10_000) generalNotes: string;
  @IsIn(['draft', 'completed', 'archived']) status: 'draft' | 'completed' | 'archived';
  @IsInt() @Min(1) @Max(2_147_483_647) revision: number;
  @IsISO8601({ strict: true }) createdAt: string;
  @IsISO8601({ strict: true }) updatedAt: string;
  @IsOptional() @IsString() @MaxLength(64) legacyId?: string;
}

export class UpdateSurveyDto {
  @IsInt() @Min(1) @Max(2_147_483_647) expectedRevision: number;
  @IsISO8601({ strict: true }) updatedAt: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200) title?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) investigatorName?: string;
  @IsOptional() @IsString() @MaxLength(120) region?: string;
  @IsOptional() @IsString() @MaxLength(120) department?: string;
  @IsOptional() @IsString() @MaxLength(120) subdivision?: string;
  @IsOptional() @IsString() @MaxLength(160) locality?: string;
  @IsOptional() @IsString() @MaxLength(4000) objective?: string;
  @IsOptional() @IsString() @MaxLength(10_000) generalNotes?: string;
  @IsOptional() @IsIn(['draft', 'completed', 'archived']) status?: 'draft' | 'completed' | 'archived';
}
