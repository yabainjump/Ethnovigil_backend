import { NATURE_LABELS, type ReportNature } from './report-labels.js';
import { RUBRICS, reportLimits, type CountLine, type ReportSnapshot } from './report-model.js';

/**
 * CSV du rapport (ADR-0030), aux conventions de l'export J5.2 : BOM UTF-8, séparateur « ; », CRLF, champs entre
 * guillemets, formules neutralisées (CWE-1236). Format long, une ligne par donnée : la colonne « Nature » permet de
 * filtrer dans Excel les données de terrain, documentaires, expérimentales et prédites.
 */
export const CSV_SEPARATOR = ';';
const BOM = '﻿';
const FORMULA_PREFIX = /^[=+\-@\t\r]/;
export const CSV_HEADERS = ['Rubrique', 'Nature', 'Élément', 'Attribut', 'Valeur', 'Effectif', 'Part (%)', 'Source', 'Date'] as const;

export type CsvValue = string | number | null | undefined;
type Row = [rubric: string, nature: ReportNature, element: string, attribute: string, value: CsvValue, count?: CsvValue, share?: CsvValue, source?: CsvValue, date?: CsvValue];

export function neutralizeFormula(value: string): string { return FORMULA_PREFIX.test(value) ? `'${value}` : value; }

export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return '""';
  const text = typeof value === 'number' ? (Number.isFinite(value) ? String(value).replace('.', ',') : '') : neutralizeFormula(String(value));
  return `"${text.replace(/"/g, '""')}"`;
}

export interface ReportStatus { status: 'draft' | 'validated' | 'rejected'; reviewedBy: string | null; reviewedAt: string | null; note: string }

export function reportCsv(snapshot: ReportSnapshot, status: ReportStatus, dataSha256: string): string {
  const rows: Row[] = [];
  const [identification, ethno, manifestations, metabolites, chemistry, toxicity, docking, ai, references, methods, limits, date] = RUBRICS;
  const counts = (rubric: string, element: string, items: CountLine[]) => {
    for (const item of items) rows.push([rubric, 'terrain', element, item.label, null, item.count, Math.round(item.share * 1000) / 10]);
  };
  const s = snapshot.species;
  rows.push(['Rapport', 'methode', 'Rapport', 'Statut', statusText(status)]);
  rows.push(['Rapport', 'methode', 'Rapport', 'Version', snapshot.report.version]);
  rows.push(['Rapport', 'methode', 'Rapport', 'Empreinte SHA-256 des données', dataSha256]);

  rows.push([identification, 'documentaire', s.scientificName, 'Nom scientifique', `${s.scientificName} ${s.author}`.trim()]);
  rows.push([identification, 'documentaire', s.scientificName, 'Famille', s.family]);
  rows.push([identification, 'documentaire', s.scientificName, 'Genre', s.genus]);
  rows.push([identification, 'documentaire', s.scientificName, 'Rang', s.rank]);
  rows.push([identification, 'documentaire', s.scientificName, 'Statut taxonomique', s.taxonomicStatus]);
  rows.push([identification, 'documentaire', s.scientificName, 'Fiche validée le', s.validatedAt ?? '']);
  for (const synonym of s.synonyms) rows.push([identification, 'documentaire', s.scientificName, 'Synonyme', synonym]);
  for (const name of s.vernacularNames) rows.push([identification, 'documentaire', s.scientificName, 'Nom vernaculaire', name]);
  for (const id of s.identifiers) rows.push([identification, 'documentaire', s.scientificName, `Identifiant ${id.provider}`, id.externalId, null, null, id.url]);

  const field = snapshot.field;
  rows.push([ethno, 'terrain', 'Observations', 'Observations à identification confirmée', null, field.observations]);
  rows.push([ethno, 'terrain', 'Observations', 'Enquêtes concernées', null, field.surveys]);
  rows.push([ethno, 'terrain', 'Observations', 'Sources d’information', null, field.respondents]);
  rows.push([ethno, 'terrain', 'Observations', 'Observations au nom présumé, non comptées', null, field.presumedOnly]);
  rows.push([ethno, 'terrain', 'Usages', 'Usages décrits', null, field.uses]);
  counts(ethno, 'Partie utilisée', field.plantParts);
  counts(ethno, 'Préparation', field.preparations);
  counts(ethno, 'Voie d’administration', field.routes);
  counts(ethno, 'Utilisation seule ou en mélange', field.mixtures);
  for (const item of snapshot.documented.filter((entry) => !['Effet indésirable', 'Toxicité'].includes(entry.category))) {
    rows.push([ethno, item.nature, item.category, item.evidence, item.statement, null, null, item.sources.join(' | ')]);
  }

  rows.push([manifestations, 'terrain', 'Manifestations', 'Manifestations rapportées', null, field.manifestations]);
  rows.push([manifestations, 'terrain', 'Manifestations', 'Observations avec au moins une manifestation', null, field.observationsWithManifestation]);
  rows.push([manifestations, 'terrain', 'Manifestations', 'Manifestations encore à normaliser', null, field.toNormalize]);
  counts(manifestations, 'Terme normalisé', field.normalizedTerms);
  counts(manifestations, 'Système', field.bodySystems);
  counts(manifestations, 'Gravité', field.severities);
  counts(manifestations, 'Évolution', field.evolutions);
  counts(manifestations, 'Délai d’apparition', field.onsets);
  for (const item of snapshot.documented.filter((entry) => ['Effet indésirable', 'Toxicité'].includes(entry.category))) {
    rows.push([manifestations, item.nature, item.category, item.evidence, item.statement, null, null, item.sources.join(' | ')]);
  }

  for (const m of snapshot.metabolites) {
    rows.push([metabolites, 'documentaire', m.name, 'Niveau de preuve', m.level, null, null, [...m.sources, ...m.references.map((doi) => `doi:${doi}`)].join(' | ')]);
    // Un décompte d'articles, jamais une teneur (ADR-0033). L'effectif est le nombre d'articles de l'espèce elle-même.
    rows.push([metabolites, 'documentaire', m.name, 'Articles qui la rapportent', m.uncertainArticleCount
      ? `${m.articleCount} pour l'espèce, ${m.uncertainArticleCount} sous un nom à vérifier` : String(m.articleCount), m.articleCount]);
    if (m.parts.length) rows.push([metabolites, 'documentaire', m.name, 'Partie de la plante', m.parts.join(', ')]);
    rows.push([chemistry, 'documentaire', m.name, 'InChIKey', m.inchikey]);
    rows.push([chemistry, 'documentaire', m.name, 'Formule brute', m.formula]);
    rows.push([chemistry, 'documentaire', m.name, 'Masse exacte (Da)', m.exactMass]);
    rows.push([chemistry, 'documentaire', m.name, 'CID PubChem', m.pubchemCid]);
    rows.push([chemistry, 'documentaire', m.name, 'Classe chimique', [m.pathway, m.superclass, m.chemicalClass].filter(Boolean).join(' › ')]);
  }

  for (const molecule of snapshot.toxicity) for (const p of molecule.predictions) {
    rows.push([toxicity, 'predictif', molecule.name, `${p.category} · ${p.endpoint}`, p.result, null, null, `${p.model} ${p.version} · confiance : ${p.confidence}`.trim(), p.date]);
  }
  rows.push([docking, 'predictif', 'Docking moléculaire', 'Statut', 'Non réalisé à ce stade (jalon J9)']);
  // Rubrique 8 : écrite seulement si un réviseur a validé la synthèse (ADR-0034, point 10).
  if (!snapshot.synthesis)
    rows.push([ai, 'predictif', 'Synthèse assistée par IA', 'Statut', 'Non réalisée : aucune synthèse validée par un réviseur']);
  else {
    const synthesis = snapshot.synthesis;
    const origin = `${synthesis.model}${synthesis.modelVersion && synthesis.modelVersion !== synthesis.model ? ` (${synthesis.modelVersion})` : ''} · acceptée le ${synthesis.reviewedAt}`;
    for (const section of synthesis.sections)
      rows.push([ai, 'predictif', 'Synthèse assistée par IA', section.title, section.text, null, null, origin, synthesis.reviewedAt]);
    rows.push([ai, 'predictif', 'Synthèse assistée par IA', 'Affirmations validées utilisées', String(synthesis.assertionCount), null, null, origin]);
    if (synthesis.coverage.missing.length)
      rows.push([ai, 'predictif', 'Synthèse assistée par IA', 'Catégories sans affirmation validée', synthesis.coverage.missing.join(' ; ')]);
  }
  for (const reference of snapshot.references) rows.push([references, 'documentaire', 'Référence', reference.doi ? `doi:${reference.doi}` : 'Sans DOI', reference.text, null, null, reference.url]);
  for (const release of snapshot.methods.lotus) rows.push([methods, 'methode', 'LOTUS', 'Version figée', release.version, null, null, `doi:${release.doi} · ${release.license}`]);
  for (const a of snapshot.methods.analyses) rows.push([methods, 'methode', a.kind, a.status, a.tools, null, null, a.inputSha256 ? `entrée sha256:${a.inputSha256}` : null, a.finishedAt]);
  for (const sub of snapshot.methods.submissions) rows.push([methods, 'methode', 'Prédiction toxicologique', sub.tool, sub.version, null, null, sub.fileSha256 ? `fichier sha256:${sub.fileSha256}` : null, sub.predictedOn]);
  rows.push([methods, 'methode', 'EthnoVigil', 'Format du rapport', snapshot.format]);
  for (const limit of reportLimits(snapshot)) rows.push([limits, limit.nature, NATURE_LABELS[limit.nature], 'Limite', limit.text]);
  rows.push([date, 'methode', 'Rapport', 'Produit le', snapshot.report.generatedAt, null, null, snapshot.report.generatedBy]);
  if (status.reviewedAt) rows.push([date, 'methode', 'Rapport', status.status === 'validated' ? 'Validé le' : 'Rejeté le', status.reviewedAt, null, null, status.reviewedBy]);

  const text = [CSV_HEADERS.map(csvCell).join(CSV_SEPARATOR),
    ...rows.map(([rubric, nature, ...rest]) => [rubric, NATURE_LABELS[nature], ...rest].map(csvCell).join(CSV_SEPARATOR))];
  return `${BOM}${text.join('\r\n')}\r\n`;
}

export function statusText(status: ReportStatus): string {
  if (status.status === 'validated') return `Validé par ${status.reviewedBy ?? 'un réviseur'} le ${status.reviewedAt ?? ''}`.trim();
  if (status.status === 'rejected') return `Rejeté par ${status.reviewedBy ?? 'un réviseur'} le ${status.reviewedAt ?? ''}`.trim();
  return 'Brouillon — non validé par un réviseur';
}
