import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { IsNull, type EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AuditEventEntity, LocationEntity, ObservationEntity, SourceEntity, SurveyEntity, SyncChangeEntity, SyncConflictEntity, UseEntity } from '../database/entities.js';
import { aggregateReferenceError, adverseEventSnapshot, detachStaleUseLinks, fieldSheetError, formNumberTaken, observationColumns, unknownNormalizedTerm, observationFieldSheet, replaceAdverseEvents, sortedAdverseEvents, sourceRows, sourceSnapshot, useRows, useSnapshot } from '../observations/observation-aggregate.js';
import { PushBatchDto, PushOperationDto, SyncObservationPayloadDto, SyncSurveyPayloadDto } from './sync.dto.js';
import { SyncRepository, type OperationResponse } from './sync.repository.js';

@Injectable()
export class SyncService {
  constructor(private readonly repository: SyncRepository) {}

  async push(batch: PushBatchDto, user: AuthenticatedUser): Promise<{ results: OperationResponse[] }> {
    const results: OperationResponse[] = [];
    for (const operation of batch.operations) {
      results.push(await this.repository.processOperation(operation.operationId, user.id, operation.entityType, operation.entityId,
        (manager) => this.apply(manager, operation, user)));
    }
    return { results };
  }

  async pull(user: AuthenticatedUser, cursorText: string | undefined, limitText: string | undefined) {
    const cursor = parseBoundedInteger(cursorText ?? '0', 0, Number.MAX_SAFE_INTEGER, 'cursor');
    const limit = parseBoundedInteger(limitText ?? '100', 1, 500, 'limit');
    const page = await this.repository.pull(user, cursor, limit);
    return {
      changes: page.changes.map((change) => ({ sequence: change.sequence, entityType: change.entityType, entityId: change.entityId,
        action: change.action, revision: change.revision, snapshot: change.snapshot, changedAt: change.createdAt.toISOString() })),
      nextCursor: page.nextCursor, hasMore: page.hasMore,
    };
  }

  private async apply(manager: EntityManager, operation: PushOperationDto, user: AuthenticatedUser): Promise<OperationResponse> {
    if (operation.action === 'delete') return this.applyDelete(manager, operation, user);
    return operation.entityType === 'survey'
      ? this.applySurvey(manager, operation, user)
      : this.applyObservation(manager, operation, user);
  }

  private async applySurvey(manager: EntityManager, operation: PushOperationDto, user: AuthenticatedUser): Promise<OperationResponse> {
    const payload = await validatePayload(SyncSurveyPayloadDto, operation.payload);
    if (!payload || payload.id !== operation.entityId) return rejected(operation, 'invalid_payload');
    const current = await manager.findOneBy(SurveyEntity, { id: operation.entityId });
    if (current && current.ownerId !== user.id && user.role !== 'admin') return rejected(operation, 'forbidden');
    if (!current && operation.baseRevision !== 0) return rejected(operation, 'server_missing');
    if (current && current.revision !== operation.baseRevision) return this.conflict(manager, operation, user, current.revision, surveySnapshot(current));
    const revision = current ? current.revision + 1 : 1;
    const entity = current ?? new SurveyEntity();
    Object.assign(entity, {
      id: payload.id, code: payload.code, ownerId: current?.ownerId ?? user.id, title: payload.title.trim(),
      investigatorName: payload.investigatorName.trim(), region: payload.region.trim(), department: payload.department.trim(),
      subdivision: payload.subdivision.trim(), locality: payload.locality.trim(), objective: payload.objective,
      generalNotes: payload.generalNotes, status: payload.status, revision, legacyId: payload.legacyId ?? null,
      clientCreatedAt: new Date(payload.createdAt), clientUpdatedAt: new Date(payload.updatedAt), deletedAt: null,
    });
    await manager.save(SurveyEntity, entity);
    const snapshot = surveySnapshot(entity);
    await this.recordChange(manager, user.id, operation, revision, snapshot);
    return accepted(operation, revision, snapshot);
  }

  private async applyObservation(manager: EntityManager, operation: PushOperationDto, user: AuthenticatedUser): Promise<OperationResponse> {
    const payload = await validatePayload(SyncObservationPayloadDto, operation.payload);
    if (!payload || payload.id !== operation.entityId) return rejected(operation, 'invalid_payload');
    const referenceError = aggregateReferenceError(payload.uses, payload.adverseEvents) ?? fieldSheetError(payload);
    if (referenceError) return rejected(operation, referenceError);
    const parent = await manager.findOneBy(SurveyEntity, { id: payload.surveyId });
    if (!parent || parent.deletedAt) return rejected(operation, 'parent_missing');
    if (parent.ownerId !== user.id && user.role !== 'admin') return rejected(operation, 'forbidden');
    const current = await manager.findOne(ObservationEntity, { where: { id: operation.entityId }, relations: { uses: true, sources: true, location: true, photos: true, adverseEvents: true } });
    if (current && current.surveyId !== payload.surveyId) return rejected(operation, 'immutable_parent');
    if (!current && operation.baseRevision !== 0) return rejected(operation, 'server_missing');
    if (current && current.revision !== operation.baseRevision) return this.conflict(manager, operation, user, current.revision, observationSnapshot(current));
    if (await formNumberTaken(manager, payload.surveyId, payload.formNumber, payload.id)) return rejected(operation, 'duplicate_form_number');
    if (await unknownNormalizedTerm(manager, payload.adverseEvents)) return rejected(operation, 'unknown_normalized_term');
    const revision = current ? current.revision + 1 : 1;
    const entity = current ?? new ObservationEntity();
    const fieldSheet = observationFieldSheet(payload, current);
    Object.assign(entity, {
      id: payload.id, surveyId: payload.surveyId, localName: payload.localName, localNameLanguage: payload.localNameLanguage,
      presumedScientificName: payload.presumedScientificName, botanicalFamily: payload.botanicalFamily,
      otherLocalNames: payload.otherLocalNames, identificationCertainty: payload.identificationCertainty,
      identificationStatus: payload.identificationStatus, identificationNotes: payload.identificationNotes, lifeForm: payload.lifeForm,
      generalDescription: payload.generalDescription, leavesDescription: payload.leavesDescription,
      flowersDescription: payload.flowersDescription, fruitsDescription: payload.fruitsDescription,
      barkOrStemDescription: payload.barkOrStemDescription, rootsDescription: payload.rootsDescription,
      observedHabitat: payload.observedHabitat, plantCondition: payload.plantCondition, additionalNotes: payload.additionalNotes,
      plantOrigins: payload.plantOrigins ?? current?.plantOrigins ?? [], ...fieldSheet,
      // J11 (ADR-0035), point 14 : un client qui ignore le champ ne retire pas un accord déjà donné, et ne peut pas
      // non plus en inventer un. Retirer l'accord demande donc d'envoyer `false`, explicitement.
      aiPhotoConsent: payload.aiPhotoConsent ?? current?.aiPhotoConsent ?? false,
      revision, legacyId: payload.legacyId ?? null, clientCreatedAt: new Date(payload.createdAt),
      clientUpdatedAt: new Date(payload.updatedAt), deletedAt: null,
    });
    const previousUses = current?.uses; const previousSources = current?.sources; const previousEvents = current?.adverseEvents;
    await manager.save(ObservationEntity, observationColumns(entity));
    await replaceAdverseEvents(manager, entity.id, payload.adverseEvents, previousEvents);
    await manager.delete(UseEntity, { observationId: entity.id });
    await manager.delete(SourceEntity, { observationId: entity.id });
    await manager.delete(LocationEntity, { observationId: entity.id });
    if (payload.uses.length) await manager.insert(UseEntity, useRows(payload.uses, previousUses, entity.id));
    if (payload.adverseEvents === undefined) await detachStaleUseLinks(manager, entity.id, payload.uses.map((item) => item.id));
    if (payload.sources.length) await manager.insert(SourceEntity, sourceRows(payload.sources, previousSources, entity.id));
    if (payload.location) await manager.insert(LocationEntity, { ...payload.location, observationId: entity.id, capturedAt: new Date(payload.location.capturedAt), accuracy: payload.location.accuracy ?? null, altitude: payload.location.altitude ?? null });
    const hydrated = await manager.findOneOrFail(ObservationEntity, { where: { id: entity.id }, relations: { uses: true, sources: true, location: true, photos: true, adverseEvents: true } });
    const snapshot = observationSnapshot(hydrated);
    await this.recordChange(manager, parent.ownerId, operation, revision, snapshot);
    return accepted(operation, revision, snapshot);
  }

  private async applyDelete(manager: EntityManager, operation: PushOperationDto, user: AuthenticatedUser): Promise<OperationResponse> {
    if (Object.keys(operation.payload).length) return rejected(operation, 'delete_payload_must_be_empty');
    const entity = operation.entityType === 'survey'
      ? await manager.findOneBy(SurveyEntity, { id: operation.entityId })
      : await manager.findOne(ObservationEntity, { where: { id: operation.entityId }, relations: { survey: true } });
    if (!entity) return rejected(operation, 'server_missing');
    const ownerId = entity instanceof SurveyEntity ? entity.ownerId : entity.survey.ownerId;
    if (ownerId !== user.id && user.role !== 'admin') return rejected(operation, 'forbidden');
    if (entity.revision !== operation.baseRevision) {
      const snapshot = entity instanceof SurveyEntity ? surveySnapshot(entity) : observationSnapshot(entity);
      return this.conflict(manager, operation, user, entity.revision, snapshot);
    }
    if (entity instanceof SurveyEntity) {
      const childCount = await manager.countBy(ObservationEntity, { surveyId: entity.id, deletedAt: IsNull() });
      if (childCount) return rejected(operation, 'survey_not_empty');
    }
    entity.revision += 1; entity.deletedAt = new Date();
    await manager.save(entity instanceof SurveyEntity ? SurveyEntity : ObservationEntity, entity);
    await this.recordChange(manager, ownerId, operation, entity.revision, null);
    return accepted(operation, entity.revision);
  }

  private async conflict(manager: EntityManager, operation: PushOperationDto, user: AuthenticatedUser, revision: number, serverSnapshot: Record<string, unknown>): Promise<OperationResponse> {
    await manager.save(SyncConflictEntity, Object.assign(new SyncConflictEntity(), {
      operationId: operation.operationId, userId: user.id, entityType: operation.entityType, entityId: operation.entityId,
      clientBaseRevision: operation.baseRevision, serverRevision: revision, localSnapshot: operation.payload, serverSnapshot,
    }));
    return { ...base(operation), status: 'conflict', code: 'revision_conflict', serverRevision: revision, serverSnapshot };
  }

  private async recordChange(manager: EntityManager, ownerId: string, operation: PushOperationDto, revision: number, snapshot: Record<string, unknown> | null): Promise<void> {
    await manager.save(SyncChangeEntity, Object.assign(new SyncChangeEntity(), { ownerId, entityType: operation.entityType, entityId: operation.entityId, action: operation.action, revision, snapshot }));
    await manager.insert(AuditEventEntity, { actorId: ownerId, entityType: operation.entityType, entityId: operation.entityId, action: `sync_${operation.action}`, revision });
  }
}

function base(operation: PushOperationDto) { return { operationId: operation.operationId, entityType: operation.entityType, entityId: operation.entityId }; }
function accepted(operation: PushOperationDto, serverRevision: number, serverSnapshot?: Record<string, unknown>): OperationResponse { return { ...base(operation), status: 'accepted', serverRevision, ...(serverSnapshot ? { serverSnapshot } : {}) }; }
function rejected(operation: PushOperationDto, code: string): OperationResponse { return { ...base(operation), status: 'rejected', code }; }

async function validatePayload<T extends object>(type: new () => T, source: Record<string, unknown>): Promise<T | null> {
  const value = plainToInstance(type, source);
  const errors = await validate(value, { whitelist: true, forbidNonWhitelisted: true, stopAtFirstError: true });
  return errors.length ? null : value;
}

function surveySnapshot(entity: SurveyEntity): Record<string, unknown> {
  return { id: entity.id, code: entity.code, title: entity.title, investigatorName: entity.investigatorName,
    region: entity.region, department: entity.department, subdivision: entity.subdivision, locality: entity.locality,
    objective: entity.objective, generalNotes: entity.generalNotes, status: entity.status, revision: entity.revision,
    createdAt: entity.clientCreatedAt.toISOString(), updatedAt: entity.clientUpdatedAt.toISOString(), legacyId: entity.legacyId };
}

export function observationSnapshot(entity: ObservationEntity): Record<string, unknown> {
  return { id: entity.id, surveyId: entity.surveyId, createdAt: entity.clientCreatedAt.toISOString(), updatedAt: entity.clientUpdatedAt.toISOString(),
    localName: entity.localName, localNameLanguage: entity.localNameLanguage, presumedScientificName: entity.presumedScientificName,
    botanicalFamily: entity.botanicalFamily, otherLocalNames: entity.otherLocalNames, identificationCertainty: entity.identificationCertainty,
    identificationStatus: entity.identificationStatus, identificationNotes: entity.identificationNotes, lifeForm: entity.lifeForm,
    generalDescription: entity.generalDescription, leavesDescription: entity.leavesDescription, flowersDescription: entity.flowersDescription,
    fruitsDescription: entity.fruitsDescription, barkOrStemDescription: entity.barkOrStemDescription, rootsDescription: entity.rootsDescription,
    observedHabitat: entity.observedHabitat, plantCondition: entity.plantCondition, additionalNotes: entity.additionalNotes,
    revision: entity.revision, legacyId: entity.legacyId, plantOrigins: entity.plantOrigins ?? [],
    formNumber: entity.formNumber ?? '', harvestPlaces: entity.harvestPlaces ?? [], harvestVillage: entity.harvestVillage ?? '',
    harvestSeason: entity.harvestSeason ?? 'unknown', harvestMonth: entity.harvestMonth ?? null,
    aiPhotoConsent: entity.aiPhotoConsent ?? false,
    uses: (entity.uses ?? []).map(useSnapshot),
    adverseEvents: sortedAdverseEvents(entity).map(adverseEventSnapshot),
    sources: (entity.sources ?? []).map(sourceSnapshot),
    location: entity.location ? { latitude: entity.location.latitude, longitude: entity.location.longitude, accuracy: entity.location.accuracy ?? undefined, altitude: entity.location.altitude ?? undefined, capturedAt: entity.location.capturedAt.toISOString(), acquisitionMode: entity.location.acquisitionMode, notes: entity.location.notes } : undefined };
}

function parseBoundedInteger(value: string, minimum: number, maximum: number, name: string): number {
  if (!/^\d+$/.test(value)) throw new BadRequestException(`${name} must be an integer`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) throw new BadRequestException(`${name} is out of range`);
  return parsed;
}
