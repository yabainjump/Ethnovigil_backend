import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { observationColumns } from './observation-aggregate.js';
import { AdverseEventEntity, AuditEventEntity, LocationEntity, ObservationEntity, SourceEntity, UseEntity } from '../database/entities.js';

@Injectable()
export class ObservationsRepository {
  constructor(@InjectRepository(ObservationEntity) private readonly repository: Repository<ObservationEntity>, private readonly dataSource: DataSource) {}
  list(surveyId: string): Promise<ObservationEntity[]> {
    return this.repository.find({ where: { surveyId, deletedAt: IsNull() }, relations: { uses: true, sources: true, location: true, photos: true, adverseEvents: true }, order: { serverUpdatedAt: 'DESC' }, take: 500 });
  }
  findById(id: string): Promise<ObservationEntity | null> {
    return this.repository.findOne({ where: { id, deletedAt: IsNull() }, relations: { uses: true, sources: true, location: true, photos: true, adverseEvents: true } });
  }
  async create(entity: ObservationEntity, actorId: string): Promise<ObservationEntity> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const { uses, sources, location, adverseEvents } = entity;
        await manager.insert(ObservationEntity, observationColumns(entity));
        if (uses.length) await manager.insert(UseEntity, uses);
        if (adverseEvents.length) await manager.insert(AdverseEventEntity, adverseEvents);
        if (sources.length) await manager.insert(SourceEntity, sources);
        if (location) await manager.insert(LocationEntity, location);
        await manager.insert(AuditEventEntity, { actorId, entityType: 'observation', entityId: entity.id, action: 'created', revision: 1 });
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505') {
        throw new ConflictException('Observation or child identifier already exists');
      }
      // Clé étrangère : seul `normalized_term_id` peut référencer une ligne absente (ADR-0024).
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23503') {
        throw new BadRequestException('unknown_normalized_term');
      }
      throw error;
    }
    return (await this.findById(entity.id))!;
  }
}
