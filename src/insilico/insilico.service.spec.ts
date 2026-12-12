import { describe, expect, it } from 'vitest';
import { normalizeDoi, quotaError } from './insilico.service.js';
import { countArticles, groupEvidence, type EvidenceRow, type PhytochemistryEvidence } from './phytochemistry-read.js';

const row = (overrides: Partial<EvidenceRow>): EvidenceRow => ({
  id: 'e1', species_id: 's1', evidence_level: 'reported', source: 'lotus', reference_doi: '10.1/a', reference_wikidata: null, matched_name: 'Gymnanthemum amygdalinum',
  match_kind: 'gbif_accepted', plant_part: '', extract_type: '', method: '', note: '', review_status: 'pending', reference_checked: false, lotus_version: '260413',
  reference_checked_at: null, reference_check_result: null,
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

/**
 * Classement documentaire des métabolites (ADR-0033). Ce que ces tests gardent : on compte des articles, jamais une
 * quantité ; une relation en attente ne compte pas ; un nom d'espèce incertain ne se confond pas avec un nom sûr.
 */
const evidence = (overrides: Partial<PhytochemistryEvidence>): PhytochemistryEvidence => ({
  id: 'e', level: 'reported', source: 'lotus', doi: '10.1/a', wikidata: null, matchedName: 'Vernonia amygdalina',
  matchKind: 'accepted_name', plantPart: '', extractType: '', method: '', note: '', reviewStatus: 'accepted',
  referenceChecked: false, lotusVersion: '260413', referenceCheckedAt: null, referenceCheckResult: null, ...overrides,
});

describe('classement par nombre d’articles', () => {
  it('compte un article par DOI, sans tenir compte de la casse ni des relations répétées', () => {
    expect(countArticles([
      evidence({ id: 'a', doi: '10.1/A', plantPart: 'feuille' }),
      evidence({ id: 'b', doi: '10.1/a', plantPart: 'écorce' }),
      evidence({ id: 'c', doi: '10.1/b' }),
    ])).toEqual({ articleCount: 2, uncertainArticleCount: 0 });
  });

  it('ne compte ni les relations en attente ni les relations rejetées', () => {
    expect(countArticles([
      evidence({ id: 'a', doi: '10.1/a' }),
      evidence({ id: 'b', doi: '10.1/b', reviewStatus: 'pending' }),
      evidence({ id: 'c', doi: '10.1/c', reviewStatus: 'rejected' }),
    ])).toEqual({ articleCount: 1, uncertainArticleCount: 0 });
  });

  it('sépare les articles trouvés sous un nom à vérifier, et ne compte pas deux fois le même', () => {
    expect(countArticles([
      evidence({ id: 'a', doi: '10.1/a' }),
      evidence({ id: 'b', doi: '10.1/b', matchKind: 'gbif_heterotypic_synonym' }),
      evidence({ id: 'c', doi: '10.1/a', matchKind: 'gbif_proparte_synonym' }),
    ])).toEqual({ articleCount: 1, uncertainArticleCount: 1 });
  });

  it('accepte une référence qui n’a qu’un identifiant Wikidata, et ignore celle qui n’a rien', () => {
    expect(countArticles([
      evidence({ id: 'a', doi: null, wikidata: 'Q42' }),
      evidence({ id: 'b', doi: null, wikidata: 'Q42' }),
      evidence({ id: 'c', doi: null, wikidata: null }),
    ])).toEqual({ articleCount: 1, uncertainArticleCount: 0 });
  });

  it('classe la molécule la plus citée en tête, et départage à égalité par le niveau de preuve', () => {
    const grouped = groupEvidence([
      row({ id: 'a1', metabolite_id: 'm1', preferred_name: 'Peu citée', review_status: 'accepted', reference_doi: '10.1/x' }),
      row({ id: 'b1', metabolite_id: 'm2', inchikey: 'IQPNAANSBPBGFQ-UHFFFAOYSA-N', preferred_name: 'Très citée', review_status: 'accepted', reference_doi: '10.1/y' }),
      row({ id: 'b2', metabolite_id: 'm2', inchikey: 'IQPNAANSBPBGFQ-UHFFFAOYSA-N', preferred_name: 'Très citée', review_status: 'accepted', reference_doi: '10.1/z' }),
      row({ id: 'c1', metabolite_id: 'm3', inchikey: 'AAAAAANSBPBGFQ-UHFFFAOYSA-N', preferred_name: 'Aussi peu citée', review_status: 'accepted',
        reference_doi: '10.1/w', evidence_level: 'quantified' }),
    ]);
    const molecules = grouped.get('s1')!;
    expect(molecules.map((item) => item.name)).toEqual(['Très citée', 'Aussi peu citée', 'Peu citée']);
    expect(molecules[0].articleCount).toBe(2);
  });

  it('compte à part les relations encore à examiner, sans les mêler aux articles', () => {
    const molecules = groupEvidence([
      row({ id: 'a', review_status: 'accepted', reference_doi: '10.1/a' }),
      row({ id: 'b', review_status: 'pending', reference_doi: '10.1/b' }),
    ]).get('s1')!;
    expect(molecules[0]).toMatchObject({ articleCount: 1, pendingEvidenceCount: 1 });
  });
});
