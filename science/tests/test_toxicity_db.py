"""Moteur d'import toxicologique sur PostgreSQL (schéma E2E, transaction annulée). Voir test_phytochemistry_db."""

from __future__ import annotations

import hashlib
import json
import os
import uuid

import psycopg
import pytest

from ethnovigil_science.analysis import AnalysisError
from ethnovigil_science.config import database_url
from ethnovigil_science.toxicity import run_toxicity_import

SCHEMA = 'ethnovigil_e2e'
QUERCETIN = 'C1=CC(=C(C=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O)O)O)O)O'


@pytest.fixture
def conn():
    try:
        connection = psycopg.connect(os.environ.get('E2E_DATABASE_URL') or database_url(), options=f'-c search_path={SCHEMA}')
    except (psycopg.OperationalError, SystemExit) as error:
        pytest.skip(f'PostgreSQL unavailable: {type(error).__name__}')
    if not connection.execute("SELECT to_regclass('ethnovigil_e2e.toxicity_predictions') IS NOT NULL").fetchone()[0]:
        connection.close()
        pytest.skip('E2E schema not migrated (run npm run test:e2e first)')
    yield connection
    connection.rollback()
    connection.close()


def seed(conn, tmp_path, content: bytes, *, tool='protox3', validation='validated', store=True):
    """Crée une espèce validée, une molécule, un lot et son fichier. Le stockage privé est simulé par tmp_path."""
    user = conn.execute("""INSERT INTO users (email, display_name, password_hash, role) VALUES (%s, 'Test J8', 'not-a-hash', 'collector')
                           RETURNING id""", (f'j8-{uuid.uuid4()}@example.test',)).fetchone()[0]
    species = conn.execute("""INSERT INTO botanical_species (scientific_name, genus, family, created_by, validation_status)
                              VALUES (%s, 'Testtoxica', 'Testaceae', %s, %s) RETURNING id""",
                           (f'Testtoxica {uuid.uuid4().hex[:6]}', user, validation)).fetchone()[0]
    inchikey = f'{uuid.uuid4().hex[:14].upper().translate(str.maketrans("0123456789", "ABCDEFGHIJ"))}-UHFFFAOYSA-N'
    metabolite = conn.execute("""INSERT INTO metabolites (inchikey, preferred_name, molecular_formula, canonical_smiles, structure_source,
                                 rdkit_version) VALUES (%s, 'Molécule test', 'C15H10O7', %s, 'pubchem', '2026.09.2') RETURNING id""",
                              (inchikey, QUERCETIN)).fetchone()[0]
    sha256 = hashlib.sha256(content).hexdigest()
    object_key = f'insilico/toxicity/{uuid.uuid4()}/{sha256[:16]}.csv'
    if store:
        path = tmp_path / object_key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
    analysis = conn.execute("""INSERT INTO insilico_analyses (kind, species_id, requested_by, status, parameters)
                               VALUES ('toxicity_import', %s, %s, 'running', '{}'::jsonb) RETURNING id""", (species, user)).fetchone()[0]
    submission = conn.execute("""INSERT INTO toxicity_submissions (species_id, tool, tool_version, request_sha256, source_file_name,
                                 source_sha256, source_bytes, object_key, analysis_id, requested_by, status)
                                 VALUES (%s, %s, '3.0', %s, 'protox.csv', %s, %s, %s, %s, %s, 'importing') RETURNING id""",
                              (species, tool, 'a' * 64, sha256, len(content), object_key, analysis, user)).fetchone()[0]
    conn.execute('INSERT INTO toxicity_submission_molecules (submission_id, metabolite_id, submitted_smiles) VALUES (%s, %s, %s)',
                 (submission, metabolite, QUERCETIN))
    return {'id': str(analysis), 'species_id': str(species), 'requested_by': str(user), 'parameters': {},
            'submission': str(submission), 'metabolite': str(metabolite), 'inchikey': inchikey}


def no_cancel(_: int) -> None:
    return None


@pytest.fixture
def storage(tmp_path, monkeypatch):
    monkeypatch.setenv('MEDIA_STORAGE_PATH', str(tmp_path))
    return tmp_path


def test_imports_a_results_file_and_leaves_absent_values_null(conn, storage, fixtures_dir):
    content = (fixtures_dir / 'toxicity_results_example.csv').read_bytes()
    analysis = seed(conn, storage, content)
    outcome = run_toxicity_import(conn, analysis, None, no_cancel)
    assert outcome.status == 'awaiting_validation'
    assert outcome.summary['predictions'] == 10 and outcome.summary['molecules'] == 1
    assert outcome.summary['unmatchedInputs'] == ['CCO']
    assert outcome.input_sha256 == hashlib.sha256(content).hexdigest()

    rows = dict(conn.execute("""SELECT endpoint_key, row(outcome, numeric_value, unit, probability, model_version)::text
                                FROM toxicity_predictions WHERE submission_id = %s""", (analysis['submission'],)).fetchall())
    assert rows['ld50'] == '(value,1234,mg/kg,0.67,3.0)'
    assert rows['cytotoxicity'] == '(inactive,,,,3.0)'  # aucune valeur inventée
    status, summary = conn.execute('SELECT status, result_summary FROM toxicity_submissions WHERE id = %s',
                                   (analysis['submission'],)).fetchone()
    assert status == 'awaiting_validation' and summary['tool'] == 'protox3'


def test_refuses_a_file_that_does_not_match_the_batch(conn, storage):
    content = b'input,type,Target,Prediction,Probability\nCCO,toxicity model,Hepatotoxicity,1,0.5\n'
    analysis = seed(conn, storage, content)
    with pytest.raises(AnalysisError) as error:
        run_toxicity_import(conn, analysis, None, no_cancel)
    assert error.value.code == 'no_prediction_matched'
    assert conn.execute('SELECT count(*) FROM toxicity_predictions WHERE submission_id = %s', (analysis['submission'],)).fetchone()[0] == 0


def test_refuses_an_unreadable_file(conn, storage):
    analysis = seed(conn, storage, b'rien,du,tout\n1,2,3\n')
    with pytest.raises(AnalysisError) as error:
        run_toxicity_import(conn, analysis, None, no_cancel)
    assert error.value.code == 'unreadable_results'


def test_refuses_an_altered_or_missing_file(conn, storage, fixtures_dir):
    content = (fixtures_dir / 'toxicity_results_example.csv').read_bytes()
    analysis = seed(conn, storage, content)
    (storage / conn.execute('SELECT object_key FROM toxicity_submissions WHERE id = %s', (analysis['submission'],)).fetchone()[0]).write_bytes(content + b'x')
    with pytest.raises(AnalysisError) as error:
        run_toxicity_import(conn, analysis, None, no_cancel)
    assert error.value.code == 'results_file_altered'

    absent = seed(conn, storage, b'input,type,Target,Prediction\nX,toxicity model,Y,1\n', store=False)
    with pytest.raises(AnalysisError) as missing:
        run_toxicity_import(conn, absent, None, no_cancel)
    assert missing.value.code == 'results_file_missing'


def test_refuses_an_unvalidated_species(conn, storage, fixtures_dir):
    analysis = seed(conn, storage, (fixtures_dir / 'toxicity_results_example.csv').read_bytes(), validation='draft')
    with pytest.raises(AnalysisError) as error:
        run_toxicity_import(conn, analysis, None, no_cancel)
    assert error.value.code == 'species_not_validated'


# --- Fichier rattaché à une molécule (amendement de l'ADR-0027 du 22 décembre 2026) ------------------------------


def bind_to_molecule(conn, analysis, content: bytes, storage):
    """Déplace le fichier du lot vers SA molécule : c'est ce que fait le dépôt par molécule."""
    sha256 = hashlib.sha256(content).hexdigest()
    object_key = f'insilico/toxicity/{analysis["submission"]}/{analysis["metabolite"]}/{sha256[:16]}.csv'
    path = storage / object_key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    # Le lot n'a plus de fichier à lui : seule la molécule en porte un, et le job pointe sur elle.
    conn.execute("""UPDATE toxicity_submissions SET source_sha256 = NULL, source_bytes = NULL, object_key = NULL,
                    analysis_id = NULL WHERE id = %s""", (analysis['submission'],))
    conn.execute("""UPDATE toxicity_submission_molecules SET source_file_name = 'protox-web.csv', source_sha256 = %s,
                    source_bytes = %s, object_key = %s, analysis_id = %s, deposited_at = now()
                    WHERE submission_id = %s AND metabolite_id = %s""",
                 (sha256, len(content), object_key, analysis['id'], analysis['submission'], analysis['metabolite']))


def test_imports_the_real_web_export_bound_to_its_molecule(conn, storage, fixtures_dir):
    """Le vrai fichier de l'interface web de ProTox : aucune colonne ne nomme sa molécule, le dépôt la désigne."""
    content = (fixtures_dir / 'protox3_web_tamoxifen.csv').read_bytes()
    analysis = seed(conn, storage, content, store=False)
    bind_to_molecule(conn, analysis, content, storage)

    outcome = run_toxicity_import(conn, analysis, None, no_cancel)
    assert outcome.status == 'awaiting_validation'
    assert outcome.summary['predictions'] == 45 and outcome.summary['molecules'] == 1
    assert outcome.summary['skippedRows'] == 0 and outcome.summary['mismatchedRows'] == 0
    assert outcome.summary['boundMolecule'] == analysis['metabolite']

    categories = dict(conn.execute("""SELECT category, count(*)::int FROM toxicity_predictions
                                      WHERE submission_id = %s GROUP BY 1""", (analysis['submission'],)).fetchall())
    assert categories == {'organ': 5, 'endpoint': 8, 'pathway': 12, 'mie': 14, 'metabolism': 6}
    # Ni toxicité aiguë ni cibles dans cet export : rien n'est inventé pour combler ce manque.
    assert 'acute' not in categories and 'target' not in categories
    imported = conn.execute("""SELECT imported_at FROM toxicity_submission_molecules
                               WHERE submission_id = %s AND metabolite_id = %s""",
                            (analysis['submission'], analysis['metabolite'])).fetchone()[0]
    assert imported is not None


def test_a_bound_file_naming_another_molecule_attributes_nothing(conn, storage):
    """Garde-fou : un fichier déposé sur la mauvaise molécule compte ses lignes refusées, il n'en attribue aucune."""
    content = b'input,Classification,Target,Prediction,Probability\nCCO,Organ toxicity,Hepatotoxicity,Active,0.9\n'
    analysis = seed(conn, storage, content, store=False)
    bind_to_molecule(conn, analysis, content, storage)
    with pytest.raises(AnalysisError) as error:
        run_toxicity_import(conn, analysis, None, no_cancel)
    assert error.value.code == 'no_prediction_matched'
    assert conn.execute('SELECT count(*) FROM toxicity_predictions WHERE submission_id = %s',
                        (analysis['submission'],)).fetchone()[0] == 0
