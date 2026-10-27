import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { AuditEventEntity, SurveyEntity } from '../database/entities.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

@Injectable()
export class SurveysRepository {
  constructor(@InjectRepository(SurveyEntity) private readonly repository: Repository<SurveyEntity>, private readonly dataSource: DataSource) {}

  findAll(user: AuthenticatedUser): Promise<SurveyEntity[]> {
    const where = user.role === 'collector' ? { ownerId: user.id, deletedAt: IsNull() } : { deletedAt: IsNull() };
    return this.repository.find({ where, order: { serverUpdatedAt: 'DESC' }, take: 200 });
  }

  findById(id: string): Promise<SurveyEntity | null> { return this.repository.findOneBy({ id, deletedAt: IsNull() }); }

  async create(entity: SurveyEntity, actorId: string): Promise<SurveyEntity> {
    try {
      await this.dataSource.transaction(async (manager) => {
        await manager.insert(SurveyEntity, entity);
        await manager.insert(AuditEventEntity, { actorId, entityType: 'survey', entityId: entity.id, action: 'created', revision: entity.revision });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Survey identifier or code already exists');
      throw error;
    }
    return (await this.findById(entity.id))!;
  }

  async update(id: string, expectedRevision: number, changes: Partial<SurveyEntity>, actorId: string): Promise<SurveyEntity | null> {
    return this.dataSource.transaction(async (manager) => {
      const result = await manager.createQueryBuilder().update(SurveyEntity)
        .set({ ...changes, revision: () => 'revision + 1', serverUpdatedAt: () => 'now()' })
        .where('id = :id AND revision = :revision AND deleted_at IS NULL', { id, revision: expectedRevision }).execute();
      if (result.affected !== 1) return null;
      await manager.insert(AuditEventEntity, { actorId, entityType: 'survey', entityId: id, action: 'updated', revision: expectedRevision + 1 });
      return manager.findOneByOrFail(SurveyEntity, { id });
    });
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505';
}
