import { describe, expect, it } from 'vitest';
import type { PhytochemistryMetabolite } from '../insilico/phytochemistry-read.js';
import type { PredictionRow } from '../insilico/toxicity.repository.js';
import { computeFieldStatistics, type StatObservation } from '../statistics/field-statistics.js';
import { csvCell, reportCsv } from './report-csv.js';
import { buildSnapshot, reportLimits, type ReportSnapshot, type SnapshotInput } from './report-model.js';
import { renderReportPdf } from './report-pdf.js';

// Données fictives, construites pour tester la forme du rapport : elles ne décrivent aucune plante réelle.
const VERBATIM = 'mal au ventre après la tisane de grand-mère';
const observations: StatObservation[] = [
  { id: 'o1', surveyId: 's1', localName: 'goyavier', presumedScientificName: 'Psidium guajava', identificationStatus: 'confirmed',
    uses: [{ plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'], mixtureStatus: 'single' }],
    sources: [{ respondentAlias: 'R-01', informantProfile: 'traditional-healer', informantAgeGroup: 'unknown' }],
    adverseEvents: [{ reportedTerm: VERBATIM, normalizedTerm: 'Douleur abdominale', normalizationStatus: 'accepted', bodySystems: ['digestive'],
      severity: 'mild', evolution: 'recovered', onsetCategory: 'early', patientAgeGroup: 'unknown' }] },
  { id: 'o2', surveyId: 's2', localName: 'goyavier', presumedScientificName: 'Psidium guajava', identificationStatus: 'confirmed',
    uses: [{ plantParts: ['leaf', 'bark'], preparationMethods: ['infusion'], administrationRoutes: ['oral'], mixtureStatus: 'mixture' }],
    sources: [{ respondentAlias: 'R-02', informantProfile: 'patient-household', informantAgeGroup: 'unknown' }], adverseEvents: [] },
];
const metabolite: PhytochemistryMetabolite = {
  id: 'm1', inchikey: 'REFJWTPEDVJJIY-UHFFFAOYSA-N', name: 'quercétine (β-test α)', iupacName: '', formula: 'C15H10O7', exactMass: 302.0427, smiles: '',
  pubchemCid: 5280343, wikidata: null, npPathway: 'Shikimates and Phenylpropanoids', npSuperclass: 'Flavonoids', npClass: 'Flavonols', classyfireClass: '',
  structureWarnings: [], highestLevel: 'reported', articleCount: 1, uncertainArticleCount: 0, pendingEvidenceCount: 0,
  evidence: [{ id: 'e1', level: 'reported', source: 'lotus', doi: '10.1055/s-2007-969351', wikidata: null, matchedName: 'Psidium guajava', matchKind: 'accepted',
    plantPart: 'feuille', extractType: '', method: '', note: '', reviewStatus: 'accepted', referenceChecked: true, lotusVersion: '260413',
    referenceCheckedAt: '2026-12-12T09:00:00.000Z', referenceCheckResult: 'resolved' }],
};
const prediction = (overrides: Partial<PredictionRow>): PredictionRow => ({
  id: 'p', submissionId: 'sub', metaboliteId: 'm1', metaboliteName: 'quercétine (β-test α)', inchikey: 'REFJWTPEDVJJIY-UHFFFAOYSA-N', category: 'organ',
  endpointKey: 'hepatotoxicity', endpointLabel: 'Hepatotoxicity', outcome: 'inactive', numericValue: null, unit: null, classLabel: null, probability: '0.55' as unknown as number,
  modelName: 'ProTox 3.0', modelVersion: '3.0', reviewStatus: 'accepted', reviewNote: '', toolVersion: '3.0', predictedOn: '2026-11-25', ...overrides,
});

function input(overrides: Partial<SnapshotInput> = {}): SnapshotInput {
  return {
    report: { id: 'r1', version: 3, generatedAt: '2026-11-28T10:00:00.000Z', generatedBy: 'Réviseur Test' },
    species: { id: 'sp', scientificName: 'Psidium guajava', author: 'L.', family: 'Myrtaceae', genus: 'Psidium', rank: 'species', taxonomicStatus: 'accepted',
      validatedAt: '2026-11-28T09:00:00.000Z', synonyms: ['Psidium pomiferum'], vernacularNames: ['goyavier (fr)'], identifiers: [{ provider: 'gbif', externalId: '5420380', url: null }] },
    statistics: computeFieldStatistics([{ id: 's1', locality: 'Village secret' }, { id: 's2', locality: '' }], observations), presumedOnly: 4,
    assertions: [
      { id: 'a1', speciesId: 'sp', category: 'adverse_effect', evidenceNature: 'clinical', statement: 'Constipation décrite chez l’adulte.', population: 'adultes',
        normalizedTermId: null, normalizedTerm: '', bodySystem: 'digestive', sources: [{ title: 'Étude', authors: 'A', year: 2020, journal: 'J', doi: '10.1/x', url: '', passage: '', page: '' }] },
      { id: 'a2', speciesId: 'sp', category: 'traditional_use', evidenceNature: 'traditional_report', statement: '=SOMME(A1:A9)', population: '',
        normalizedTermId: null, normalizedTerm: '', bodySystem: 'unclassified', sources: [] },
    ],
    metabolites: [metabolite],
    predictions: [prediction({}), prediction({ id: 'p2', category: 'acute', endpointKey: 'ld50', endpointLabel: 'LD50', outcome: null, probability: null })],
    lotus: [{ version: '260413', doi: '10.5281/zenodo.19360665', license: 'CC BY 4.0' }],
    analyses: [{ kind: 'phytochemistry', status: 'completed', finishedAt: '2026-11-28T08:00:00.000Z', toolVersions: { rdkit: '2026.09.2' }, inputSha256: 'a'.repeat(64) }],
    submissions: [{ tool: 'protox3', version: '3.0', predictedOn: '2026-11-25', fileSha256: 'b'.repeat(64) }],
    sources: [], synthesis: null, ...overrides,
  };
}

/** Une synthèse telle qu'un réviseur l'a acceptée. Les énoncés cités viennent des affirmations de `input()`. */
const SYNTHESIS: NonNullable<SnapshotInput['synthesis']> = {
  id: 'syn-1', provider: 'anthropic', model: 'claude-opus-5-5', modelVersion: 'claude-opus-5-5',
  generatedAt: '2026-12-12T10:00:00.000Z', reviewedAt: '2026-12-12T11:30:00.000Z',
  sections: [
    { section: 'traditional', title: 'Usages rapportés', text: 'Les affirmations validées rapportent un usage traditionnel.' },
    { section: 'safety', title: 'Signaux de sécurité', text: 'Une constipation est décrite chez l’adulte.' },
  ],
  coverage: { covered: [{ category: 'adverse_effect', count: 1 }], missing: ['interaction', 'risk_population'] },
  assertionCount: 2,
};
const DRAFT = { status: 'draft' as const, reviewedBy: null, reviewedAt: null, note: '' };

describe('rapport scientifique par plante (J8.1)', () => {
  it('ne garde du terrain que des effectifs : ni parole de répondant, ni lieu, ni alias', () => {
    const snapshot = buildSnapshot(input());
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain(VERBATIM);
    expect(serialized).not.toContain('Village secret');
    expect(serialized).not.toContain('R-01');
    expect(snapshot.field).toMatchObject({ observations: 2, manifestations: 1, presumedOnly: 4, uses: 2 });
    expect(snapshot.field.normalizedTerms).toEqual([{ label: 'Douleur abdominale', count: 1, share: 1 }]);
    expect(snapshot.field.plantParts.map((line) => line.label)).toEqual(expect.arrayContaining(['Feuille', 'Écorce']));
    expect(snapshot.field.preparations.map((line) => line.label)).toEqual(expect.arrayContaining(['Décoction', 'Infusion']));
  });

  it('n’invente ni résultat ni confiance absents du modèle (§ 2.4.16)', () => {
    const [molecule] = buildSnapshot(input()).toxicity;
    const ld50 = molecule.predictions.find((p) => p.endpoint === 'LD50');
    expect(ld50).toMatchObject({ result: 'Non renseigné par le modèle', confidence: 'confiance non fournie', category: 'Toxicité aiguë' });
    expect(molecule.predictions.find((p) => p.endpoint === 'Hepatotoxicity')).toMatchObject({ result: 'Inactif', confidence: '55 %', model: 'ProTox 3.0' });
  });

  it('sépare les natures : un résultat clinique publié est expérimental, un récit traditionnel documentaire', () => {
    const documented = buildSnapshot(input()).documented;
    expect(documented.find((d) => d.category === 'Effet indésirable')?.nature).toBe('experimental');
    expect(documented.find((d) => d.category === 'Usage traditionnel')?.nature).toBe('documentaire');
  });

  it('écrit un CSV pour Excel, filtrable par nature, sans formule exécutable', () => {
    const csv = reportCsv(buildSnapshot(input()), DRAFT, 'c'.repeat(64));
    expect(csv.startsWith('﻿"Rubrique";"Nature";')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain('"Brouillon — non validé par un réviseur"');
    for (const nature of ['Terrain (rapporté)', 'Documentaire', 'Expérimental (publié)', 'Prédiction informatique', 'Méthode']) expect(csv).toContain(`"${nature}"`);
    expect(csv).toContain('"Non réalisé à ce stade (jalon J9)"');
    expect(csv).toContain('"\'=SOMME(A1:A9)"');
    expect(csv).toContain('"302,0427"');
    expect(csv).not.toContain(VERBATIM);
    expect(csvCell('+33 1 23')).toBe('"\'+33 1 23"');
  });

  // --- Rubrique 8 : synthèse par plante (J10, ADR-0034, points 10 et 14) ---

  it('garde la rubrique 8 vide tant qu’aucun réviseur n’a validé de synthèse', async () => {
    const snapshot = buildSnapshot(input());
    expect(snapshot.synthesis).toBeNull();
    const csv = reportCsv(snapshot, DRAFT, 'c'.repeat(64));
    expect(csv).toContain('"Non réalisée : aucune synthèse validée par un réviseur"');
    const limits = reportLimits(snapshot).map((limit) => limit.text).join(' ');
    expect(limits).toMatch(/n’a pas été validée pour cette plante/);
    expect((await renderReportPdf(snapshot, DRAFT, 'd'.repeat(64))).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('écrit la synthèse validée, en disant d’où elle vient et ce qu’elle ne couvre pas', () => {
    const snapshot = buildSnapshot(input({ synthesis: SYNTHESIS }));
    const csv = reportCsv(snapshot, DRAFT, 'c'.repeat(64));
    expect(csv).toContain('"Usages rapportés"');
    expect(csv).toContain('Les affirmations validées rapportent un usage traditionnel.');
    expect(csv).toContain('"Affirmations validées utilisées";"2"');
    expect(csv).toContain('"interaction ; risk_population"');
    expect(csv).not.toContain('"Non réalisée : aucune synthèse validée par un réviseur"');
    // La limite nomme le modèle, le nombre d'affirmations et la date d'acceptation : un lecteur sait d'où vient
    // la rubrique 8 sans avoir à le deviner.
    const limit = reportLimits(snapshot).map((entry) => entry.text).join(' ');
    expect(limit).toContain('claude-opus-5-5');
    expect(limit).toContain('2 affirmations documentaires déjà validées');
    expect(limit).toContain('12/12/2026');
    expect(limit).toMatch(/n’ajoute aucun fait et n’affirme aucune causalité/);
  });

  it('fige la synthèse dans l’instantané, sans y remettre les passages cités', () => {
    // Point 14 : le rapport est un instantané. Les passages ayant servi au garde-fou restent dans `ai_syntheses` ;
    // le rapport porte le texte validé, pas la mécanique qui l'a filtré.
    const snapshot = buildSnapshot(input({ synthesis: SYNTHESIS }));
    expect(JSON.stringify(snapshot.synthesis)).not.toContain('quotedPassages');
    expect(snapshot.synthesis?.reviewedAt).toBe('2026-12-12T11:30:00.000Z');
  });

  it('relit un instantané de format 1, qui n’a pas de rubrique 8', async () => {
    // Un rapport archivé avant J10 se relit à l'identique : le champ est absent, pas nul.
    const old: Partial<ReportSnapshot> = { ...buildSnapshot(input()) };
    delete old.synthesis;
    const snapshot = old as ReportSnapshot;
    expect(reportCsv(snapshot, DRAFT, 'c'.repeat(64))).toContain('"Non réalisée : aucune synthèse validée par un réviseur"');
    expect((await renderReportPdf(snapshot, DRAFT, 'd'.repeat(64))).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('produit un PDF lisible, y compris avec des lettres grecques et sur plusieurs pages', async () => {
    const many = Array.from({ length: 120 }, (_, index) => ({ ...metabolite, id: `m${index}`, name: `α-pinène ${index}` }));
    const pdf = await renderReportPdf(buildSnapshot(input({ metabolites: many })), DRAFT, 'd'.repeat(64));
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(3);
    expect(pdf.toString('latin1')).toContain('DejaVuSans');
  });
});
