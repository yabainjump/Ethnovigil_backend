import { describe, expect, it } from 'vitest';
import { possibleDuplicates, type StatObservation } from '../statistics/field-statistics.js';
import { SEED_NORMALIZED_TERMS } from './normalized-term-seed.js';
import { bestProposal } from './term-normalization.js';

// Copie serveur du moteur (ADR-0024) : mêmes propositions que le téléphone, et doublons possibles du § 23.
const dictionary = SEED_NORMALIZED_TERMS.map((term) => ({ ...term, active: true, reviewed: false }));
const observation = (localName: string, presumedScientificName: string): StatObservation => ({
  id: localName + presumedScientificName, surveyId: 's', localName, presumedScientificName, identificationStatus: 'unknown', uses: [], sources: [], adverseEvents: [],
});

describe('term normalization (server copy)', () => {
  it('proposes the specification examples and nothing for unrelated text', () => {
    expect(bestProposal('mal au ventre', dictionary)?.term.label).toBe('Douleur abdominale');
    expect(bestProposal('ça gratte', dictionary)?.term.bodySystem).toBe('cutaneous');
    expect(bestProposal('il a vu un serpent', dictionary)).toBeUndefined();
  });

  it('flags possible duplicate plant names without merging them', () => {
    const groups = possibleDuplicates([
      observation('Kinkéliba', 'Combretum micranthum'), observation('Kinkiliba', ''), observation('Nkoum', 'Combretum micranthum'),
      observation('Ndolé', 'Vernonia amygdalina'), observation('Ndolé', 'Vernonia sp.'),
    ]);
    expect(groups.map((group) => group.kind).sort()).toEqual(['local-names-same-scientific', 'scientific-names-same-local', 'similar-local-names']);
    expect(groups.find((group) => group.kind === 'local-names-same-scientific')?.names).toEqual(['Combretum micranthum', 'Kinkéliba', 'Nkoum']);
    expect(groups.find((group) => group.kind === 'similar-local-names')?.names).toEqual(['Kinkéliba', 'Kinkiliba']);
  });
});
