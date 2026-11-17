import { describe, expect, it } from 'vitest';
import type { UseEntity } from '../database/entities.js';
import { aggregateReferenceError, adverseEventRows, useRows } from './observation-aggregate.js';
import type { AdverseEventDto, UseDto } from './observation.dto.js';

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

  it('keeps the verbatim reported term and the entry order', () => {
    const rows = adverseEventRows([event({ id: 'a', reportedTerm: '« ça gratte »' }), event({ id: 'b' })], 'o1');
    expect(rows.map((row) => [row.id, row.position, row.reportedTerm])).toEqual([['a', 0, '« ça gratte »'], ['b', 1, 'vertiges']]);
  });
});
