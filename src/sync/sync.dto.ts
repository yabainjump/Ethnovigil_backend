import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsObject, IsUUID, Max, Min, ValidateNested } from 'class-validator';
import { CreateObservationDto } from '../observations/observation.dto.js';
import { CreateSurveyDto } from '../surveys/survey.dto.js';

export class SyncSurveyPayloadDto extends CreateSurveyDto {}

export class SyncObservationPayloadDto extends CreateObservationDto {
  @IsUUID() surveyId: string;
  @IsInt() @Min(1) @Max(2_147_483_647) revision: number;
}

export class PushOperationDto {
  @IsUUID() operationId: string;
  @IsIn(['survey', 'observation']) entityType: 'survey' | 'observation';
  @IsUUID() entityId: string;
  @IsIn(['upsert', 'delete']) action: 'upsert' | 'delete';
  @IsInt() @Min(0) @Max(2_147_483_647) baseRevision: number;
  @IsObject() payload: Record<string, unknown>;
}

export class PushBatchDto {
  @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => PushOperationDto)
  operations: PushOperationDto[];
}
