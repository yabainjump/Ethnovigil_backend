import type { EntityManager } from 'typeorm';
import { AdverseEventEntity, type ObservationEntity, type UseEntity } from '../database/entities.js';
import type { AdverseEventDto, UseDto } from './observation.dto.js';

/** Vérifie la cohérence interne d’un agrégat avant toute écriture (ADR-0019). */
export function aggregateReferenceError(uses: Array<{ id: string }>, adverseEvents: AdverseEventDto[] | undefined): string | null {
  if (!unique(uses.map((item) => item.id))) return 'duplicate_use_id';
  if (!adverseEvents) return null;
  if (!unique(adverseEvents.map((item) => item.id))) return 'duplicate_adverse_event_id';
  const useIds = new Set(uses.map((item) => item.id));
  for (const event of adverseEvents) {
    if (event.relatedUseId && !useIds.has(event.relatedUseId)) return 'unknown_related_use';
    if (!unique(event.concomitantProducts.map((item) => item.id))) return 'duplicate_concomitant_product_id';
    if (event.concomitantStatus !== 'reported' && event.concomitantProducts.length) return 'concomitant_products_without_report';
    if (event.consequences.includes('none') && event.consequences.length > 1) return 'contradictory_consequences';
  }
  return null;
}

/**
 * Construit les lignes d’usage. Un champ structuré absent (client antérieur à J5.1) conserve
 * la valeur de l’usage de même identifiant au lieu de l’effacer.
 */
export function useRows(input: UseDto[], current: UseEntity[] | undefined, observationId: string): Array<Partial<UseEntity>> {
  const previous = new Map((current ?? []).map((item) => [item.id, item]));
  return input.map((item) => {
    const prior = previous.get(item.id);
    return {
      id: item.id, observationId, category: item.category, reportedIndication: item.reportedIndication, plantPart: item.plantPart,
      reportedPreparation: item.reportedPreparation, reportedAdministration: item.reportedAdministration,
      reportedFrequency: item.reportedFrequency, reportedPrecautions: item.reportedPrecautions, notes: item.notes,
      plantParts: item.plantParts ?? prior?.plantParts ?? [],
      preparationMethods: item.preparationMethods ?? prior?.preparationMethods ?? [],
      administrationRoutes: item.administrationRoutes ?? prior?.administrationRoutes ?? [],
      plantQuantity: item.plantQuantity ?? prior?.plantQuantity ?? '',
      preparedQuantity: item.preparedQuantity ?? prior?.preparedQuantity ?? '',
      administeredQuantity: item.administeredQuantity ?? prior?.administeredQuantity ?? '',
      useDuration: item.useDuration ?? prior?.useDuration ?? '',
      doseStatus: item.doseStatus ?? prior?.doseStatus ?? 'not-asked',
    };
  });
}

export function adverseEventRows(input: AdverseEventDto[], observationId: string): Array<Partial<AdverseEventEntity>> {
  return input.map((item, position) => ({
    id: item.id, observationId, relatedUseId: item.relatedUseId ?? null, reportedTerm: item.reportedTerm,
    bodySystem: item.bodySystem, onsetPeriod: item.onsetPeriod, onsetDelay: item.onsetDelay, duration: item.duration,
    perceivedIntensity: item.perceivedIntensity, evolution: item.evolution, plantContinuation: item.plantContinuation,
    rechallenge: item.rechallenge, severity: item.severity, consequences: item.consequences, consequenceNotes: item.consequenceNotes,
    concomitantStatus: item.concomitantStatus,
    concomitantProducts: item.concomitantProducts.map(({ id, type, name, notes }) => ({ id, type, name, notes })),
    otherFactors: item.otherFactors, notes: item.notes, position,
  }));
}

/**
 * Remplace les manifestations d’une observation. `undefined` signifie « clé absente » :
 * les manifestations existantes sont conservées.
 */
export async function replaceAdverseEvents(manager: EntityManager, observationId: string, input: AdverseEventDto[] | undefined): Promise<void> {
  if (input === undefined) return;
  await manager.delete(AdverseEventEntity, { observationId });
  if (input.length) await manager.insert(AdverseEventEntity, adverseEventRows(input, observationId));
}

/**
 * Quand un client antérieur conserve les manifestations (clé absente) mais retire un usage,
 * le lien devient « non précisé » plutôt que de pointer vers un usage disparu.
 */
export async function detachStaleUseLinks(manager: EntityManager, observationId: string, useIds: string[]): Promise<void> {
  await manager.query(
    'UPDATE adverse_events SET related_use_id = NULL WHERE observation_id = $1 AND related_use_id IS NOT NULL AND NOT (related_use_id = ANY($2::uuid[]))',
    [observationId, useIds],
  );
}

export function useSnapshot(item: UseEntity): Record<string, unknown> {
  return {
    id: item.id, category: item.category, reportedIndication: item.reportedIndication, plantPart: item.plantPart,
    reportedPreparation: item.reportedPreparation, reportedAdministration: item.reportedAdministration,
    reportedFrequency: item.reportedFrequency, reportedPrecautions: item.reportedPrecautions, notes: item.notes,
    plantParts: item.plantParts ?? [], preparationMethods: item.preparationMethods ?? [], administrationRoutes: item.administrationRoutes ?? [],
    plantQuantity: item.plantQuantity ?? '', preparedQuantity: item.preparedQuantity ?? '', administeredQuantity: item.administeredQuantity ?? '',
    useDuration: item.useDuration ?? '', doseStatus: item.doseStatus ?? 'not-asked',
  };
}

export function adverseEventSnapshot(item: AdverseEventEntity): Record<string, unknown> {
  return {
    id: item.id, relatedUseId: item.relatedUseId, reportedTerm: item.reportedTerm, bodySystem: item.bodySystem,
    onsetPeriod: item.onsetPeriod, onsetDelay: item.onsetDelay, duration: item.duration, perceivedIntensity: item.perceivedIntensity,
    evolution: item.evolution, plantContinuation: item.plantContinuation, rechallenge: item.rechallenge, severity: item.severity,
    consequences: item.consequences ?? [], consequenceNotes: item.consequenceNotes, concomitantStatus: item.concomitantStatus,
    concomitantProducts: item.concomitantProducts ?? [], otherFactors: item.otherFactors, notes: item.notes,
  };
}

export function sortedAdverseEvents(observation: Pick<ObservationEntity, 'adverseEvents'>): AdverseEventEntity[] {
  return [...(observation.adverseEvents ?? [])].sort((a, b) => a.position - b.position);
}

/** Colonnes propres de l’observation, sans relations, pour une écriture qui ne cascade rien. */
export function observationColumns(entity: ObservationEntity): Partial<ObservationEntity> {
  const columns: Partial<ObservationEntity> = { ...entity };
  delete columns.uses; delete columns.sources; delete columns.location; delete columns.photos; delete columns.adverseEvents; delete columns.survey;
  return columns;
}

function unique(values: string[]): boolean { return new Set(values).size === values.length; }
