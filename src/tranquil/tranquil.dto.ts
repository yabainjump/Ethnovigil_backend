import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export const MANAGEABLE_ROLES = ['collector', 'reviewer', 'admin'] as const;

/** Pagination commune aux listes de la console : bornée côté serveur, jamais dictée par le client. */
export class PageQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class UserSearchQueryDto extends PageQueryDto {
  /** Recherche libre sur le nom, le numéro de téléphone ou l'adresse e-mail. */
  @IsOptional() @IsString() @MaxLength(120) query?: string;
  @IsOptional() @IsIn([...MANAGEABLE_ROLES]) role?: (typeof MANAGEABLE_ROLES)[number];
  /** Chaîne et non booléen : `Boolean('false')` vaut `true`, une conversion automatique inverserait le filtre. */
  @IsOptional() @IsIn(['true', 'false']) active?: 'true' | 'false';
}

export class UpdateUserRoleDto {
  @IsIn([...MANAGEABLE_ROLES]) role!: (typeof MANAGEABLE_ROLES)[number];
}

export class UpdateUserActivationDto {
  @IsBoolean() active!: boolean;
}

export class AuditQueryDto extends PageQueryDto {
  @IsOptional() @IsISO8601() from?: string;
  @IsOptional() @IsISO8601() to?: string;
  /** Filtre sur le type d'élément touché (`user`, `botanical_species`, `insilico_settings`…). */
  @IsOptional() @IsString() @MaxLength(40) entityType?: string;
  @IsOptional() @IsUUID() actorId?: string;
}
