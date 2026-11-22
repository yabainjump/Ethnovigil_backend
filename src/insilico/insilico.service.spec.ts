import { describe, expect, it } from 'vitest';
import { normalizeDoi, quotaError } from './insilico.service.js';
import { groupEvidence, type EvidenceRow } from './phytochemistry-read.js';

const row = (overrides: Partial<EvidenceRow>): EvidenceRow => ({
  id: 'e1', species_id: 's1', evidence_level: 'reported', source: 'lotus', reference_doi: '10.1/a', reference_wikidata: null, matched_name: 'Gymnanthemum amygdalinum',
  match_kind: 'gbif_accepted', plant_part: '', extract_type: '', method: '', note: '', review_status: 'pending', reference_checked: false, lotus_version: '260413',
  metabolite_id: 'm1', inchikey: 'REFJWTPEDVJJIY-UHFFFAOYSA-N', preferred_name: 'Quercetin', iupac_name: '', molecular_formula: 'C15H10O7', exact_mass: '302.042653',
  canonical_smiles: 'O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12', pubchem_cid: 5280343, wikidata_id: null, np_pathway: 'Shikimates and Phenylpropanoids', np_superclass: '',
  np_class: '', classyfire_class: '', structure_warnings: [], ...overrides,
});

describe('in silico quotas and inputs', () => {
  it('refuses a launch at the simultaneous or daily limit', () => {
    expect(quotaError({ active: 0, daily: 9 }, { maxActivePerUser: 1, maxDailyPerUser: 10 })).toBeNull();
    expect(quotaError({ active: 1, daily: 0 }, { maxActivePerUser: 1, maxDailyPerUser: 10 })).toContain('simultanée');
    expect(quotaError({ active: 0, daily: 10 }, { maxActivePerUser: 1, maxDailyPerUser: 10 })).toContain('24 heures');
  });

  it('stores DOIs in their canonical lower-case form', () => {
    expect(normalizeDoi(' https://doi.org/10.1055/S-2007-969351 ')).toBe('10.1055/s-2007-969351');
    expect(normalizeDoi('doi:10.1016/0031-9422(93)80019-O')).toBe('10.1016/0031-9422(93)80019-o');
  });
});

describe('phytochemistry grouping', () => {
  it('groups evidence per molecule, keeps the strongest level and hides internal warnings', () => {
    const grouped = groupEvidence([
      row({ id: 'e1', structure_warnings: ['lotus_inchikey:XXXXXXXXXXXXXX-UHFFFAOYSA-N', 'multiple_fragments'] }),
      row({ id: 'e2', evidence_level: 'quantified', source: 'manual', reference_doi: '10.1/b' }),
      row({ id: 'e3', metabolite_id: 'm2', inchikey: 'IQPNAANSBPBGFQ-UHFFFAOYSA-N', preferred_name: 'Luteolin', exact_mass: null }),
      row({ id: 'e4', species_id: 's2' }),
    ]);
    const molecules = grouped.get('s1')!;
    expect(molecules.map((item) => item.name)).toEqual(['Quercetin', 'Luteolin']);
    expect(molecules[0]).toMatchObject({ highestLevel: 'quantified', exactMass: 302.042653, structureWarnings: ['multiple_fragments'] });
    expect(molecules[0].evidence.map((item) => item.id)).toEqual(['e1', 'e2']);
    expect(molecules[1].exactMass).toBeNull();
    expect(grouped.get('s2')).toHaveLength(1);
  });
});
