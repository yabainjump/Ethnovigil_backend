import type { EntityManager } from 'typeorm';
import { AdverseEventEntity, type ObservationEntity, type SourceEntity, type UseEntity } from '../database/entities.js';
import { AGE_LIMITS, ageGroupConsistent, type AgeUnit } from './age-groups.js';
import type { AdverseEventDto, CreateObservationDto, SourceDto, UseDto } from './observation.dto.js';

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
 * Cohérence des champs de la fiche terrain J5.3 (ADR-0021). Seules les clés présentes sont contrôlées :
 * un client J5 qui ne les envoie pas n’est jamais rejeté pour elles.
 */
export function fieldSheetError(input: Pick<CreateObservationDto, 'uses' | 'sources' | 'adverseEvents'>): string | null {
  for (const use of input.uses) {
    if (use.mixtureStatus !== undefined && use.mixtureStatus !== 'mixture'
      && (use.mixturePlants || use.mixtureSubstances?.length || (use.mixtureFrequency ?? 'unknown') !== 'unknown')) return 'mixture_details_without_mixture';
  }
  for (const source of input.sources) {
    if (source.informantAgeGroup !== undefined && !ageGroupConsistent(source.informantAgeYears, 'years', source.informantAgeGroup)) return 'inconsistent_age_group';
    if ((source.pregnancyAdvicePlants && source.pregnancyAdvice !== 'yes') || (source.childAdvicePlants && source.childAdvice !== 'yes')) return 'advice_plants_without_yes';
  }
  for (const event of input.adverseEvents ?? []) {
    if (event.bodySystems?.includes('unclassified') && event.bodySystems.length > 1) return 'contradictory_body_systems';
    if (event.bodySystems !== undefined && event.bodySystem !== (event.bodySystems[0] ?? 'unclassified')) return 'inconsistent_body_system';
    const unit = (event.patientAgeUnit ?? 'years') as AgeUnit;
    if (event.patientAgeValue !== undefined && event.patientAgeValue !== null && event.patientAgeValue > AGE_LIMITS[unit]) return 'invalid_patient_age';
    if (event.patientAgeGroup !== undefined && !ageGroupConsistent(event.patientAgeValue, unit, event.patientAgeGroup)) return 'inconsistent_age_group';
    if (event.pregnancyMonth !== undefined && event.pregnancyMonth !== null && event.pregnancy !== 'yes') return 'pregnancy_month_without_pregnancy';
    if (event.normalizationStatus !== undefined && !normalizationConsistent(event)) return 'inconsistent_normalization';
  }
  return null;
}

/** Mêmes règles que la contrainte `adverse_events_normalization_consistency` (ADR-0024). */
function normalizationConsistent(event: AdverseEventDto): boolean {
  const term = (event.normalizedTerm ?? '').trim(); const id = event.normalizedTermId ?? null; const actor = event.normalizationBy ?? 'none';
  if (event.normalizationStatus === 'pending') return !term && !id && actor === 'none';
  if (event.normalizationStatus === 'refused') return !term && !id && actor !== 'none';
  return Boolean(term) && actor !== 'none';
}

/** Identifiants de termes normalisés inconnus du dictionnaire, vérifiés avant écriture pour renvoyer un rejet explicite. */
export async function unknownNormalizedTerm(manager: EntityManager, events: AdverseEventDto[] | undefined): Promise<boolean> {
  const ids = [...new Set((events ?? []).map((event) => event.normalizedTermId).filter((id): id is string => Boolean(id)))];
  if (!ids.length) return false;
  const rows = await manager.query('SELECT count(*)::int AS count FROM normalized_terms WHERE id = ANY($1::uuid[])', [ids]) as Array<{ count: number }>;
  return rows[0].count !== ids.length;
}

/** Valeur reçue, sinon valeur serveur existante, sinon valeur neutre : une clé absente n’efface rien. */
function kept<T>(value: T | undefined, prior: T | undefined, fallback: T): T {
  return value !== undefined ? value : prior !== undefined ? prior : fallback;
}

/** Colonnes J5.3 de l’observation, en conservant les valeurs serveur pour un client antérieur. */
export function observationFieldSheet(input: Partial<CreateObservationDto>, current: ObservationEntity | null | undefined): Partial<ObservationEntity> {
  return {
    formNumber: kept(input.formNumber?.trim(), current?.formNumber, ''),
    harvestPlaces: kept(input.harvestPlaces, current?.harvestPlaces, []),
    harvestVillage: kept(input.harvestVillage, current?.harvestVillage, ''),
    harvestSeason: kept(input.harvestSeason, current?.harvestSeason, 'unknown'),
    harvestMonth: kept(input.harvestMonth, current?.harvestMonth, null),
  };
}

/** Lignes de source : les champs de l’informateur absents conservent la valeur de la source de même identifiant. */
export function sourceRows(input: SourceDto[], current: SourceEntity[] | undefined, observationId: string): Array<Partial<SourceEntity>> {
  const previous = new Map((current ?? []).map((item) => [item.id, item]));
  return input.map((item) => {
    const prior = previous.get(item.id);
    return {
      id: item.id, observationId, type: item.type, respondentAlias: item.respondentAlias, collectedAt: new Date(item.collectedAt), consent: item.consent,
      provenanceNotes: item.provenanceNotes,
      informantProfile: kept(item.informantProfile, prior?.informantProfile, 'unknown'),
      informantSex: kept(item.informantSex, prior?.informantSex, 'unknown'),
      informantAgeYears: kept(item.informantAgeYears, prior?.informantAgeYears, null),
      informantAgeGroup: kept(item.informantAgeGroup, prior?.informantAgeGroup, 'unknown'),
      pregnancyAdvice: kept(item.pregnancyAdvice, prior?.pregnancyAdvice, 'not-asked'),
      pregnancyAdvicePlants: kept(item.pregnancyAdvicePlants, prior?.pregnancyAdvicePlants, ''),
      childAdvice: kept(item.childAdvice, prior?.childAdvice, 'not-asked'),
      childAdvicePlants: kept(item.childAdvicePlants, prior?.childAdvicePlants, ''),
    };
  });
}

export function sourceSnapshot(item: SourceEntity): Record<string, unknown> {
  return {
    id: item.id, type: item.type, respondentAlias: item.respondentAlias, collectedAt: item.collectedAt.toISOString(), consent: item.consent,
    provenanceNotes: item.provenanceNotes, informantProfile: item.informantProfile ?? 'unknown', informantSex: item.informantSex ?? 'unknown',
    informantAgeYears: item.informantAgeYears ?? null, informantAgeGroup: item.informantAgeGroup ?? 'unknown',
    pregnancyAdvice: item.pregnancyAdvice ?? 'not-asked', pregnancyAdvicePlants: item.pregnancyAdvicePlants ?? '',
    childAdvice: item.childAdvice ?? 'not-asked', childAdvicePlants: item.childAdvicePlants ?? '',
  };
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
      administeredAmount: kept(item.administeredAmount, prior?.administeredAmount, null),
      administeredUnit: kept(item.administeredUnit, prior?.administeredUnit, 'unknown'),
      useDuration: item.useDuration ?? prior?.useDuration ?? '',
      doseStatus: item.doseStatus ?? prior?.doseStatus ?? 'not-asked',
      mixtureStatus: kept(item.mixtureStatus, prior?.mixtureStatus, 'unknown'),
      mixturePlants: kept(item.mixturePlants, prior?.mixturePlants, ''),
      mixtureSubstances: kept(item.mixtureSubstances, prior?.mixtureSubstances, []),
      mixtureFrequency: kept(item.mixtureFrequency, prior?.mixtureFrequency, 'unknown'),
    };
  });
}

/**
 * Systèmes touchés : un client J5 n’envoie que `bodySystem`. Si ce choix unique n’a pas changé, la liste serveur est
 * conservée; sinon elle est remplacée par ce seul système.
 */
function bodySystemsOf(item: AdverseEventDto, prior: AdverseEventEntity | undefined): string[] {
  if (item.bodySystems !== undefined) return item.bodySystems;
  if (prior && prior.bodySystem === item.bodySystem) return prior.bodySystems ?? [];
  return item.bodySystem === 'unclassified' ? [] : [item.bodySystem];
}

export function adverseEventRows(input: AdverseEventDto[], observationId: string, current?: AdverseEventEntity[]): Array<Partial<AdverseEventEntity>> {
  const previous = new Map((current ?? []).map((item) => [item.id, item]));
  return input.map((item, position) => {
    const prior = previous.get(item.id);
    return {
    id: item.id, observationId, relatedUseId: item.relatedUseId ?? null, reportedTerm: item.reportedTerm,
    bodySystem: item.bodySystem, bodySystems: bodySystemsOf(item, prior), onsetPeriod: item.onsetPeriod, onsetDelay: item.onsetDelay, duration: item.duration,
    perceivedIntensity: item.perceivedIntensity, evolution: item.evolution, plantContinuation: item.plantContinuation,
    rechallenge: item.rechallenge, severity: item.severity, consequences: item.consequences, consequenceNotes: item.consequenceNotes,
    concomitantStatus: item.concomitantStatus,
    concomitantProducts: item.concomitantProducts.map(({ id, type, name, notes }) => ({ id, type, name, notes })),
    otherFactors: item.otherFactors, notes: item.notes, position,
    onsetCategory: kept(item.onsetCategory, prior?.onsetCategory, 'unknown'),
    doseAtEvent: kept(item.doseAtEvent, prior?.doseAtEvent, ''),
    doseAtEventAmount: kept(item.doseAtEventAmount, prior?.doseAtEventAmount, null),
    doseAtEventUnit: kept(item.doseAtEventUnit, prior?.doseAtEventUnit, 'unknown'),
    doseComparison: kept(item.doseComparison, prior?.doseComparison, 'unknown'),
    intakesBeforeEvent: kept(item.intakesBeforeEvent, prior?.intakesBeforeEvent, null),
    treatmentDurationDays: kept(item.treatmentDurationDays, prior?.treatmentDurationDays, null),
    patientAgeValue: kept(item.patientAgeValue, prior?.patientAgeValue, null),
    patientAgeUnit: kept(item.patientAgeUnit, prior?.patientAgeUnit, 'years'),
    patientAgeGroup: kept(item.patientAgeGroup, prior?.patientAgeGroup, 'unknown'),
    pregnancy: kept(item.pregnancy, prior?.pregnancy, 'unknown'),
    pregnancyMonth: kept(item.pregnancyMonth, prior?.pregnancyMonth, null),
    breastfeeding: kept(item.breastfeeding, prior?.breastfeeding, 'unknown'),
    proposedTerm: kept(item.proposedTerm?.trim(), prior?.proposedTerm, ''),
    normalizedTerm: kept(item.normalizedTerm?.trim(), prior?.normalizedTerm, ''),
    normalizedTermId: kept(item.normalizedTermId, prior?.normalizedTermId, null),
    normalizationStatus: kept(item.normalizationStatus, prior?.normalizationStatus, 'pending'),
    normalizationBy: kept(item.normalizationBy, prior?.normalizationBy, 'none'),
    };
  });
}

/**
 * Remplace les manifestations d’une observation. `undefined` signifie « clé absente » :
 * les manifestations existantes sont conservées.
 */
export async function replaceAdverseEvents(manager: EntityManager, observationId: string, input: AdverseEventDto[] | undefined, current?: AdverseEventEntity[]): Promise<void> {
  if (input === undefined) return;
  await manager.delete(AdverseEventEntity, { observationId });
  if (input.length) await manager.insert(AdverseEventEntity, adverseEventRows(input, observationId, current));
}

/** Le numéro de fiche papier est unique dans une enquête, sans tenir compte de la casse (index partiel PostgreSQL). */
export async function formNumberTaken(manager: EntityManager, surveyId: string, formNumber: string | undefined, observationId: string): Promise<boolean> {
  const value = formNumber?.trim();
  if (!value) return false;
  const rows = await manager.query(
    `SELECT 1 FROM observations WHERE survey_id = $1 AND lower(form_number) = lower($2) AND deleted_at IS NULL AND id <> $3 LIMIT 1`,
    [surveyId, value, observationId],
  ) as unknown[];
  return rows.length > 0;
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
    administeredAmount: item.administeredAmount ?? null, administeredUnit: item.administeredUnit ?? 'unknown',
    useDuration: item.useDuration ?? '', doseStatus: item.doseStatus ?? 'not-asked',
    mixtureStatus: item.mixtureStatus ?? 'unknown', mixturePlants: item.mixturePlants ?? '', mixtureSubstances: item.mixtureSubstances ?? [],
    mixtureFrequency: item.mixtureFrequency ?? 'unknown',
  };
}

export function adverseEventSnapshot(item: AdverseEventEntity): Record<string, unknown> {
  return {
    id: item.id, relatedUseId: item.relatedUseId, reportedTerm: item.reportedTerm, bodySystem: item.bodySystem,
    onsetPeriod: item.onsetPeriod, onsetDelay: item.onsetDelay, duration: item.duration, perceivedIntensity: item.perceivedIntensity,
    evolution: item.evolution, plantContinuation: item.plantContinuation, rechallenge: item.rechallenge, severity: item.severity,
    consequences: item.consequences ?? [], consequenceNotes: item.consequenceNotes, concomitantStatus: item.concomitantStatus,
    concomitantProducts: item.concomitantProducts ?? [], otherFactors: item.otherFactors, notes: item.notes,
    bodySystems: item.bodySystems ?? [], onsetCategory: item.onsetCategory ?? 'unknown', doseAtEvent: item.doseAtEvent ?? '',
    doseAtEventAmount: item.doseAtEventAmount ?? null, doseAtEventUnit: item.doseAtEventUnit ?? 'unknown',
    doseComparison: item.doseComparison ?? 'unknown', intakesBeforeEvent: item.intakesBeforeEvent ?? null,
    treatmentDurationDays: item.treatmentDurationDays ?? null, patientAgeValue: item.patientAgeValue ?? null,
    patientAgeUnit: item.patientAgeUnit ?? 'years', patientAgeGroup: item.patientAgeGroup ?? 'unknown', pregnancy: item.pregnancy ?? 'unknown',
    pregnancyMonth: item.pregnancyMonth ?? null, breastfeeding: item.breastfeeding ?? 'unknown',
    proposedTerm: item.proposedTerm ?? '', normalizedTerm: item.normalizedTerm ?? '', normalizedTermId: item.normalizedTermId ?? null,
    normalizationStatus: item.normalizationStatus ?? 'pending', normalizationBy: item.normalizationBy ?? 'none',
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
