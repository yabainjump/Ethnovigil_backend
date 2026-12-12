import type { DataSource, EntityManager } from 'typeorm';
import type { EvidenceLevel } from './insilico.dto.js';

/**
 * Lecture des relations plante–métabolite, regroupées par molécule (ADR-0026). Utilisée par la fiche plante, la
 * revue et les paquets catalogue (consultation hors ligne des seules relations acceptées).
 *
 * Les molécules sortent **classées par le nombre d'articles qui les rapportent** dans cette plante (ADR-0033) : le
 * plus cité d'abord. Ce classement compte des publications, il ne mesure aucune quantité ; rien ici ne dit en quelle
 * teneur une molécule est présente. Départage, à nombre d'articles égal : niveau de preuve le plus fort, puis
 * nombre d'articles trouvés sous un nom à vérifier, puis nom de la molécule.
 */
export type ReferenceCheckResult = 'resolved' | 'not_found';
export interface PhytochemistryEvidence {
  id: string; level: EvidenceLevel; source: 'lotus' | 'manual'; doi: string | null; wikidata: string | null;
  matchedName: string; matchKind: string; plantPart: string; extractType: string; method: string; note: string;
  reviewStatus: 'pending' | 'accepted' | 'rejected'; referenceChecked: boolean; lotusVersion: string | null;
  referenceCheckedAt: string | null; referenceCheckResult: ReferenceCheckResult | null;
}
export interface PhytochemistryMetabolite {
  id: string; inchikey: string; name: string; iupacName: string; formula: string; exactMass: number | null; smiles: string;
  pubchemCid: number | null; wikidata: string | null; npPathway: string; npSuperclass: string; npClass: string; classyfireClass: string;
  structureWarnings: string[]; highestLevel: EvidenceLevel; evidence: PhytochemistryEvidence[];
  /** Articles distincts qui rapportent la molécule dans cette plante, relations acceptées, sous un nom sûr. */
  articleCount: number;
  /** Articles distincts supplémentaires, trouvés seulement sous un synonyme à vérifier. */
  uncertainArticleCount: number;
  /** Relations encore à examiner pour cette molécule : une liste incomplète ne doit pas se faire passer pour arrêtée. */
  pendingEvidenceCount: number;
}
export interface EvidenceRow {
  id: string; species_id: string; evidence_level: EvidenceLevel; source: 'lotus' | 'manual'; reference_doi: string | null;
  reference_wikidata: string | null; matched_name: string; match_kind: string; plant_part: string; extract_type: string; method: string;
  note: string; review_status: 'pending' | 'accepted' | 'rejected'; reference_checked: boolean; lotus_version: string | null;
  reference_checked_at: Date | string | null; reference_check_result: ReferenceCheckResult | null;
  metabolite_id: string; inchikey: string; preferred_name: string; iupac_name: string; molecular_formula: string; exact_mass: number | string | null;
  canonical_smiles: string; pubchem_cid: number | null; wikidata_id: string | null; np_pathway: string; np_superclass: string; np_class: string;
  classyfire_class: string; structure_warnings: string[] | null;
}

const LEVEL_RANK: Record<EvidenceLevel, number> = { reported: 0, identified: 1, quantified: 2 };

/**
 * Noms sous lesquels la plante a pu être trouvée sans qu'on puisse affirmer qu'il s'agit de la même espèce. Le
 * protocole de thèse (§ II.3.4.2) demande de distinguer un composé isolé dans l'espèce d'un composé rapporté sous
 * une espèce proche. La même liste existe côté frontend, dans `insilico.model.ts`.
 */
const UNCERTAIN_MATCH_KINDS = new Set(['gbif_heterotypic_synonym', 'gbif_proparte_synonym', 'gbif_synonym']);

/**
 * Ce qui fait un article : un DOI, sinon un identifiant Wikidata. Deux relations qui portent le même DOI — deux
 * parties de plante décrites dans le même article — comptent pour un seul article, et restent toutes deux visibles.
 */
function articleKey(evidence: PhytochemistryEvidence): string | null {
  return evidence.doi ? `doi:${evidence.doi.toLowerCase()}` : evidence.wikidata ? `wd:${evidence.wikidata}` : null;
}

/** Compte les articles d'une molécule : seules les relations acceptées comptent, jamais celles en attente. */
export function countArticles(evidence: PhytochemistryEvidence[]): { articleCount: number; uncertainArticleCount: number } {
  const sure = new Set<string>();
  const uncertain = new Set<string>();
  for (const item of evidence) {
    if (item.reviewStatus !== 'accepted') continue;
    const key = articleKey(item);
    if (!key) continue;
    (UNCERTAIN_MATCH_KINDS.has(item.matchKind) ? uncertain : sure).add(key);
  }
  // Un article trouvé sous les deux sortes de noms est acquis : il ne compte pas une seconde fois côté incertain.
  for (const key of sure) uncertain.delete(key);
  return { articleCount: sure.size, uncertainArticleCount: uncertain.size };
}
export const LOTUS_ATTRIBUTION = 'LOTUS (Wikidata), version figée sur Zenodo, licence CC BY 4.0';

export function groupEvidence(rows: EvidenceRow[]): Map<string, PhytochemistryMetabolite[]> {
  const bySpecies = new Map<string, Map<string, PhytochemistryMetabolite>>();
  for (const row of rows) {
    const molecules = bySpecies.get(row.species_id) ?? new Map<string, PhytochemistryMetabolite>();
    bySpecies.set(row.species_id, molecules);
    let molecule = molecules.get(row.metabolite_id);
    if (!molecule) {
      molecule = {
        id: row.metabolite_id, inchikey: row.inchikey, name: row.preferred_name || row.iupac_name || row.inchikey, iupacName: row.iupac_name,
        formula: row.molecular_formula, exactMass: row.exact_mass === null ? null : Number(row.exact_mass), smiles: row.canonical_smiles,
        pubchemCid: row.pubchem_cid, wikidata: row.wikidata_id, npPathway: row.np_pathway, npSuperclass: row.np_superclass, npClass: row.np_class,
        classyfireClass: row.classyfire_class, structureWarnings: (row.structure_warnings ?? []).filter((item) => !item.startsWith('lotus_inchikey:')),
        highestLevel: row.evidence_level, evidence: [], articleCount: 0, uncertainArticleCount: 0, pendingEvidenceCount: 0,
      };
      molecules.set(row.metabolite_id, molecule);
    }
    if (LEVEL_RANK[row.evidence_level] > LEVEL_RANK[molecule.highestLevel]) molecule.highestLevel = row.evidence_level;
    molecule.evidence.push({
      id: row.id, level: row.evidence_level, source: row.source, doi: row.reference_doi, wikidata: row.reference_wikidata,
      matchedName: row.matched_name, matchKind: row.match_kind, plantPart: row.plant_part, extractType: row.extract_type, method: row.method,
      note: row.note, reviewStatus: row.review_status, referenceChecked: row.reference_checked, lotusVersion: row.lotus_version,
      referenceCheckedAt: row.reference_checked_at === null ? null : new Date(row.reference_checked_at).toISOString(),
      referenceCheckResult: row.reference_check_result,
    });
  }
  const result = new Map<string, PhytochemistryMetabolite[]>();
  for (const [speciesId, molecules] of bySpecies) {
    for (const molecule of molecules.values()) {
      Object.assign(molecule, countArticles(molecule.evidence));
      molecule.pendingEvidenceCount = molecule.evidence.filter((item) => item.reviewStatus === 'pending').length;
    }
    // La molécule la plus citée vient en tête (ADR-0033). Le nombre d'articles est un classement documentaire :
    // il ne dit rien de la quantité présente dans la plante.
    result.set(speciesId, [...molecules.values()].sort((a, b) =>
      b.articleCount - a.articleCount || LEVEL_RANK[b.highestLevel] - LEVEL_RANK[a.highestLevel]
      || b.uncertainArticleCount - a.uncertainArticleCount || a.name.localeCompare(b.name, 'fr')));
  }
  return result;
}

/**
 * `withPending` ajoute, molécule par molécule, le nombre de relations encore à examiner, même quand la lecture ne
 * porte que sur les relations acceptées : une liste incomplète ne doit pas se faire passer pour une liste arrêtée
 * (ADR-0033). Les paquets du catalogue ne le demandent pas : ils n'emportent que des relations acceptées.
 */
export async function readPhytochemistry(
  db: DataSource | EntityManager, speciesIds: string[], statuses: Array<'pending' | 'accepted' | 'rejected'>,
  options: { withPending?: boolean } = {},
): Promise<Map<string, PhytochemistryMetabolite[]>> {
  if (!speciesIds.length) return new Map();
  const rows = await db.query(`
    SELECT e.id, e.species_id, e.evidence_level, e.source, e.reference_doi, e.reference_wikidata, e.matched_name, e.match_kind, e.plant_part,
      e.extract_type, e.method, e.note, e.review_status, e.reference_checked, e.reference_checked_at, e.reference_check_result,
      r.version AS lotus_version,
      m.id AS metabolite_id, m.inchikey, m.preferred_name, m.iupac_name, m.molecular_formula, m.exact_mass::float8 AS exact_mass,
      m.canonical_smiles, m.pubchem_cid, m.wikidata_id, m.np_pathway, m.np_superclass, m.np_class, m.classyfire_class, m.structure_warnings
    FROM species_metabolite_evidence e
    JOIN metabolites m ON m.id = e.metabolite_id
    LEFT JOIN lotus_releases r ON r.id = e.lotus_release_id
    WHERE e.species_id = ANY($1::uuid[]) AND e.review_status = ANY($2::varchar[])
    -- L'ordre des références d'une molécule doit être reproductible : deux relations écrites dans la même
    -- transaction partagent leur date, et le reste du tri les départage. Un rapport archivé ne doit pas changer
    -- d'une lecture à l'autre.
    ORDER BY e.species_id, m.inchikey, e.created_at, e.reference_doi NULLS LAST, e.id`, [speciesIds, statuses]) as EvidenceRow[];
  const grouped = groupEvidence(rows);
  if (options.withPending && !statuses.includes('pending')) {
    const pending = await db.query(`
      SELECT species_id, metabolite_id, count(*)::int AS pending FROM species_metabolite_evidence
      WHERE species_id = ANY($1::uuid[]) AND review_status = 'pending'
      GROUP BY species_id, metabolite_id`, [speciesIds]) as Array<{ species_id: string; metabolite_id: string; pending: number }>;
    const counts = new Map(pending.map((item) => [`${item.species_id}/${item.metabolite_id}`, item.pending]));
    for (const [speciesId, molecules] of grouped) {
      for (const molecule of molecules) molecule.pendingEvidenceCount = counts.get(`${speciesId}/${molecule.id}`) ?? 0;
    }
  }
  return grouped;
}
