import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ADMINISTRATION_ROUTES, BODY_SYSTEMS, PLANT_PARTS, PREPARATION_METHODS } from '../observations/field-vocabulary.js';

/** Filtres du cahier des charges § 21. Plante, localité et terme sont des clés renvoyées dans `options`. */
export class StatisticsQueryDto {
  @IsOptional() @IsString() @MaxLength(400) plant?: string;
  @IsOptional() @IsString() @MaxLength(400) locality?: string;
  @IsOptional() @IsString() @MaxLength(600) term?: string;
  @IsOptional() @IsString() @MaxLength(200) normalizedTerm?: string;
  @IsOptional() @IsIn(BODY_SYSTEMS) bodySystem?: string;
  @IsOptional() @IsIn(PLANT_PARTS) plantPart?: string;
  @IsOptional() @IsIn(PREPARATION_METHODS) preparation?: string;
  @IsOptional() @IsIn(ADMINISTRATION_ROUTES) route?: string;
}
