import { describe, expect, it } from 'vitest';
import { compareSpecies, investigationSignals, type FieldEvent, type LiteratureAssertion } from './literature-comparison.js';

const event = (observationId: string, termId: string | null, term: string, extra: Partial<FieldEvent> = {}): FieldEvent => ({
  observationId, speciesId: 'sp', link: 'confirmed', plantLabel: 'Combretum micranthum', normalizedTermId: termId, normalizedTerm: term,
  normalizationStatus: termId ? 'accepted' : 'pending', bodySystems: ['digestive'], severity: 'mild', evolution: 'unknown', ...extra,
});
const assertion = (id: string, termId: string | null, term: string, category = 'adverse_effect'): LiteratureAssertion => ({
  id, speciesId: 'sp', category, evidenceNature: 'clinical', statement: `Affirmation ${id}`, population: '', normalizedTermId: termId, normalizedTerm: term,
  bodySystem: 'digestive', sources: [{ title: 'Étude', authors: 'A. Auteur', year: 2020, journal: 'Revue', doi: '10.1/x', url: 'https://doi.org/10.1/x', passage: '', page: '' }],
});
const systems = () => 'digestive';

describe('field/literature comparison (§ 20)', () => {
  it('splits manifestations into both sources, field only and literature only (specification example)', () => {
    const result = compareSpecies([
      event('o1', 'diarrhee', 'Diarrhée'), event('o2', 'diarrhee', 'Diarrhée', { link: 'presumed' }), event('o1', 'vomissements', 'Vomissements'),
      event('o3', 'vertiges', 'Vertiges'), event('o3', null, ''),
    ], [assertion('a1', 'diarrhee', 'Diarrhée'), assertion('a2', 'nausees', 'Nausées'), assertion('a3', 'jaunisse', 'Jaunisse', 'toxicity'),
      assertion('a4', null, ''), assertion('a5', 'fievre', 'Fièvre', 'therapeutic_indication')], systems);
    expect(result.both.map((row) => [row.term, row.fieldCount, row.confirmedCount, row.observations, row.assertions.length])).toEqual([['Diarrhée', 2, 1, 2, 1]]);
    expect(result.fieldOnly.map((row) => row.term)).toEqual(['Vertiges', 'Vomissements']);
    expect(result.literatureOnly.map((row) => row.term)).toEqual(['Jaunisse', 'Nausées']);
    expect(result.literatureUnlinked.map((item) => item.id)).toEqual(['a4']);
    expect(result.field).toMatchObject({ observations: 3, manifestations: 5, notNormalized: 1 });
  });

  it('only flags investigation leads, with cautious wording and explicit thresholds (§ 22)', () => {
    const events = [event('o1', 'diarrhee', 'Diarrhée'), event('o2', 'diarrhee', 'Diarrhée'), event('o3', 'vertiges', 'Vertiges', { bodySystems: ['digestive'], severity: 'severe' })];
    const comparison = compareSpecies(events, [], systems);
    const signals = investigationSignals(events, new Map([['sp', { label: 'Combretum micranthum', comparison }]]), () => 'digestif');
    expect(signals.map((signal) => signal.kind)).toEqual(['serious-outcome', 'frequent-system', 'undocumented-term']);
    expect(signals.every((signal) => !/toxique|cause/i.test(signal.message))).toBe(true);
    expect(signals[1].message).toContain('mérite une investigation complémentaire');
    expect(signals[2]).toMatchObject({ detail: 'Diarrhée', count: 2 });
    expect(investigationSignals([event('o1', 'diarrhee', 'Diarrhée')], new Map(), () => 'digestif')).toEqual([]);
  });
});
