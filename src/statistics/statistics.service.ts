import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { ObservationEntity } from '../database/entities.js';
import { computeFieldStatistics, type FieldStatistics, type StatObservation } from './field-statistics.js';
import type { StatisticsQueryDto } from './statistics.dto.js';
import { StatisticsRepository } from './statistics.repository.js';

export interface StatisticsResponse extends FieldStatistics { scope: 'own' | 'study'; generatedAt: string }

/**
 * Statistiques descriptives (ADR-0023) : toute l'étude pour un réviseur ou un administrateur, ses propres enquêtes
 * pour un collecteur. Le calcul est celui du téléphone (`field-statistics.ts`), appliqué aux données synchronisées.
 */
@Injectable()
export class StatisticsService {
  constructor(private readonly repository: StatisticsRepository) {}

  async compute(user: AuthenticatedUser, filters: StatisticsQueryDto): Promise<StatisticsResponse> {
    const scope = user.role === 'collector' ? 'own' : 'study';
    const { surveys, observations } = await this.repository.load(scope === 'own' ? user.id : null);
    const statistics = computeFieldStatistics(surveys.map((survey) => ({ id: survey.id, locality: survey.locality })), observations.map(statObservation), filters);
    return { scope, generatedAt: new Date().toISOString(), ...statistics };
  }
}

/** Conversion d'une observation en entrée du calcul descriptif ; réutilisée par les rapports (J8.1). */
export function statObservation(entity: ObservationEntity): StatObservation {
  return {
    id: entity.id, surveyId: entity.surveyId, localName: entity.localName, presumedScientificName: entity.presumedScientificName,
    identificationStatus: entity.identificationStatus, validatedSpeciesId: entity.confirmedSpeciesId,
    uses: (entity.uses ?? []).map((use) => ({ plantParts: use.plantParts ?? [], preparationMethods: use.preparationMethods ?? [],
      administrationRoutes: use.administrationRoutes ?? [], mixtureStatus: use.mixtureStatus ?? 'unknown' })),
    sources: (entity.sources ?? []).map((source) => ({ respondentAlias: source.respondentAlias, informantProfile: source.informantProfile ?? 'unknown',
      informantAgeGroup: source.informantAgeGroup ?? 'unknown' })),
    adverseEvents: (entity.adverseEvents ?? []).map((event) => ({ reportedTerm: event.reportedTerm, normalizedTerm: event.normalizedTerm ?? '', normalizationStatus: event.normalizationStatus ?? 'pending', bodySystems: event.bodySystems?.length ? event.bodySystems : [event.bodySystem],
      severity: event.severity, evolution: event.evolution, onsetCategory: event.onsetCategory ?? 'unknown', patientAgeGroup: event.patientAgeGroup ?? 'unknown' })),
  };
}
