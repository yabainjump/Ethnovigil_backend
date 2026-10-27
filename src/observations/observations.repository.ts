import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { AuditEventEntity, LocationEntity, ObservationEntity, SourceEntity, UseEntity } from '../database/entities.js';

@Injectable()
export class ObservationsRepository {
  constructor(@InjectRepository(ObservationEntity) private readonly repository: Repository<ObservationEntity>, private readonly dataSource: DataSource) {}
  list(surveyId: string): Promise<ObservationEntity[]> {
    return this.repository.find({ where: { surveyId, deletedAt: IsNull() }, relations: { uses: true, sources: true, location: true, photos: true }, order: { serverUpdatedAt: 'DESC' }, take: 500 });
  }
  findById(id: string): Promise<ObservationEntity | null> {
    return this.repository.findOne({ where: { id, deletedAt: IsNull() }, relations: { uses: true, sources: true, location: true, photos: true } });
  }
  async create(entity: ObservationEntity, actorId: string): Promise<ObservationEntity> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const { uses, sources, location, ...observation } = entity;
        await manager.insert(ObservationEntity, observation);
        if (uses.length) await manager.insert(UseEntity, uses);
        if (sources.length) await manager.insert(SourceEntity, sources);
        if (location) await manager.insert(LocationEntity, location);
        await manager.insert(AuditEventEntity, { actorId, entityType: 'observation', entityId: entity.id, action: 'created', revision: 1 });
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505') {
        throw new ConflictException('Observation or child identifier already exists');
      }
      throw error;
    }
    return (await this.findById(entity.id))!;
  }
}
