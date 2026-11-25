import { describe, expect, it } from 'vitest';
import type { PredictionRow } from './toxicity.repository.js';
import { groupByMolecule, moleculesCsv, requestFingerprint, TOXICITY_NOTICE } from './toxicity.service.js';

const molecule = (id: string, name: string, smiles: string, inchikey: string) => ({ id, name, smiles, inchikey });
const prediction = (overrides: Partial<PredictionRow>): PredictionRow => ({
  id: 'p1', submissionId: 's1', metaboliteId: 'm1', metaboliteName: 'Quercetin', inchikey: 'REFJWTPEDVJJIY-UHFFFAOYSA-N',
  category: 'organ', endpointKey: 'hepatotoxicity', endpointLabel: 'Hepatotoxicity', outcome: 'inactive', numericValue: null,
  unit: null, classLabel: null, probability: 0.55, modelName: 'ProTox 3.0', modelVersion: '3.0', reviewStatus: 'pending',
  reviewNote: '', toolVersion: '3.0', predictedOn: null, ...overrides,
});

describe('fichier de molécules à soumettre', () => {
  it('écrit une ligne par molécule et protège les champs contenant une virgule', () => {
    const csv = moleculesCsv([molecule('m1', 'Quercetin', 'O=c1c(O)c', 'REFJWTPEDVJJIY-UHFFFAOYSA-N'),
      molecule('m2', 'Acide 2,3-test', 'CCO', 'LFQSCWFLJHTTHZ-UHFFFAOYSA-N')]);
    expect(csv.split('\r\n')[0]).toBe('smiles,inchikey,name');
    expect(csv).toContain('"Acide 2,3-test"');
    expect(csv.trimEnd().split('\r\n')).toHaveLength(3);
  });

  it('identifie le lot par les structures soumises, sans tenir compte de leur ordre', () => {
    const a = [molecule('m1', 'A', 'CCO', 'AAAAAAAAAAAAAA-BBBBBBBBBB-C'), molecule('m2', 'B', 'CC', 'DDDDDDDDDDDDDD-EEEEEEEEEE-F')];
    expect(requestFingerprint(a)).toBe(requestFingerprint([...a].reverse()));
    expect(requestFingerprint(a)).not.toBe(requestFingerprint([a[0]]));
  });
});

describe('regroupement des prédictions', () => {
  it('rassemble les points par molécule en gardant leur ordre', () => {
    const grouped = groupByMolecule([
      prediction({ id: 'p1' }),
      prediction({ id: 'p2', endpointKey: 'mutagenicity', endpointLabel: 'Mutagenicity', category: 'endpoint', outcome: 'active' }),
      prediction({ id: 'p3', metaboliteId: 'm2', metaboliteName: 'Luteolin', endpointKey: 'ld50', category: 'acute', outcome: 'value', numericValue: 1234, unit: 'mg/kg' }),
    ]);
    expect(grouped.map((item) => item.name)).toEqual(['Quercetin', 'Luteolin']);
    expect(grouped[0].predictions.map((item) => item.endpointKey)).toEqual(['hepatotoxicity', 'mutagenicity']);
    expect(grouped[1].predictions[0]).toMatchObject({ numericValue: 1234, unit: 'mg/kg' });
    expect(groupByMolecule([])).toEqual([]);
  });

  it('conserve les valeurs absentes telles quelles, sans les remplacer', () => {
    const [molecule] = groupByMolecule([prediction({ probability: null, outcome: null })]);
    expect(molecule.predictions[0].probability).toBeNull();
    expect(molecule.predictions[0].outcome).toBeNull();
    expect(molecule.predictions[0].numericValue).toBeNull();
  });
});

describe('avertissement', () => {
  it('rappelle les limites sans conclure à un risque', () => {
    expect(TOXICITY_NOTICE).toContain('ne mesurent rien');
    expect(TOXICITY_NOTICE).toContain('n’exclut pas');
    expect(TOXICITY_NOTICE).not.toMatch(/toxique pour l|dangereux pour l/i);
  });
});
