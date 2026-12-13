import { describe, expect, it } from 'vitest';
import type { AdverseEventEntity, ObservationEntity, SourceEntity, UseEntity } from '../database/entities.js';
import { ageGroupConsistent, ageGroupsFor } from './age-groups.js';
import { aggregateReferenceError, adverseEventRows, fieldSheetError, observationFieldSheet, sourceRows, useRows } from './observation-aggregate.js';
import type { AdverseEventDto, SourceDto, UseDto } from './observation.dto.js';

const use = (id: string, extra: Partial<UseDto> = {}): UseDto => ({
  id, category: 'medicinal', reportedIndication: '', plantPart: '', reportedPreparation: '', reportedAdministration: '',
  reportedFrequency: '', reportedPrecautions: '', notes: '', ...extra,
});
const event = (extra: Partial<AdverseEventDto> = {}): AdverseEventDto => ({
  id: 'e1', relatedUseId: null, reportedTerm: 'vertiges', bodySystem: 'neurological', onsetPeriod: '', onsetDelay: '', duration: '',
  perceivedIntensity: '', evolution: 'unknown', plantContinuation: 'unknown', rechallenge: 'unknown', severity: 'unknown',
  consequences: [], consequenceNotes: '', concomitantStatus: 'unknown', concomitantProducts: [], otherFactors: '', notes: '', ...extra,
});

describe('observation aggregate rules', () => {
  it('accepts a consistent aggregate and legacy payloads without adverse events', () => {
    expect(aggregateReferenceError([use('u1')], [event({ relatedUseId: 'u1' })])).toBeNull();
    expect(aggregateReferenceError([use('u1')], undefined)).toBeNull();
  });

  it('rejects dangling, duplicated or contradictory references', () => {
    expect(aggregateReferenceError([use('u1')], [event({ relatedUseId: 'u2' })])).toBe('unknown_related_use');
    expect(aggregateReferenceError([use('u1'), use('u1')], [])).toBe('duplicate_use_id');
    expect(aggregateReferenceError([], [event(), event()])).toBe('duplicate_adverse_event_id');
    expect(aggregateReferenceError([], [event({ consequences: ['none', 'hospitalization'] })])).toBe('contradictory_consequences');
    expect(aggregateReferenceError([], [event({ concomitantStatus: 'none', concomitantProducts: [{ id: 'p', type: 'food', name: 'lait', notes: '' }] })]))
      .toBe('concomitant_products_without_report');
  });

  it('keeps structured use fields when a legacy client omits them, but applies explicit values', () => {
    const current = [{ id: 'u1', plantParts: ['leaf'], preparationMethods: ['infusion'], administrationRoutes: ['oral'], plantQuantity: '2 feuilles',
      preparedQuantity: '', administeredQuantity: '', useDuration: '', doseStatus: 'partial' } as unknown as UseEntity];
    expect(useRows([use('u1')], current, 'o1')[0]).toMatchObject({ plantParts: ['leaf'], preparationMethods: ['infusion'], doseStatus: 'partial' });
    expect(useRows([use('u1', { plantParts: [], doseStatus: 'unknown' })], current, 'o1')[0]).toMatchObject({ plantParts: [], doseStatus: 'unknown' });
    expect(useRows([use('u2')], current, 'o1')[0]).toMatchObject({ plantParts: [], doseStatus: 'not-asked', observationId: 'o1' });
  });

  // ADR-0021 amendé : la dose se dit en contenants du village. Un client qui ignore ces champs ne doit effacer
  // ni la quantité ni l'unité déjà enregistrées, et les deux quantités retirées de l'écran restent intactes.
  it('keeps the field dose when an older client omits it, and applies an explicit one', () => {
    const current = [{ id: 'u1', administeredAmount: 2, administeredUnit: 'bamboo-glass', plantQuantity: '3 feuilles',
      preparedQuantity: '1 litre', administeredQuantity: 'deux verres' } as unknown as UseEntity];
    expect(useRows([use('u1')], current, 'o1')[0])
      .toMatchObject({ administeredAmount: 2, administeredUnit: 'bamboo-glass', plantQuantity: '3 feuilles', preparedQuantity: '1 litre' });
    expect(useRows([use('u1', { administeredAmount: 0.5, administeredUnit: 'tablespoon' })], current, 'o1')[0])
      .toMatchObject({ administeredAmount: 0.5, administeredUnit: 'tablespoon' });
    expect(useRows([use('u1', { administeredAmount: null })], current, 'o1')[0]).toMatchObject({ administeredAmount: null });
    expect(useRows([use('u2')], current, 'o1')[0]).toMatchObject({ administeredAmount: null, administeredUnit: 'unknown' });
  });

  it('applies the same rule to the dose taken when the effect appeared', () => {
    const current = [{ id: 'e1', doseAtEventAmount: 1, doseAtEventUnit: 'teaspoon' } as unknown as AdverseEventEntity];
    expect(adverseEventRows([event()], 'o1', current)[0]).toMatchObject({ doseAtEventAmount: 1, doseAtEventUnit: 'teaspoon' });
    expect(adverseEventRows([event({ doseAtEventUnit: 'glass' })], 'o1', current)[0]).toMatchObject({ doseAtEventUnit: 'glass' });
    expect(adverseEventRows([event()], 'o1')[0]).toMatchObject({ doseAtEventAmount: null, doseAtEventUnit: 'unknown' });
  });

  it('keeps the verbatim reported term and the entry order', () => {
    const rows = adverseEventRows([event({ id: 'a', reportedTerm: '« ça gratte »' }), event({ id: 'b' })], 'o1');
    expect(rows.map((row) => [row.id, row.position, row.reportedTerm])).toEqual([['a', 0, '« ça gratte »'], ['b', 1, 'vertiges']]);
  });
});

const source = (extra: Partial<SourceDto> = {}): SourceDto => ({
  id: 's1', type: 'interview', respondentAlias: 'R-1', collectedAt: '2026-11-20T10:00:00.000Z', consent: 'obtained', provenanceNotes: '', ...extra,
});

describe('field-sheet rules (J5.3, ADR-0021)', () => {
  it('derives age groups like the frontend and accepts unknown only for an ambiguous age', () => {
    expect(ageGroupsFor(17, 'years')).toEqual(['adolescent']);
    expect(ageGroupsFor(18, 'years')).toEqual(['18-24']);
    expect(ageGroupsFor(27, 'days')).toEqual(['newborn']);
    expect(ageGroupConsistent(0, 'years', 'unknown')).toBe(true);
    expect(ageGroupConsistent(30, 'years', 'unknown')).toBe(false);
    expect(ageGroupConsistent(null, 'years', 'adolescent')).toBe(true);
  });

  it('only checks keys that are present, so a J5 payload is never rejected for them', () => {
    expect(fieldSheetError({ uses: [use('u1')], sources: [source()], adverseEvents: [event()] })).toBeNull();
    expect(fieldSheetError({ uses: [], sources: [source({ informantAgeYears: 47, informantAgeGroup: '45-49' })],
      adverseEvents: [event({ bodySystem: 'digestive', bodySystems: ['digestive', 'hepatic'], patientAgeValue: 3, patientAgeUnit: 'months', patientAgeGroup: 'infant' })] })).toBeNull();
  });

  it('rejects contradictory field-sheet combinations', () => {
    const check = (input: Partial<Parameters<typeof fieldSheetError>[0]>) => fieldSheetError({ uses: [], sources: [], adverseEvents: [], ...input });
    expect(check({ adverseEvents: [event({ bodySystems: ['unclassified', 'hepatic'], bodySystem: 'unclassified' })] })).toBe('contradictory_body_systems');
    expect(check({ adverseEvents: [event({ bodySystems: [], bodySystem: 'digestive' })] })).toBe('inconsistent_body_system');
    expect(check({ adverseEvents: [event({ patientAgeValue: 200, patientAgeUnit: 'years' })] })).toBe('invalid_patient_age');
    expect(check({ adverseEvents: [event({ patientAgeValue: 70, patientAgeGroup: 'child' })] })).toBe('inconsistent_age_group');
    expect(check({ adverseEvents: [event({ pregnancy: 'no', pregnancyMonth: 3 })] })).toBe('pregnancy_month_without_pregnancy');
    expect(check({ uses: [use('u1', { mixtureStatus: 'single', mixtureSubstances: ['salt'] })] })).toBe('mixture_details_without_mixture');
    expect(check({ sources: [source({ childAdvice: 'not-asked', childAdvicePlants: 'x' })] })).toBe('advice_plants_without_yes');
  });

  it('keeps server field-sheet values for keys a J5 client omits', () => {
    const current = { formNumber: 'F-1', harvestPlaces: ['forest'], harvestVillage: 'Bazou', harvestSeason: 'dry-season', harvestMonth: 2 } as ObservationEntity;
    expect(observationFieldSheet({}, current)).toMatchObject({ formNumber: 'F-1', harvestPlaces: ['forest'], harvestMonth: 2 });
    expect(observationFieldSheet({ harvestMonth: null, formNumber: '  F-2 ' }, current)).toMatchObject({ formNumber: 'F-2', harvestMonth: null, harvestVillage: 'Bazou' });
    const priorSource = { id: 's1', informantProfile: 'market-vendor', informantAgeYears: 33, informantAgeGroup: '30-34' } as SourceEntity;
    expect(sourceRows([source()], [priorSource], 'o1')[0]).toMatchObject({ informantProfile: 'market-vendor', informantAgeYears: 33, observationId: 'o1' });
    expect(sourceRows([source({ id: 's2' })], [priorSource], 'o1')[0]).toMatchObject({ informantProfile: 'unknown', informantAgeYears: null });
    const priorEvent = { id: 'e1', bodySystem: 'neurological', bodySystems: ['neurological', 'general'], patientAgeGroup: 'child', onsetCategory: 'late' } as AdverseEventEntity;
    expect(adverseEventRows([event()], 'o1', [priorEvent])[0]).toMatchObject({ bodySystems: ['neurological', 'general'], patientAgeGroup: 'child', onsetCategory: 'late' });
    expect(adverseEventRows([event({ bodySystem: 'cutaneous' })], 'o1', [priorEvent])[0]).toMatchObject({ bodySystems: ['cutaneous'] });
    expect(adverseEventRows([event({ bodySystem: 'unclassified' })], 'o1')[0]).toMatchObject({ bodySystems: [] });
    const priorUse = { id: 'u1', mixtureStatus: 'mixture', mixturePlants: 'citronnelle', mixtureSubstances: ['honey'] } as UseEntity;
    expect(useRows([use('u1')], [priorUse], 'o1')[0]).toMatchObject({ mixtureStatus: 'mixture', mixtureSubstances: ['honey'] });
  });
});
