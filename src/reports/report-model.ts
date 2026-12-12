import type { AcceptedSynthesis } from '../ai/ai-synthesis-review.service.js';
import type { PhytochemistryMetabolite } from '../insilico/phytochemistry-read.js';
import type { PredictionRow } from '../insilico/toxicity.repository.js';
import { TOXICITY_NOTICE } from '../insilico/toxicity.service.js';
import type { LiteratureAssertion } from '../literature/literature-comparison.js';
import type { FieldStatistics, Frequency, FrequencyKey } from '../statistics/field-statistics.js';
import {
  ASSERTION_CATEGORY_LABELS, BODY_SYSTEM_LABELS, EVIDENCE_LEVEL_LABELS, EVIDENCE_NATURE_LABELS, EVOLUTION_LABELS, EXPERIMENTAL_EVIDENCE,
  MIXTURE_LABELS, ONSET_LABELS, PLANT_PART_LABELS, PREPARATION_LABELS, ROUTE_LABELS, SEVERITY_LABELS, TOXICITY_CATEGORY_LABELS,
  ANALYSIS_KIND_LABELS, ANALYSIS_STATUS_LABELS, RANK_LABELS, TAXONOMIC_STATUS_LABELS, labelOf, type ReportNature,
} from './report-labels.js';

/** Version du format de l'instantané et de la mise en page : elle figure dans chaque rapport. */
// Version 2 depuis le 12 décembre 2026 : l'instantané porte la synthèse validée (ADR-0034, point 14). Un rapport
// archivé en version 1 n'en a pas, et se relit inchangé : le rendu traite `synthesis` comme absente.
export const REPORT_FORMAT = 'ethnovigil-rapport-2';

export interface CountLine { label: string; count: number; share: number }
export interface DocumentedStatement { category: string; evidence: string; nature: 'documentaire' | 'experimental'; statement: string; population: string; sources: string[] }
export interface ReportMetabolite {
  name: string; inchikey: string; formula: string; exactMass: number | null; pubchemCid: number | null; pathway: string; superclass: string;
  chemicalClass: string; level: string; parts: string[]; references: string[]; sources: string[];
  /** Articles distincts qui rapportent la molécule dans cette plante (ADR-0033). Un décompte, jamais une quantité. */
  articleCount: number;
  /** Articles trouvés seulement sous un synonyme à vérifier : le protocole demande de ne pas les confondre. */
  uncertainArticleCount: number;
}
export interface ReportPrediction { category: string; endpoint: string; result: string; confidence: string; model: string; version: string; date: string }
export interface ReportMoleculeToxicity { name: string; inchikey: string; predictions: ReportPrediction[] }
export interface ReportAnalysis { kind: string; status: string; finishedAt: string | null; tools: string; inputSha256: string | null }
export interface ReportSubmission { tool: string; version: string; predictedOn: string | null; fileSha256: string | null }
export interface ReportReference { text: string; doi: string | null; url: string | null }

/**
 * Instantané figé à la production du rapport (ADR-0030). Le PDF et le CSV en sont des rendus : à la validation, ils
 * sont refaits depuis ce même instantané, dont l'empreinte ne change pas. Aucune donnée personnelle, aucune parole
 * de répondant, aucun lieu : le terrain n'y figure qu'en effectifs.
 */
export interface ReportSnapshot {
  format: typeof REPORT_FORMAT;
  report: { id: string; version: number; generatedAt: string; generatedBy: string };
  species: {
    id: string; scientificName: string; author: string; family: string; genus: string; rank: string; taxonomicStatus: string;
    validatedAt: string | null; synonyms: string[]; vernacularNames: string[]; identifiers: Array<{ provider: string; externalId: string; url: string | null }>;
  };
  field: {
    observations: number; surveys: number; respondents: number; manifestations: number; observationsWithManifestation: number;
    presumedOnly: number; uses: number;
    plantParts: CountLine[]; preparations: CountLine[]; routes: CountLine[]; mixtures: CountLine[];
    normalizedTerms: CountLine[]; toNormalize: number; bodySystems: CountLine[]; severities: CountLine[]; evolutions: CountLine[]; onsets: CountLine[];
  };
  documented: DocumentedStatement[];
  /**
   * Synthèse par plante acceptée par un réviseur, figée ici telle quelle (ADR-0034, point 14). `null` tant
   * qu'aucune n'a été validée : la rubrique garde alors son « non réalisée » (point 10). Absente des instantanés
   * de format 1.
   */
  synthesis: AcceptedSynthesis | null;
  metabolites: ReportMetabolite[];
  toxicity: ReportMoleculeToxicity[];
  methods: { lotus: Array<{ version: string; doi: string; license: string }>; analyses: ReportAnalysis[]; submissions: ReportSubmission[] };
  references: ReportReference[];
}

export interface SnapshotInput {
  report: ReportSnapshot['report'];
  species: ReportSnapshot['species'];
  statistics: FieldStatistics; presumedOnly: number;
  assertions: LiteratureAssertion[];
  synthesis: AcceptedSynthesis | null;
  metabolites: PhytochemistryMetabolite[];
  predictions: PredictionRow[];
  lotus: ReportSnapshot['methods']['lotus'];
  analyses: Array<{ kind: string; status: string; finishedAt: string | null; toolVersions: Record<string, unknown>; inputSha256: string | null }>;
  submissions: ReportSubmission[];
  sources: Array<{ authors: string; year: number | null; title: string; journal: string; doi: string | null; url: string | null }>;
}

const lines = (items: Frequency[], labels?: Readonly<Record<string, string>>): CountLine[] =>
  items.map((item) => ({ label: labels ? labelOf(labels, item.value) : item.label || item.value, count: item.count, share: item.share }));

function predictionResult(row: PredictionRow): string {
  if (row.outcome === 'active') return 'Actif';
  if (row.outcome === 'inactive') return 'Inactif';
  if (row.outcome === 'value' && row.numericValue !== null) return `${Number(row.numericValue)}${row.unit ? ` ${row.unit}` : ''}`;
  if (row.outcome === 'class' && row.classLabel) return `Classe ${row.classLabel}`;
  // § 2.4.16 : une valeur absente du fichier n'est jamais complétée.
  return 'Non renseigné par le modèle';
}

/** Assemble l'instantané à partir des lectures. Fonction pure : testée sans base. */
export function buildSnapshot(input: SnapshotInput): ReportSnapshot {
  const f = input.statistics.frequencies as Record<FrequencyKey, Frequency[]>;
  const normalized = f.normalizedTerms.filter((item) => item.value !== '');
  const byMolecule = new Map<string, ReportMoleculeToxicity>();
  for (const row of input.predictions) {
    const molecule = byMolecule.get(row.metaboliteId) ?? { name: row.metaboliteName, inchikey: row.inchikey, predictions: [] };
    byMolecule.set(row.metaboliteId, molecule);
    molecule.predictions.push({
      category: labelOf(TOXICITY_CATEGORY_LABELS, row.category), endpoint: row.endpointLabel || row.endpointKey, result: predictionResult(row),
      confidence: row.probability === null ? 'confiance non fournie' : `${Math.round(Number(row.probability) * 100)} %`,
      model: row.modelName, version: row.modelVersion || row.toolVersion, date: row.predictedOn ?? '',
    });
  }
  const references = new Map<string, ReportReference>();
  const addReference = (reference: ReportReference) => { references.set((reference.doi ?? reference.url ?? reference.text).toLowerCase(), reference); };
  for (const source of input.sources) {
    addReference({ text: [source.authors, source.year ? `(${source.year})` : '', source.title, source.journal].filter(Boolean).join(' '), doi: source.doi, url: source.url });
  }
  for (const assertion of input.assertions) for (const source of assertion.sources) {
    addReference({ text: [source.authors, source.year ? `(${source.year})` : '', source.title, source.journal].filter(Boolean).join(' '), doi: source.doi, url: source.url || null });
  }
  for (const metabolite of input.metabolites) for (const evidence of metabolite.evidence) {
    if (evidence.doi) addReference({ text: `Référence citée pour ${metabolite.name}`, doi: evidence.doi, url: null });
  }
  for (const release of input.lotus) addReference({ text: `LOTUS, version figée ${release.version} (Zenodo), ${release.license}`, doi: release.doi, url: null });

  return {
    format: REPORT_FORMAT,
    report: input.report,
    species: { ...input.species, rank: labelOf(RANK_LABELS, input.species.rank), taxonomicStatus: labelOf(TAXONOMIC_STATUS_LABELS, input.species.taxonomicStatus) },
    field: {
      observations: input.statistics.totals.observations, surveys: input.statistics.totals.surveys, respondents: input.statistics.totals.respondents,
      manifestations: input.statistics.totals.manifestations, observationsWithManifestation: input.statistics.totals.observationsWithManifestation,
      presumedOnly: input.presumedOnly, uses: input.statistics.denominators.uses,
      plantParts: lines(f.plantParts, PLANT_PART_LABELS), preparations: lines(f.preparations, PREPARATION_LABELS), routes: lines(f.routes, ROUTE_LABELS),
      mixtures: lines(f.mixtures, MIXTURE_LABELS), normalizedTerms: lines(normalized), toNormalize: input.statistics.totals.manifestationsToNormalize,
      bodySystems: lines(f.bodySystems, BODY_SYSTEM_LABELS), severities: lines(f.severities, SEVERITY_LABELS),
      evolutions: lines(f.evolutions, EVOLUTION_LABELS), onsets: lines(f.onsetCategories, ONSET_LABELS),
    },
    documented: input.assertions.map((assertion) => ({
      category: labelOf(ASSERTION_CATEGORY_LABELS, assertion.category), evidence: labelOf(EVIDENCE_NATURE_LABELS, assertion.evidenceNature),
      nature: EXPERIMENTAL_EVIDENCE.has(assertion.evidenceNature) ? 'experimental' : 'documentaire', statement: assertion.statement,
      population: assertion.population, sources: assertion.sources.map((source) => source.doi ? `doi:${source.doi}` : source.title).filter(Boolean),
    })),
    synthesis: input.synthesis,
    metabolites: input.metabolites.map((metabolite) => ({
      name: metabolite.name, inchikey: metabolite.inchikey, formula: metabolite.formula, exactMass: metabolite.exactMass, pubchemCid: metabolite.pubchemCid,
      pathway: metabolite.npPathway, superclass: metabolite.npSuperclass, chemicalClass: metabolite.npClass || metabolite.classyfireClass,
      level: labelOf(EVIDENCE_LEVEL_LABELS, metabolite.highestLevel),
      articleCount: metabolite.articleCount, uncertainArticleCount: metabolite.uncertainArticleCount,
      parts: [...new Set(metabolite.evidence.map((evidence) => evidence.plantPart).filter(Boolean))],
      references: [...new Set(metabolite.evidence.map((evidence) => evidence.doi).filter((doi): doi is string => !!doi))],
      sources: [...new Set(metabolite.evidence.map((evidence) => evidence.source === 'lotus' ? `LOTUS ${evidence.lotusVersion ?? ''}`.trim() : 'Saisie manuelle'))],
    })),
    toxicity: [...byMolecule.values()],
    methods: {
      lotus: input.lotus,
      analyses: input.analyses.map((analysis) => ({
        kind: labelOf(ANALYSIS_KIND_LABELS, analysis.kind), status: labelOf(ANALYSIS_STATUS_LABELS, analysis.status), finishedAt: analysis.finishedAt, inputSha256: analysis.inputSha256,
        tools: Object.entries(analysis.toolVersions).map(([tool, version]) => `${tool} ${String(version)}`).join(', '),
      })),
      submissions: input.submissions,
    },
    references: [...references.values()].sort((a, b) => a.text.localeCompare(b.text, 'fr')),
  };
}

/** Limites affichées dans chaque rapport (§ 2.4.16) : elles ne dépendent pas des données. */
export const REPORT_LIMITS: ReadonlyArray<{ nature: ReportNature; text: string }> = [
  { nature: 'terrain', text: 'Les données de terrain sont déclaratives : elles rapportent ce que disent les personnes interrogées. Elles ne prouvent ni l’efficacité, ni la toxicité de la plante, ni un lien de causalité entre la plante et une manifestation. Seules les observations dont l’identification botanique a été confirmée par un réviseur sont comptées.' },
  { nature: 'documentaire', text: 'Une molécule rapportée dans une publication pour cette espèce n’est pas présente dans tous les spécimens : sa présence dépend de l’organe, de la provenance, de la saison et de la méthode d’extraction.' },
  { nature: 'predictif', text: TOXICITY_NOTICE },
  { nature: 'predictif', text: 'Le docking moléculaire n’est pas encore réalisé par la plateforme : sa rubrique reste vide plutôt que d’afficher un résultat qui n’a pas été calculé.' },
  { nature: 'experimental', text: 'La plateforme ne produit aucun résultat expérimental. Les résultats expérimentaux et cliniques cités proviennent de publications, validées par un réviseur.' },
  { nature: 'methode', text: 'Aucune causalité ne peut être affirmée entre la plante et une manifestation indésirable sur la seule base de ce rapport. Ses résultats doivent être vérifiés par un chercheur.' },
];

/**
 * Les limites d'un rapport donné : celles qui ne dépendent pas des données, plus celle de la synthèse, qui dépend
 * de ce qu'un réviseur a validé. Un lecteur doit savoir d'où vient la rubrique 8 sans avoir à le deviner.
 */
export function reportLimits(snapshot: ReportSnapshot): ReadonlyArray<{ nature: ReportNature; text: string }> {
  const synthesis = snapshot.synthesis;
  return [
    ...REPORT_LIMITS,
    {
      nature: 'methode',
      text: synthesis
        ? `La synthèse de la rubrique 8 a été rédigée par un modèle de langage (${synthesis.model}${synthesis.modelVersion && synthesis.modelVersion !== synthesis.model ? `, version ${synthesis.modelVersion}` : ''}) à partir des seules ${synthesis.assertionCount} affirmations documentaires déjà validées pour cette plante, puis acceptée par un réviseur le ${frenchDate(synthesis.reviewedAt)}. Elle n’ajoute aucun fait et n’affirme aucune causalité ; elle ne remplace pas la lecture des affirmations et de leurs sources, rubriques 2 et 9.`
        : 'La synthèse assistée par intelligence artificielle n’a pas été validée pour cette plante : sa rubrique reste vide plutôt que d’afficher un texte qu’aucun réviseur n’a accepté.',
    },
  ];
}

function frenchDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('fr-FR', { timeZone: 'UTC' });
}

/** Rubriques dans l'ordre du cahier des charges (§ 2.4.10). */
export const RUBRICS = [
  'Identification de la plante', 'Informations ethnobotaniques disponibles', 'Manifestations indésirables rapportées', 'Liste des métabolites documentés',
  'Informations chimiques', 'Résultats des prédictions toxicologiques', 'Résultats du docking', 'Synthèse assistée par IA', 'Références bibliographiques',
  'Méthodes et logiciels utilisés', 'Limites des résultats', 'Date de l’analyse',
] as const;
