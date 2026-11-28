import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/** Décision d'un réviseur sur un rapport brouillon (ADR-0030). */
export class ReviewReportDto {
  @IsIn(['validated', 'rejected']) decision: 'validated' | 'rejected';
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
