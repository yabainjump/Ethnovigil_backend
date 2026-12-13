import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { LocalityEntity } from '../database/entities.js';
import { AREA_KINDS, type AreaKind, parentKindOf } from './area-kinds.js';
import type { CreateLocalityDto, UpdateLocalityDto } from './locality.dto.js';
import { LocalitiesRepository } from './localities.repository.js';

export interface PublicLocality { id: string; name: string; position: number; active: boolean; kind: AreaKind; parentId: string | null }

@Injectable()
export class LocalitiesService {
  constructor(private readonly localities: LocalitiesRepository) {}

  /** Rendu dans l'ordre du découpage — régions, départements, arrondissements, localités — puis par position. */
  async list(includeInactive: boolean): Promise<PublicLocality[]> {
    return (await this.localities.list(includeInactive)).map(publicLocality)
      .sort((left, right) => AREA_KINDS.indexOf(left.kind) - AREA_KINDS.indexOf(right.kind)
        || left.position - right.position || left.name.localeCompare(right.name, 'fr'));
  }

  async create(input: CreateLocalityDto, user: AuthenticatedUser): Promise<PublicLocality> {
    const kind = (input.kind ?? 'locality') as AreaKind;
    const parentId = await this.checkedParent(kind, input.parentId ?? null);
    const entity = Object.assign(new LocalityEntity(), { name: input.name.trim(), position: input.position ?? 0, active: true, kind, parentId });
    return publicLocality(await this.localities.save(entity, user.id, 'created'));
  }

  /** Une localité n'est jamais supprimée : elle est désactivée, ce qui la retire des suggestions sans perdre l'historique. */
  async update(id: string, input: UpdateLocalityDto, user: AuthenticatedUser): Promise<PublicLocality> {
    const entity = await this.localities.findOrFail(id);
    if (input.name !== undefined) entity.name = input.name.trim();
    if (input.position !== undefined) entity.position = input.position;
    if (input.active !== undefined) entity.active = input.active;
    if (input.parentId !== undefined) entity.parentId = await this.checkedParent(entity.kind as AreaKind, input.parentId);
    return publicLocality(await this.localities.save(entity, user.id, 'updated'));
  }

  /**
   * Le rattachement est vérifié ici, et pas seulement en base : un arrondissement se range sous un département,
   * jamais sous une région ni sous une autre localité, et une région n'a pas de parent du tout. Le message reste
   * général ; il ne dit pas ce que contient la table.
   */
  private async checkedParent(kind: AreaKind, parentId: string | null): Promise<string | null> {
    const expected = parentKindOf(kind);
    if (!expected) {
      if (parentId) throw new BadRequestException('area_region_has_no_parent');
      return null;
    }
    if (!parentId) return null;
    const parent = await this.localities.findOrFail(parentId);
    if (parent.kind !== expected) throw new BadRequestException('area_parent_wrong_level');
    return parent.id;
  }
}

function publicLocality(entity: LocalityEntity): PublicLocality {
  const kind = AREA_KINDS.includes(entity.kind as AreaKind) ? (entity.kind as AreaKind) : 'locality';
  return { id: entity.id, name: entity.name, position: entity.position, active: entity.active, kind, parentId: entity.parentId ?? null };
}
