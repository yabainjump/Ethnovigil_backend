import type { DataSource, EntityManager } from 'typeorm';
import type { EvidenceLevel } from './insilico.dto.js';

/**
 * Lecture des relations plante–métabolite, regroupées par molécule (ADR-0026). Utilisée par la fiche plante, la
 * revue et les paquets catalogue (consultation hors ligne des seules relations acceptées).
 */
export interface PhytochemistryEvidence {
  id: string; level: EvidenceLevel; source: 'lotus' | 'manual'; doi: string | null; wikidata: string | null;
  matchedName: string; matchKind: string; plantPart: string; extractType: string; method: string; note: string;
  reviewStatus: 'pending' | 'accepted' | 'rejected'; referenceChecked: boolean; lotusVersion: string | null;
}
export interface PhytochemistryMetabolite {
  id: string; inchikey: string; name: string; iupacName: string; formula: string; exactMass: number | null; smiles: string;
  pubchemCid: number | null; wikidata: string | null; npPathway: string; npSuperclass: string; npClass: string; classyfireClass: string;
  structureWarnings: string[]; highestLevel: EvidenceLevel; evidence: PhytochemistryEvidence[];
}
export interface EvidenceRow {
  id: string; species_id: string; evidence_level: EvidenceLevel; source: 'lotus' | 'manual'; reference_doi: string | null;
  reference_wikidata: string | null; matched_name: string; match_kind: string; plant_part: string; extract_type: string; method: string;
  note: string; review_status: 'pending' | 'accepted' | 'rejected'; reference_checked: boolean; lotus_version: string | null;
  metabolite_id: string; inchikey: string; preferred_name: string; iupac_name: string; molecular_formula: string; exact_mass: number | string | null;
  canonical_smiles: string; pubchem_cid: number | null; wikidata_id: string | null; np_pathway: string; np_superclass: string; np_class: string;
  classyfire_class: string; structure_warnings: string[] | null;
}

const LEVEL_RANK: Record<EvidenceLevel, number> = { reported: 0, identified: 1, quantified: 2 };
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
        highestLevel: row.evidence_level, evidence: [],
      };
      molecules.set(row.metabolite_id, molecule);
    }
    if (LEVEL_RANK[row.evidence_level] > LEVEL_RANK[molecule.highestLevel]) molecule.highestLevel = row.evidence_level;
    molecule.evidence.push({
      id: row.id, level: row.evidence_level, source: row.source, doi: row.reference_doi, wikidata: row.reference_wikidata,
      matchedName: row.matched_name, matchKind: row.match_kind, plantPart: row.plant_part, extractType: row.extract_type, method: row.method,
      note: row.note, reviewStatus: row.review_status, referenceChecked: row.reference_checked, lotusVersion: row.lotus_version,
    });
  }
  const result = new Map<string, PhytochemistryMetabolite[]>();
  for (const [speciesId, molecules] of bySpecies) {
    result.set(speciesId, [...molecules.values()].sort((a, b) =>
      LEVEL_RANK[b.highestLevel] - LEVEL_RANK[a.highestLevel] || (a.npPathway || '~').localeCompare(b.npPathway || '~', 'fr')
      || a.name.localeCompare(b.name, 'fr')));
  }
  return result;
}

export async function readPhytochemistry(
  db: DataSource | EntityManager, speciesIds: string[], statuses: Array<'pending' | 'accepted' | 'rejected'>,
): Promise<Map<string, PhytochemistryMetabolite[]>> {
  if (!speciesIds.length) return new Map();
  const rows = await db.query(`
    SELECT e.id, e.species_id, e.evidence_level, e.source, e.reference_doi, e.reference_wikidata, e.matched_name, e.match_kind, e.plant_part,
      e.extract_type, e.method, e.note, e.review_status, e.reference_checked, r.version AS lotus_version,
      m.id AS metabolite_id, m.inchikey, m.preferred_name, m.iupac_name, m.molecular_formula, m.exact_mass::float8 AS exact_mass,
      m.canonical_smiles, m.pubchem_cid, m.wikidata_id, m.np_pathway, m.np_superclass, m.np_class, m.classyfire_class, m.structure_warnings
    FROM species_metabolite_evidence e
    JOIN metabolites m ON m.id = e.metabolite_id
    LEFT JOIN lotus_releases r ON r.id = e.lotus_release_id
    WHERE e.species_id = ANY($1::uuid[]) AND e.review_status = ANY($2::varchar[])
    ORDER BY e.species_id, m.inchikey, e.created_at`, [speciesIds, statuses]) as EvidenceRow[];
  return groupEvidence(rows);
}
