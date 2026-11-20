import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditEventEntity, LocalityEntity } from '../database/entities.js';

@Injectable()
export class LocalitiesRepository {
  constructor(@InjectRepository(LocalityEntity) private readonly repository: Repository<LocalityEntity>, private readonly dataSource: DataSource) {}

  list(includeInactive: boolean): Promise<LocalityEntity[]> {
    return this.repository.find({ where: includeInactive ? {} : { active: true }, order: { position: 'ASC', name: 'ASC' }, take: 500 });
  }

  async findOrFail(id: string): Promise<LocalityEntity> {
    const entity = await this.repository.findOneBy({ id });
    if (!entity) throw new NotFoundException('Locality not found');
    return entity;
  }

  /** Écriture et trace d'audit dans la même transaction; un nom déjà présent (casse ignorée) renvoie 409. */
  async save(entity: LocalityEntity, actorId: string, action: 'created' | 'updated'): Promise<LocalityEntity> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const saved = await manager.save(LocalityEntity, entity);
        await manager.insert(AuditEventEntity, { actorId, entityType: 'locality', entityId: saved.id, action, revision: null });
        return saved;
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505') {
        throw new ConflictException('Locality already exists');
      }
      throw error;
    }
  }
}
