import { describe, expect, it } from 'vitest';
import type { PredictionRow } from './toxicity.repository.js';
import { groupByMolecule, moleculesCsv, requestFingerprint, selectMolecules, TOXICITY_NOTICE } from './toxicity.service.js';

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

/**
 * Molécules d'un lot (amendement de l'ADR-0027 du 22 décembre 2026). Une soumission à ProTox demande environ sept
 * minutes de navigateur par molécule : un lot se crée donc sur une sélection, sans quoi il serait incomplet par
 * construction. Sans sélection, le comportement d'origine est conservé.
 */
describe('choix des molecules d un lot', () => {
  const accepted = [molecule('m1', 'Quercetin', 'O=c1c(O)c', 'AAA-UHFFFAOYSA-N'),
    molecule('m2', 'Luteolin', 'CCO', 'BBB-UHFFFAOYSA-N'), molecule('m3', 'Apigenin', 'CCC', 'CCC-UHFFFAOYSA-N')];

  it('reprend toutes les molecules acceptees quand aucune selection n est donnee', () => {
    expect(selectMolecules(accepted, undefined)).toEqual(accepted);
    expect(selectMolecules(accepted, [])).toEqual(accepted);
  });

  it('ne garde que les molecules choisies, dans l ordre du catalogue', () => {
    expect(selectMolecules(accepted, ['m3', 'm1']).map((item) => item.id)).toEqual(['m1', 'm3']);
  });

  it('refuse une molecule qui n est pas acceptee pour cette espece, au lieu de l ignorer', () => {
    expect(() => selectMolecules(accepted, ['m1', 'inconnue'])).toThrow(/accepted molecule/i);
  });
});
