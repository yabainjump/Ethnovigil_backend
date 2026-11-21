import { ConflictException, Injectable, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, type EntityManager } from 'typeorm';
import { AuditEventEntity, NormalizedTermEntity, ObservationEntity, SyncChangeEntity } from '../database/entities.js';
import { observationSnapshot } from '../sync/sync.service.js';

export const MAX_HARMONIZED_EVENTS = 50_000;

export interface StoredEvent { id: string; observationId: string; reportedTerm: string; normalizedTerm: string; normalizationStatus: string }
export interface EventDecision { proposedTerm: string; normalizedTerm: string; normalizedTermId: string | null; normalizationStatus: string }

@Injectable()
export class NormalizationRepository {
  constructor(@InjectRepository(NormalizedTermEntity) private readonly terms: Repository<NormalizedTermEntity>, private readonly dataSource: DataSource) {}

  listTerms(includeInactive: boolean): Promise<NormalizedTermEntity[]> {
    return this.terms.find({ where: includeInactive ? {} : { active: true }, order: { label: 'ASC' }, take: 2000 });
  }

  async findTerm(id: string): Promise<NormalizedTermEntity> {
    const entity = await this.terms.findOneBy({ id });
    if (!entity) throw new NotFoundException('Normalized term not found');
    return entity;
  }

  async saveTerm(entity: NormalizedTermEntity, actorId: string, action: 'created' | 'updated'): Promise<NormalizedTermEntity> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const saved = await manager.save(NormalizedTermEntity, entity);
        await manager.insert(AuditEventEntity, { actorId, entityType: 'normalized_term', entityId: saved.id, action, revision: null });
        return saved;
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: unknown }).code === '23505') throw new ConflictException('Normalized term already exists');
      throw error;
    }
  }

  /** Manifestations des enquêtes et observations non supprimées de toute l'étude. */
  async studyEvents(): Promise<StoredEvent[]> {
    const rows = await this.dataSource.query(`SELECT count(*)::int AS count FROM adverse_events a JOIN observations o ON o.id = a.observation_id
      JOIN surveys s ON s.id = o.survey_id WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL`) as Array<{ count: number }>;
    if (rows[0].count > MAX_HARMONIZED_EVENTS) throw new PayloadTooLargeException('Too many manifestations to harmonize in memory');
    return this.dataSource.query(`SELECT a.id, a.observation_id AS "observationId", a.reported_term AS "reportedTerm", a.normalized_term AS "normalizedTerm",
      a.normalization_status AS "normalizationStatus" FROM adverse_events a JOIN observations o ON o.id = a.observation_id
      JOIN surveys s ON s.id = o.survey_id WHERE o.deleted_at IS NULL AND s.deleted_at IS NULL`) as Promise<StoredEvent[]>;
  }

  /**
   * Applique une décision de réviseur aux manifestations indiquées. Chaque observation touchée change de révision et
   * entre dans le journal de synchronisation (J3.2), pour que les téléphones récupèrent la correction; tout est audité.
   */
  async applyDecision(eventIds: string[], decision: EventDecision, actorId: string): Promise<{ observations: number; manifestations: number }> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(`UPDATE adverse_events SET proposed_term = $2, normalized_term = $3, normalized_term_id = $4, normalization_status = $5,
        normalization_by = 'reviewer' WHERE id = ANY($1::uuid[])`, [eventIds, decision.proposedTerm, decision.normalizedTerm, decision.normalizedTermId, decision.normalizationStatus]);
      const observationIds = (await manager.query('SELECT DISTINCT observation_id AS id FROM adverse_events WHERE id = ANY($1::uuid[])', [eventIds]) as Array<{ id: string }>).map((row) => row.id);
      for (const id of observationIds) await this.publish(manager, id, actorId);
      return { observations: observationIds.length, manifestations: eventIds.length };
    });
  }

  private async publish(manager: EntityManager, observationId: string, actorId: string): Promise<void> {
    await manager.query('UPDATE observations SET revision = revision + 1, server_updated_at = now() WHERE id = $1', [observationId]);
    const observation = await manager.findOneOrFail(ObservationEntity, { where: { id: observationId }, relations: { survey: true, uses: true, sources: true, location: true, photos: true, adverseEvents: true } });
    await manager.save(SyncChangeEntity, Object.assign(new SyncChangeEntity(), { ownerId: observation.survey.ownerId, entityType: 'observation', entityId: observationId,
      action: 'upsert', revision: observation.revision, snapshot: observationSnapshot(observation) }));
    await manager.insert(AuditEventEntity, { actorId, entityType: 'observation', entityId: observationId, action: 'normalization_harmonized', revision: observation.revision });
  }
}
