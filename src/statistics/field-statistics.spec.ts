import { describe, expect, it } from 'vitest';
import { computeFieldStatistics, textKey, type StatObservation } from './field-statistics.js';

// Copie serveur du module partagé (ADR-0023) : mêmes définitions que le téléphone, vérifiées ici aussi.
const observation = (id: string, presumedScientificName: string, terms: string[], validatedSpeciesId: string | null = null): StatObservation => ({
  id, surveyId: 's1', localName: 'Nom local', presumedScientificName, identificationStatus: 'unknown', validatedSpeciesId,
  uses: [{ plantParts: ['leaf'], preparationMethods: ['infusion'], administrationRoutes: ['oral'], mixtureStatus: 'single' }],
  sources: [{ respondentAlias: 'R-1', informantProfile: 'unknown', informantAgeGroup: 'unknown' }],
  adverseEvents: terms.map((reportedTerm) => ({ reportedTerm, normalizedTerm: '', bodySystems: ['digestive'], severity: 'mild', evolution: 'unknown', onsetCategory: 'unknown', patientAgeGroup: 'unknown' })),
});

describe('field statistics (server copy)', () => {
  it('groups verbatims, counts validated species and ranks plants like the frontend', () => {
    expect(textKey('« Mal au ventre ».')).toBe('mal au ventre');
    const stats = computeFieldStatistics([{ id: 's1', locality: 'Bazou' }], [
      observation('o1', 'Combretum micranthum', ['Mal au ventre', '« mal au ventre »'], 'sp-1'),
      observation('o2', 'combretum micranthum', [], 'sp-1'),
      observation('o3', 'Vernonia amygdalina', ['vertiges']),
    ]);
    expect(stats.totals).toMatchObject({ observations: 3, plants: 2, validatedSpecies: 1, respondents: 1, manifestations: 3, associations: 2 });
    expect(stats.frequencies.terms[0]).toMatchObject({ value: 'mal au ventre', count: 2 });
    expect(stats.plants[0]).toMatchObject({ label: 'Combretum micranthum', manifestations: 2, observations: 2 });
    expect(computeFieldStatistics([], [], { bodySystem: 'digestive' }).totals.manifestations).toBe(0);
  });
});
