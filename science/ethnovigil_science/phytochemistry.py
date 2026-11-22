"""Moteur phytochimique (J7) : relations plante–métabolite documentées, à valider par un réviseur.

Deux types d'analyse :
- `phytochemistry` : recherche des occurrences de la plante dans la version LOTUS importée, sous son nom et ses
  synonymes ; chaque structure est contrôlée par RDKit ; chaque couple (métabolite, référence) devient une preuve
  « rapportée » en attente de revue.
- `manual_metabolite` : saisie d'un chercheur (CID PubChem + DOI) ; le DOI est vérifié auprès de doi.org, la
  structure est lue dans PubChem puis contrôlée par RDKit.

Aucune valeur n'est inventée : une structure illisible est écartée et comptée, une relation sans référence n'est pas
créée. Les paramètres, les versions et l'empreinte SHA-256 des entrées sont archivés avec l'analyse.
"""

from __future__ import annotations

import hashlib
import json
import platform
import re
import urllib.parse
from dataclasses import dataclass, field
from typing import Any, Callable

from . import VERSION
from .chemistry import RDKIT_VERSION, InvalidStructure, standardize
from .http import HttpClient, NotFound, SourceUnavailable
from .names import CandidateName, fold, gbif_names, merge

DOI_PATTERN = re.compile(r'^10\.\d{4,9}/\S{1,240}$')
MAX_SAMPLES = 50
EVIDENCE_LEVELS = ('reported', 'identified', 'quantified')


class AnalysisError(RuntimeError):
    """Échec attendu, avec un code et un message sans donnée sensible, affichés tels quels dans l'interface."""

    def __init__(self, code: str, message: str):
        super().__init__(code)
        self.code = code
        self.message = message[:500]


class Cancelled(RuntimeError):
    pass


@dataclass
class Outcome:
    status: str
    summary: dict[str, Any]
    input_sha256: str
    tool_versions: dict[str, str]
    parameters: dict[str, Any] = field(default_factory=dict)


def tool_versions(lotus_version: str | None = None) -> dict[str, str]:
    versions = {'ethnovigil_science': VERSION, 'rdkit': RDKIT_VERSION, 'python': platform.python_version()}
    if lotus_version:
        versions['lotus'] = lotus_version
    return versions


def fingerprint(payload: dict[str, Any]) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode('utf-8')).hexdigest()


def normalize_doi(value: str | None) -> str | None:
    value = (value or '').strip()
    for prefix in ('https://doi.org/', 'http://doi.org/', 'https://dx.doi.org/', 'doi:'):
        if value.lower().startswith(prefix):
            value = value[len(prefix):]
    value = value.strip().lower()
    return value if DOI_PATTERN.match(value) else None


def load_species(conn, species_id: str) -> dict[str, Any]:
    row = conn.execute(
        """SELECT id, scientific_name, validation_status, coalesce(external_identifiers->>'gbif', '')
           FROM botanical_species WHERE id = %s""", (species_id,)).fetchone()
    if not row:
        raise AnalysisError('species_not_found', 'Espèce introuvable dans le catalogue.')
    if row[2] != 'validated':
        raise AnalysisError('species_not_validated', "L'espèce doit être validée dans le catalogue avant l'analyse.")
    synonyms = [r[0] for r in conn.execute(
        "SELECT scientific_name FROM species_synonyms WHERE species_id = %s AND validation_status <> 'rejected'", (species_id,))]
    return {'id': str(row[0]), 'scientific_name': row[1], 'gbif': row[3], 'synonyms': synonyms}


def candidate_names(species: dict[str, Any], http: HttpClient | None, use_gbif: bool, warnings: list[str]) -> list[CandidateName]:
    names = [CandidateName(species['scientific_name'], 'accepted_name')]
    names += [CandidateName(name, 'catalog_synonym') for name in species['synonyms']]
    if use_gbif and http and species['gbif']:
        try:
            names += gbif_names(species['gbif'], http)
        except SourceUnavailable:
            warnings.append('gbif_unavailable')
    return merge(names)


def latest_release(conn, version: str | None) -> dict[str, Any]:
    if version:
        row = conn.execute("SELECT id, version, doi, files FROM lotus_releases WHERE status = 'ready' AND version = %s", (version,)).fetchone()
    else:
        row = conn.execute("SELECT id, version, doi, files FROM lotus_releases WHERE status = 'ready' ORDER BY imported_at DESC LIMIT 1").fetchone()
    if not row:
        raise AnalysisError('lotus_not_imported', "Aucune version de LOTUS n'est importée sur le serveur de calcul.")
    return {'id': str(row[0]), 'version': row[1], 'doi': row[2], 'files': row[3]}


def upsert_metabolite(conn, structure, *, name: str, iupac: str, cid: int | None, wikidata: str | None,
                      classes: dict[str, str], source: str, warnings: list[str]) -> tuple[str, bool]:
    row = conn.execute(
        """INSERT INTO metabolites (inchikey, preferred_name, iupac_name, molecular_formula, exact_mass, canonical_smiles, inchi,
             pubchem_cid, wikidata_id, np_pathway, np_superclass, np_class, classyfire_class, structure_source, rdkit_version, structure_warnings)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (inchikey) DO UPDATE SET
             preferred_name = CASE WHEN metabolites.preferred_name = '' THEN EXCLUDED.preferred_name ELSE metabolites.preferred_name END,
             iupac_name = CASE WHEN metabolites.iupac_name = '' THEN EXCLUDED.iupac_name ELSE metabolites.iupac_name END,
             pubchem_cid = coalesce(metabolites.pubchem_cid, EXCLUDED.pubchem_cid),
             wikidata_id = coalesce(metabolites.wikidata_id, EXCLUDED.wikidata_id),
             np_pathway = CASE WHEN metabolites.np_pathway = '' THEN EXCLUDED.np_pathway ELSE metabolites.np_pathway END,
             np_superclass = CASE WHEN metabolites.np_superclass = '' THEN EXCLUDED.np_superclass ELSE metabolites.np_superclass END,
             np_class = CASE WHEN metabolites.np_class = '' THEN EXCLUDED.np_class ELSE metabolites.np_class END,
             classyfire_class = CASE WHEN metabolites.classyfire_class = '' THEN EXCLUDED.classyfire_class ELSE metabolites.classyfire_class END,
             updated_at = now()
           RETURNING id, (xmax = 0)""",
        (structure.inchikey, name[:500], iupac[:2000], structure.formula, structure.exact_mass, structure.canonical_smiles,
         structure.inchi, cid, wikidata, classes.get('np_pathway', ''), classes.get('np_superclass', ''), classes.get('np_class', ''),
         classes.get('classyfire_class', ''), source, RDKIT_VERSION, json.dumps(warnings))).fetchone()
    return str(row[0]), bool(row[1])


def _first_cid(value: str | None) -> int | None:
    for part in re.split(r'[|;, ]+', value or ''):
        if part.isdigit() and 0 < int(part) < 2_147_483_647:
            return int(part)
    return None


def _classes(np_pathway, np_superclass, np_class, cf_class) -> dict[str, str]:
    return {'np_pathway': (np_pathway or '')[:300], 'np_superclass': (np_superclass or '')[:300],
            'np_class': (np_class or '')[:300], 'classyfire_class': (cf_class or '')[:300]}


def run_phytochemistry(conn, analysis: dict[str, Any], http: HttpClient | None, check_cancel: Callable[[int], None]) -> Outcome:
    parameters = analysis.get('parameters') or {}
    use_gbif = bool(parameters.get('useGbifSynonyms', True))
    warnings: list[str] = []
    species = load_species(conn, analysis['species_id'])
    release = latest_release(conn, parameters.get('lotusVersion'))
    names = candidate_names(species, http, use_gbif, warnings)
    kinds = {fold(item.name): item for item in names}
    resolved = {'speciesId': species['id'], 'useGbifSynonyms': use_gbif, 'lotusVersion': release['version'],
                'names': [{'name': item.name, 'kind': item.kind} for item in names]}
    input_sha256 = fingerprint({'parameters': resolved, 'lotusFiles': sorted(f['sha256'] for f in release['files'])})
    rows = conn.execute(
        """SELECT o.inchikey, o.organism_name, o.reference_doi, o.reference_wikidata, s.smiles, s.smiles_2d, s.name_traditional,
                  s.name_iupac, s.pubchem_cid, s.wikidata, s.np_pathway, s.np_superclass, s.np_class, s.cf_class
           FROM lotus_occurrences o
           LEFT JOIN lotus_structures s ON s.release_id = o.release_id AND s.inchikey = o.inchikey
           WHERE o.release_id = %s AND lower(o.organism_name) = ANY(%s)
           ORDER BY o.inchikey, o.organism_name, o.reference_doi NULLS LAST, o.reference_wikidata""",
        (release['id'], list(kinds))).fetchall()
    stats = {'occurrences': len(rows), 'structures': 0, 'metabolitesCreated': 0, 'metabolitesReused': 0, 'evidenceCreated': 0,
             'evidenceAlreadyKnown': 0, 'withoutReference': 0, 'invalidStructures': 0, 'structureWarnings': 0}
    invalid: list[dict[str, str]] = []
    matched: dict[str, int] = {}
    metabolite_ids: dict[str, str | None] = {}
    for index, row in enumerate(rows):
        if index % 50 == 0:
            check_cancel(index)
        inchikey, organism, doi, ref_wikidata = row[0], row[1], normalize_doi(row[2]), row[3]
        if inchikey not in metabolite_ids:
            stats['structures'] += 1
            try:
                structure = standardize(row[4] or row[5], expected_inchikey=inchikey)
            except InvalidStructure as error:
                stats['invalidStructures'] += 1
                metabolite_ids[inchikey] = None
                if len(invalid) < MAX_SAMPLES:
                    invalid.append({'inchikey': inchikey, 'reason': error.code})
                continue
            if structure.warnings:
                stats['structureWarnings'] += 1
            structure_warnings = list(structure.warnings) + ([f'lotus_inchikey:{inchikey}'] if structure.inchikey != inchikey else [])
            metabolite_id, created = upsert_metabolite(
                conn, structure, name=row[6] or '', iupac=row[7] or '', cid=_first_cid(row[8]), wikidata=row[9],
                classes=_classes(row[10], row[11], row[12], row[13]), source='lotus', warnings=structure_warnings)
            metabolite_ids[inchikey] = metabolite_id
            stats['metabolitesCreated' if created else 'metabolitesReused'] += 1
        metabolite_id = metabolite_ids[inchikey]
        if metabolite_id is None:
            continue
        if not doi and not ref_wikidata:
            stats['withoutReference'] += 1
            continue
        candidate = kinds.get(fold(organism))
        inserted = conn.execute(
            """INSERT INTO species_metabolite_evidence (species_id, metabolite_id, evidence_level, source, lotus_release_id, matched_name,
                 match_kind, reference_doi, reference_wikidata, analysis_id, created_by)
               VALUES (%s, %s, 'reported', 'lotus', %s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT DO NOTHING RETURNING id""",
            (species['id'], metabolite_id, release['id'], organism, candidate.kind if candidate else 'accepted_name', doi, ref_wikidata,
             analysis['id'], analysis['requested_by'])).fetchone()
        stats['evidenceCreated' if inserted else 'evidenceAlreadyKnown'] += 1
        matched[organism] = matched.get(organism, 0) + 1
    check_cancel(len(rows))
    summary = {**stats, 'namesSearched': len(names), 'matchedNames': [{'name': k, 'occurrences': v, 'kind': kinds[fold(k)].kind}
               for k, v in sorted(matched.items())], 'invalidSamples': invalid, 'warnings': warnings,
               'lotus': {'version': release['version'], 'doi': release['doi']}}
    pending = conn.execute("SELECT count(*) FROM species_metabolite_evidence WHERE analysis_id = %s AND review_status = 'pending'",
                           (analysis['id'],)).fetchone()[0]
    return Outcome('awaiting_validation' if pending else 'completed', summary, input_sha256, tool_versions(release['version']), resolved)


def run_manual_metabolite(conn, analysis: dict[str, Any], http: HttpClient, check_cancel: Callable[[int], None]) -> Outcome:
    parameters = analysis.get('parameters') or {}
    species = load_species(conn, analysis['species_id'])
    cid = parameters.get('pubchemCid')
    doi = normalize_doi(parameters.get('referenceDoi'))
    level = parameters.get('evidenceLevel', 'reported')
    if not isinstance(cid, int) or not 0 < cid < 2_147_483_647:
        raise AnalysisError('invalid_cid', 'Identifiant PubChem (CID) invalide.')
    if not doi:
        raise AnalysisError('invalid_doi', 'DOI invalide.')
    if level not in EVIDENCE_LEVELS:
        raise AnalysisError('invalid_level', 'Niveau de preuve invalide.')
    try:
        handle = http.get_json(f'https://doi.org/api/handles/{urllib.parse.quote(doi, safe="/")}')
        if handle.get('responseCode') != 1:
            raise AnalysisError('doi_not_found', "Ce DOI n'est pas enregistré auprès de doi.org.")
    except NotFound:
        raise AnalysisError('doi_not_found', "Ce DOI n'est pas enregistré auprès de doi.org.") from None
    except SourceUnavailable:
        raise AnalysisError('doi_check_unavailable', 'doi.org ne répond pas ; relancez la saisie plus tard.') from None
    check_cancel(0)
    try:
        data = http.get_json(f'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/property/'
                             'Title,IUPACName,MolecularFormula,SMILES,InChIKey/JSON')
        properties = data['PropertyTable']['Properties'][0]
    except NotFound:
        raise AnalysisError('pubchem_cid_not_found', "Ce CID n'existe pas dans PubChem.") from None
    except SourceUnavailable:
        raise AnalysisError('pubchem_unavailable', 'PubChem ne répond pas ; relancez la saisie plus tard.') from None
    except (KeyError, IndexError, TypeError):
        raise AnalysisError('pubchem_unexpected', 'Réponse PubChem inattendue.') from None
    try:
        structure = standardize(properties.get('SMILES'), expected_inchikey=properties.get('InChIKey'))
    except InvalidStructure as error:
        raise AnalysisError('invalid_structure', f'Structure PubChem refusée par RDKit ({error.code}).') from None
    lotus = conn.execute(
        """SELECT s.np_pathway, s.np_superclass, s.np_class, s.cf_class FROM lotus_structures s JOIN lotus_releases r ON r.id = s.release_id
           WHERE r.status = 'ready' AND s.inchikey = %s ORDER BY r.imported_at DESC LIMIT 1""", (structure.inchikey,)).fetchone()
    metabolite_id, created = upsert_metabolite(
        conn, structure, name=str(properties.get('Title') or ''), iupac=str(properties.get('IUPACName') or ''), cid=cid, wikidata=None,
        classes=_classes(*lotus) if lotus else {}, source='pubchem', warnings=list(structure.warnings))
    text = lambda key, size: str(parameters.get(key) or '').strip()[:size]  # noqa: E731
    inserted = conn.execute(
        """INSERT INTO species_metabolite_evidence (species_id, metabolite_id, evidence_level, source, matched_name, match_kind, reference_doi,
             reference_checked, plant_part, extract_type, method, note, analysis_id, created_by)
           VALUES (%s, %s, %s, 'manual', %s, 'accepted_name', %s, true, %s, %s, %s, %s, %s, %s)
           ON CONFLICT DO NOTHING RETURNING id""",
        (species['id'], metabolite_id, level, species['scientific_name'], doi, text('plantPart', 120), text('extractType', 120),
         text('method', 200), text('note', 1000), analysis['id'], analysis['requested_by'])).fetchone()
    resolved = {'speciesId': species['id'], 'pubchemCid': cid, 'referenceDoi': doi, 'evidenceLevel': level}
    summary = {'metabolitesCreated': int(created), 'metabolitesReused': int(not created), 'evidenceCreated': int(bool(inserted)),
               'evidenceAlreadyKnown': int(not inserted), 'inchikey': structure.inchikey, 'name': str(properties.get('Title') or ''),
               'structureWarnings': list(structure.warnings)}
    return Outcome('awaiting_validation' if inserted else 'completed', summary, fingerprint(resolved), tool_versions(), resolved)


ENGINES = {'phytochemistry': run_phytochemistry, 'manual_metabolite': run_manual_metabolite}
