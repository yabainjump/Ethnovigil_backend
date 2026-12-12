"""Vérification des références (ADR-0033), sur PostgreSQL, dans le schéma E2E.

Ce que ces tests gardent : un lien introuvable n'écarte jamais la relation, une panne de doi.org ne marque rien, et
une référence sans DOI n'est pas comptée comme un échec.
"""

from __future__ import annotations

import json
import os
import uuid

import psycopg
import pytest

from ethnovigil_science.config import database_url
from ethnovigil_science.http import SourceUnavailable
from ethnovigil_science.references import run_reference_check

SCHEMA = 'ethnovigil_e2e'
RESOLVED = {'responseCode': 1, 'handle': 'x'}
NOT_FOUND = {'responseCode': 100}


@pytest.fixture
def conn():
    try:
        connection = psycopg.connect(os.environ.get('E2E_DATABASE_URL') or database_url(), options=f'-c search_path={SCHEMA}')
    except (psycopg.OperationalError, SystemExit) as error:
        pytest.skip(f'PostgreSQL unavailable: {type(error).__name__}')
    ready = connection.execute(
        "SELECT to_regclass('ethnovigil_e2e.species_metabolite_evidence') IS NOT NULL").fetchone()[0]
    column = ready and connection.execute(
        """SELECT count(*) FROM information_schema.columns WHERE table_schema = 'ethnovigil_e2e'
           AND table_name = 'species_metabolite_evidence' AND column_name = 'reference_check_result'""").fetchone()[0]
    if not column:
        connection.close()
        pytest.skip('E2E schema not migrated (run npm run test:e2e first)')
    yield connection
    connection.rollback()
    connection.close()


def seed(conn, references: list[tuple[str | None, str | None]]):
    """Une espèce et autant de relations que de références, toutes non vérifiées."""
    user = conn.execute("""INSERT INTO users (email, display_name, password_hash, role)
                           VALUES (%s, 'Test J9', 'not-a-hash', 'reviewer') RETURNING id""",
                        (f'j9-{uuid.uuid4()}@example.test',)).fetchone()[0]
    species = conn.execute("""INSERT INTO botanical_species (scientific_name, genus, family, created_by, validation_status, external_identifiers)
                              VALUES (%s, 'Vernonia', 'Asteraceae', %s, 'validated', %s) RETURNING id""",
                           (f'Vernonia amygdalina {uuid.uuid4().hex[:6]}', user, json.dumps({}))).fetchone()[0]
    release = conn.execute("""INSERT INTO lotus_releases (version, doi, license, source_url, files, importer_version, status, imported_at)
                              VALUES (%s, '10.5281/zenodo.19360665', 'CC-BY-4.0', 'https://zenodo.org/records/19360665', %s, 'test', 'ready', now())
                              RETURNING id""", (f'test-{uuid.uuid4().hex[:8]}', json.dumps([{'sha256': 'a' * 64}]))).fetchone()[0]
    analysis = conn.execute("""INSERT INTO insilico_analyses (kind, species_id, requested_by, parameters, status)
                               VALUES ('reference_check', %s, %s, '{}', 'running') RETURNING id""", (species, user)).fetchone()[0]
    ids = []
    for index, (doi, wikidata) in enumerate(references):
        inchikey = f'{chr(65 + index)}EFJWTPEDVJJIY-UHFFFAOYSA-N'
        metabolite = conn.execute(
            """INSERT INTO metabolites (inchikey, canonical_smiles, inchi, molecular_formula, structure_source, rdkit_version)
               VALUES (%s, 'CCO', 'InChI=1S/C2H6O', 'C2H6O', 'lotus', 'test')
               ON CONFLICT (inchikey) DO UPDATE SET inchikey = EXCLUDED.inchikey RETURNING id""", (inchikey,)).fetchone()[0]
        ids.append(str(conn.execute(
            """INSERT INTO species_metabolite_evidence (species_id, metabolite_id, evidence_level, source, lotus_release_id, matched_name,
                 match_kind, reference_doi, reference_wikidata, analysis_id, created_by)
               VALUES (%s, %s, 'reported', 'lotus', %s, 'Vernonia amygdalina', 'accepted_name', %s, %s, %s, %s) RETURNING id""",
            (species, metabolite, release, doi, wikidata, analysis, user)).fetchone()[0]))
    return {'id': str(analysis), 'species_id': str(species), 'requested_by': str(user), 'parameters': {}}, ids


def results(conn, ids):
    rows = conn.execute("""SELECT id, reference_checked, reference_check_result, reference_checked_at
                           FROM species_metabolite_evidence WHERE id = ANY(%s)""", (ids,)).fetchall()
    return {str(row[0]): (row[1], row[2], row[3]) for row in rows}


def no_cancel(_: int) -> None:
    return None


class Doi:
    """doi.org simulé : `known` résout, le reste est introuvable, `down` lève une indisponibilité."""

    def __init__(self, known: set[str], down: bool = False):
        self.known, self.down, self.calls = known, down, []

    def get_json(self, url: str):
        self.calls.append(url)
        if self.down:
            raise SourceUnavailable(url)
        doi = url.split('/api/handles/', 1)[1]
        return RESOLVED if doi in self.known else NOT_FOUND


def test_resolved_and_missing_links_are_recorded_without_removing_anything(conn):
    analysis, ids = seed(conn, [('10.1055/s-2007-969351', None), ('10.9999/inexistant', None)])
    outcome = run_reference_check(conn, analysis, Doi({'10.1055/s-2007-969351'}), no_cancel)
    assert outcome.status == 'completed'
    assert outcome.summary['resolved'] == 1 and outcome.summary['notFound'] == 1 and outcome.summary['remaining'] == 0
    state = results(conn, ids)
    assert state[ids[0]][:2] == (True, 'resolved') and state[ids[0]][2] is not None
    assert state[ids[1]][:2] == (True, 'not_found')
    # Le lien introuvable ne fait disparaître aucune relation : la décision revient au réviseur.
    assert conn.execute('SELECT count(*) FROM species_metabolite_evidence WHERE species_id = %s',
                        (analysis['species_id'],)).fetchone()[0] == 2


def test_a_reference_without_doi_is_counted_apart_and_never_marked_as_failed(conn):
    analysis, ids = seed(conn, [(None, 'Q42'), ('pas-un-doi', None)])
    outcome = run_reference_check(conn, analysis, Doi(set()), no_cancel)
    assert outcome.summary['withoutDoi'] == 2 and outcome.summary['notFound'] == 0
    assert all(state[:2] == (False, None) for state in results(conn, ids).values())
    assert outcome.summary['remaining'] == 2


def test_an_unavailable_service_marks_nothing_and_stops_after_a_few_failures(conn):
    analysis, ids = seed(conn, [(f'10.1000/x{index}', None) for index in range(10)])
    http = Doi(set(), down=True)
    outcome = run_reference_check(conn, analysis, http, no_cancel)
    assert outcome.summary['unavailable'] == 5 and outcome.summary['resolved'] == 0 and outcome.summary['notFound'] == 0
    assert len(http.calls) == 5  # on arrête d'insister : doi.org est en panne
    assert all(state[:2] == (False, None) for state in results(conn, ids).values())
    assert outcome.summary['remaining'] == 10


def test_an_already_checked_reference_is_not_asked_again(conn):
    analysis, ids = seed(conn, [('10.1/a', None)])
    conn.execute("""UPDATE species_metabolite_evidence SET reference_checked = true, reference_check_result = 'resolved'
                    WHERE id = %s""", (ids[0],))
    http = Doi({'10.1/a'})
    outcome = run_reference_check(conn, analysis, http, no_cancel)
    assert outcome.summary['examined'] == 0 and http.calls == []
