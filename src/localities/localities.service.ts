import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { LocalityEntity } from '../database/entities.js';
import type { CreateLocalityDto, UpdateLocalityDto } from './locality.dto.js';
import { LocalitiesRepository } from './localities.repository.js';

export interface PublicLocality { id: string; name: string; position: number; active: boolean }

@Injectable()
export class LocalitiesService {
  constructor(private readonly localities: LocalitiesRepository) {}

  async list(includeInactive: boolean): Promise<PublicLocality[]> {
    return (await this.localities.list(includeInactive)).map(publicLocality);
  }

  async create(input: CreateLocalityDto, user: AuthenticatedUser): Promise<PublicLocality> {
    const entity = Object.assign(new LocalityEntity(), { name: input.name.trim(), position: input.position ?? 0, active: true });
    return publicLocality(await this.localities.save(entity, user.id, 'created'));
  }

  /** Une localité n'est jamais supprimée : elle est désactivée, ce qui la retire des suggestions sans perdre l'historique. */
  async update(id: string, input: UpdateLocalityDto, user: AuthenticatedUser): Promise<PublicLocality> {
    const entity = await this.localities.findOrFail(id);
    if (input.name !== undefined) entity.name = input.name.trim();
    if (input.position !== undefined) entity.position = input.position;
    if (input.active !== undefined) entity.active = input.active;
    return publicLocality(await this.localities.save(entity, user.id, 'updated'));
  }
}

function publicLocality(entity: LocalityEntity): PublicLocality {
  return { id: entity.id, name: entity.name, position: entity.position, active: entity.active };
}
