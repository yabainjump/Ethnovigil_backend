"""Moteurs phytochimiques sur PostgreSQL, dans le schéma E2E (`ethnovigil_e2e`, créé par `npm run test:e2e`).

Chaque test s'exécute dans une transaction annulée à la fin : aucune donnée n'est conservée. Le test est ignoré si
le schéma E2E n'a pas encore les tables J7.
"""

from __future__ import annotations

import json
import os
import uuid

import psycopg
import pytest

from ethnovigil_science.config import database_url
from ethnovigil_science.phytochemistry import AnalysisError, Cancelled, run_manual_metabolite, run_phytochemistry

SCHEMA = 'ethnovigil_e2e'


@pytest.fixture
def conn():
    try:
        connection = psycopg.connect(os.environ.get('E2E_DATABASE_URL') or database_url(), options=f'-c search_path={SCHEMA}')
    except (psycopg.OperationalError, SystemExit) as error:
        pytest.skip(f'PostgreSQL unavailable: {type(error).__name__}')
    ready = connection.execute("SELECT to_regclass('ethnovigil_e2e.species_metabolite_evidence') IS NOT NULL").fetchone()[0]
    if not ready:
        connection.close()
        pytest.skip('E2E schema not migrated (run npm run test:e2e first)')
    assert connection.execute('SELECT current_schema()').fetchone()[0] == SCHEMA
    yield connection
    connection.rollback()
    connection.close()


def seed(conn, ndole_occurrences, ndole_structures, validation='validated'):
    user = conn.execute("""INSERT INTO users (email, display_name, password_hash, role) VALUES (%s, 'Test J7', 'not-a-hash', 'collector')
                           RETURNING id""", (f'j7-{uuid.uuid4()}@example.test',)).fetchone()[0]
    species = conn.execute("""INSERT INTO botanical_species (scientific_name, genus, family, created_by, validation_status, external_identifiers)
                              VALUES (%s, 'Vernonia', 'Asteraceae', %s, %s, %s) RETURNING id""",
                           (f'Vernonia amygdalina {uuid.uuid4().hex[:6]}', user, validation, json.dumps({'gbif': '5397785'}))).fetchone()[0]
    # Le nom du catalogue est rendu unique pour le test : seul le synonyme GBIF permet de retrouver LOTUS.
    release = conn.execute("""INSERT INTO lotus_releases (version, doi, license, source_url, files, importer_version, status, imported_at)
                              VALUES (%s, '10.5281/zenodo.19360665', 'CC-BY-4.0', 'https://zenodo.org/records/19360665', %s, 'test', 'ready', now() + interval '1 day')
                              RETURNING id""", (f'test-{uuid.uuid4().hex[:8]}', json.dumps([{'sha256': 'a' * 64}]))).fetchone()[0]
    with conn.cursor().copy('COPY lotus_occurrences (release_id, inchikey, organism_name, organism_wikidata, reference_doi, reference_wikidata, manual_validation) FROM STDIN') as copy:
        for r in ndole_occurrences:
            copy.write_row((release, r['inchikey'], r['organism_name'], r['organism_wikidata'] or None, r['reference_doi'] or None,
                            r['reference_wikidata'] or None, r['manual_validation'] or None))
    columns = ['inchikey', 'wikidata', 'inchi', 'smiles', 'smiles_2d', 'formula', 'exact_mass', 'xlogp', 'pubchem_cid', 'name_iupac',
               'name_traditional', 'np_pathway', 'np_superclass', 'np_class', 'cf_superclass', 'cf_class', 'cf_direct_parent']
    with conn.cursor().copy(f'COPY lotus_structures (release_id, {", ".join(columns)}) FROM STDIN') as copy:
        for r in ndole_structures:
            copy.write_row((release, *[r[c] or None for c in columns]))
    analysis = conn.execute("""INSERT INTO insilico_analyses (kind, species_id, requested_by, parameters, status) VALUES ('phytochemistry', %s, %s, '{}', 'running')
                               RETURNING id""", (species, user)).fetchone()[0]
    return {'id': str(analysis), 'species_id': str(species), 'requested_by': str(user), 'parameters': {}}


def no_cancel(_: int) -> None:
    return None


def test_ndole_analysis_creates_pending_evidence_and_is_idempotent(conn, ndole_occurrences, ndole_structures, gbif_routes, fake_http):
    analysis = seed(conn, ndole_occurrences, ndole_structures)
    outcome = run_phytochemistry(conn, analysis, fake_http(gbif_routes), no_cancel)
    summary = outcome.summary
    assert outcome.status == 'awaiting_validation'
    assert summary['occurrences'] == 48 and summary['structures'] == 35 and summary['invalidStructures'] == 0
    assert summary['evidenceCreated'] + summary['withoutReference'] == 48
    assert summary['matchedNames'] == [{'name': 'Gymnanthemum amygdalinum', 'occurrences': summary['evidenceCreated'], 'kind': 'gbif_accepted'}]
    assert len(outcome.input_sha256) == 64 and outcome.tool_versions['rdkit']
    rows = conn.execute("SELECT review_status, match_kind, evidence_level, source FROM species_metabolite_evidence WHERE species_id = %s",
                        (analysis['species_id'],)).fetchall()
    assert len(rows) == summary['evidenceCreated']
    assert {tuple(row) for row in rows} == {('pending', 'gbif_accepted', 'reported', 'lotus')}

    again = run_phytochemistry(conn, {**analysis, 'id': analysis['id']}, fake_http(gbif_routes), no_cancel)
    assert again.summary['evidenceCreated'] == 0
    assert again.summary['evidenceAlreadyKnown'] == summary['evidenceCreated']
    assert again.input_sha256 == outcome.input_sha256  # mêmes entrées, même empreinte


def test_without_gbif_the_synonym_is_not_found(conn, ndole_occurrences, ndole_structures, fake_http):
    analysis = seed(conn, ndole_occurrences, ndole_structures)
    analysis['parameters'] = {'useGbifSynonyms': False}
    outcome = run_phytochemistry(conn, analysis, fake_http({}), no_cancel)
    assert outcome.status == 'completed' and outcome.summary['occurrences'] == 0


def test_unvalidated_species_is_refused(conn, ndole_occurrences, ndole_structures, fake_http):
    analysis = seed(conn, ndole_occurrences, ndole_structures, validation='draft')
    with pytest.raises(AnalysisError) as error:
        run_phytochemistry(conn, analysis, fake_http({}), no_cancel)
    assert error.value.code == 'species_not_validated'


def test_cancellation_leaves_no_partial_result(conn, ndole_occurrences, ndole_structures, gbif_routes, fake_http):
    analysis = seed(conn, ndole_occurrences, ndole_structures)

    def cancel_after_start(done: int) -> None:
        if done > 0:
            raise Cancelled()

    with pytest.raises(Cancelled):
        with conn.transaction():
            run_phytochemistry(conn, analysis, fake_http(gbif_routes), cancel_after_start)
    count = conn.execute('SELECT count(*) FROM species_metabolite_evidence WHERE species_id = %s', (analysis['species_id'],)).fetchone()[0]
    assert count == 0


def test_manual_metabolite_checks_doi_and_structure(conn, ndole_occurrences, ndole_structures, fake_http):
    from conftest import FIXTURES
    analysis = seed(conn, ndole_occurrences, ndole_structures)
    pubchem = json.loads((FIXTURES / 'pubchem_cid_5280343.json').read_text(encoding='utf-8'))
    handle = json.loads((FIXTURES / 'doi_handle_10.1055_s-2007-969351.json').read_text(encoding='utf-8'))
    http = fake_http({'https://doi.org/api/handles/10.1055/s-2007-969351': handle,
                      'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/5280343/': pubchem})
    manual = {**analysis, 'parameters': {'pubchemCid': 5280343, 'referenceDoi': 'https://doi.org/10.1055/S-2007-969351',
                                         'evidenceLevel': 'identified', 'plantPart': 'feuilles'}}
    outcome = run_manual_metabolite(conn, manual, http, no_cancel)
    assert outcome.status == 'awaiting_validation'
    assert outcome.summary['inchikey'] == 'REFJWTPEDVJJIY-UHFFFAOYSA-N' and outcome.summary['name'] == 'Quercetin'
    row = conn.execute("""SELECT e.evidence_level, e.reference_doi, e.reference_checked, e.plant_part, m.np_pathway FROM species_metabolite_evidence e
                          JOIN metabolites m ON m.id = e.metabolite_id WHERE e.analysis_id = %s""", (analysis['id'],)).fetchone()
    assert row[:4] == ('identified', '10.1055/s-2007-969351', True, 'feuilles')
    assert row[4] == 'Shikimates and Phenylpropanoids'  # classe NPClassifier reprise de LOTUS

    unknown = {**manual, 'parameters': {**manual['parameters'], 'referenceDoi': '10.9999/absent'}}
    with pytest.raises(AnalysisError) as error:
        run_manual_metabolite(conn, unknown, http, no_cancel)
    assert error.value.code == 'doi_not_found'
