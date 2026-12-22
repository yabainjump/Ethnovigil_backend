"""Lecture d'un fichier de résultats de prédiction toxicologique (J8, ADR-0027).

Le chercheur exécute l'outil lui-même, puis dépose son fichier. Ce module :
- lit le fichier selon un profil déclaré dans `toxicity-profiles.json` ;
- rapproche chaque ligne d'une molécule réellement soumise, par InChIKey recalculé avec RDKit ;
- n'écrit que ce que le fichier contient.

Règle non négociable (§ 2.4.16) : une valeur, une classe ou une confiance absente du fichier reste nulle. Rien
n'est estimé, arrondi par défaut ou complété. Une ligne incompréhensible est comptée et écartée, jamais devinée.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .analysis import AnalysisError, Outcome, load_species, tool_versions
from .chemistry import InvalidStructure, standardize
from .config import SCIENCE_DIR, media_storage_path

PROFILES_PATH = SCIENCE_DIR / 'toxicity-profiles.json'
MAX_ROWS = 50_000
MAX_CELL = 2_000
NUMBER = re.compile(r'-?\d+(?:[.,]\d+)?(?:[eE][-+]?\d+)?')


class UnreadableResults(ValueError):
    """Fichier illisible ou dont les colonnes ne correspondent à aucun profil connu."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class Prediction:
    metabolite_id: str
    category: str
    endpoint_key: str
    endpoint_label: str
    outcome: str | None
    numeric_value: float | None
    unit: str | None
    class_label: str | None
    probability: float | None
    raw_row: dict[str, str]
    model_name: str


@dataclass
class ParseReport:
    predictions: list[Prediction] = field(default_factory=list)
    rows: int = 0
    matched_molecules: set[str] = field(default_factory=set)
    unmatched_inputs: list[str] = field(default_factory=list)
    skipped_rows: int = 0
    duplicate_rows: int = 0
    #: Lignes d'un fichier rattaché à une molécule, mais qui en nomment une autre : fichier déposé au mauvais endroit.
    mismatched_rows: int = 0


def load_profiles(path: Path = PROFILES_PATH) -> dict[str, Any]:
    return json.loads(path.read_text(encoding='utf-8'))['profiles']


def fold(value: str | None) -> str:
    return ' '.join((value or '').split()).strip().lower()


def _decode(content: bytes) -> str:
    for encoding in ('utf-8-sig', 'utf-8', 'cp1252', 'latin-1'):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise UnreadableResults('encoding')


def _skip_preamble(text: str) -> str:
    """Écarte les lignes vides et les lignes de commentaire (#) qui précèdent l'en-tête : certains outils en ajoutent."""
    lines = text.splitlines(keepends=True)
    start = 0
    while start < len(lines) and (not lines[start].strip() or lines[start].lstrip().startswith('#')):
        start += 1
    return ''.join(lines[start:])


def _reader(text: str) -> csv.DictReader:
    text = _skip_preamble(text)
    sample = text[:8192]
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=',;\t|')
    except csv.Error:
        dialect = csv.get_dialect('excel')
    return csv.DictReader(io.StringIO(text), dialect=dialect)


def _resolve_columns(fieldnames: list[str] | None, profile: dict[str, Any], require_input: bool = True) -> dict[str, str]:
    """Associe les rôles du profil aux en-têtes réels. `target` et `prediction` sont toujours obligatoires ; `input`
    ne l'est que pour un fichier couvrant plusieurs molécules. Un fichier rattaché à une molécule n'a pas à la nommer :
    l'interface web de ProTox n'accepte qu'une molécule à la fois et son export ne porte aucun identifiant."""
    if not fieldnames:
        raise UnreadableResults('no_header')
    available = {fold(name): name for name in fieldnames if name}
    resolved: dict[str, str] = {}
    for role, candidates in profile['columns'].items():
        for candidate in candidates:
            if fold(candidate) in available:
                resolved[role] = available[fold(candidate)]
                break
    required = ('input', 'target', 'prediction') if require_input else ('target', 'prediction')
    missing = [role for role in required if role not in resolved]
    if missing:
        raise UnreadableResults('missing_columns:' + ','.join(missing))
    return resolved


def _number(value: str | None) -> float | None:
    match = NUMBER.search(value or '')
    if not match:
        return None
    try:
        return float(match.group(0).replace(',', '.'))
    except ValueError:
        return None


def _category(kind: str, target: str, profile: dict[str, Any]) -> str:
    key = fold(target)
    if key in profile['categories']:
        return profile['categories'][key]
    for prefix, category in profile['category_prefixes'].items():
        if key.startswith(fold(prefix)):
            return category
    mapped = profile['kinds'].get(fold(kind))
    return mapped or 'other'


def _probability(raw: str | None, category: str, profile: dict[str, Any]) -> float | None:
    value = _number(raw)
    if value is None:
        return None
    if category == 'acute' and profile['acute'].get('probability_is_percent'):
        value /= 100
    # Une probabilité hors bornes signale un format mal interprété : mieux vaut ne rien écrire.
    return value if 0 <= value <= 1 else None


def _outcome(prediction: str, target: str, category: str, profile: dict[str, Any]) -> tuple[str | None, float | None, str | None, str | None]:
    """Renvoie (outcome, valeur, unité, classe). Tout ce qui n'est pas lisible reste nul."""
    text = fold(prediction)
    if not text:
        return None, None, None, None
    if category == 'acute':
        name = fold(target)
        # La classe de toxicité est un rang (1 à 6), pas une dose : elle reste un libellé, sans unité.
        if any(key in name for key in map(fold, profile['acute']['class_keys'])):
            return 'class', None, None, prediction.strip()[:120]
        if any(key in name for key in map(fold, profile['acute']['ld50_keys'])):
            value = _number(prediction)
            return ('value', value, profile['acute']['unit'], None) if value is not None else (None, None, None, None)
        value = _number(prediction)
        return ('value', value, None, None) if value is not None else ('class', None, None, prediction.strip()[:120])
    if text in map(fold, profile['active_values']):
        return 'active', None, None, None
    if text in map(fold, profile['inactive_values']):
        return 'inactive', None, None, None
    value = _number(prediction)
    if value is not None:
        return 'value', value, None, None
    return 'class', None, None, prediction.strip()[:120]


def build_index(molecules: list[dict[str, str]]) -> dict[str, str]:
    """Clés de rapprochement des molécules soumises : InChIKey du dossier, InChIKey recalculé à partir de la structure
    réellement soumise, structure telle quelle et nom. Le recalcul permet de reconnaître la molécule même si l'outil
    renvoie une autre écriture de la même structure."""
    index: dict[str, str] = {}
    for molecule in molecules:
        keys = [molecule.get('inchikey'), molecule.get('submitted_smiles'), molecule.get('name')]
        if molecule.get('submitted_smiles'):
            try:
                keys.append(standardize(molecule['submitted_smiles']).inchikey)
            except InvalidStructure:
                pass
        for key in keys:
            if key:
                index.setdefault(fold(key), molecule['id'])
                index.setdefault(key.strip(), molecule['id'])
    return index


def match_input(value: str, index: dict[str, str]) -> str | None:
    """Rapproche la colonne d'entrée d'une molécule soumise ; un SMILES est recalculé par RDKit avant comparaison."""
    text = (value or '').strip()
    if not text:
        return None
    for key in (text, fold(text)):
        if key in index:
            return index[key]
    try:
        return index.get(fold(standardize(text).inchikey))
    except InvalidStructure:
        return None


def parse_results(content: bytes, molecules: list[dict[str, str]], profile: dict[str, Any], model_name: str,
                  bound_metabolite_id: str | None = None) -> ParseReport:
    """Lit un fichier de résultats.

    `bound_metabolite_id` désigne la molécule à laquelle le fichier a été rattaché au dépôt. Dans ce cas, le fichier
    n'a pas à nommer sa molécule — l'export de ProTox ne le fait pas. Mais s'il nomme une entrée qui n'est pas
    exactement celle-là — une autre molécule du lot, ou une structure inconnue —, ses lignes sont **écartées et
    comptées**, jamais attribuées : un fichier déposé sur la mauvaise molécule est l'erreur que ce rattachement doit
    rendre visible, pas silencieuse.
    """
    reader = _reader(_decode(content))
    columns = _resolve_columns(reader.fieldnames, profile, require_input=bound_metabolite_id is None)
    index = build_index(molecules)
    report = ParseReport()
    seen: set[tuple[str, str]] = set()
    unmatched: set[str] = set()
    for row in reader:
        report.rows += 1
        if report.rows > MAX_ROWS:
            raise UnreadableResults('too_many_rows')
        cell = lambda role: (row.get(columns[role]) or '')[:MAX_CELL] if role in columns else ''  # noqa: E731
        target = cell('target').strip()
        named = match_input(cell('input'), index) if cell('input').strip() else None
        if bound_metabolite_id is not None:
            # Une ligne qui nomme une entrée doit nommer CELLE-CI. Un nom que l'on ne reconnaît pas compte autant
            # qu'un nom qui désigne une autre molécule : dans les deux cas, ce fichier n'est pas celui qu'on croit.
            if cell('input').strip() and named != bound_metabolite_id:
                report.mismatched_rows += 1
                report.skipped_rows += 1
                continue
            metabolite_id = bound_metabolite_id
        else:
            metabolite_id = named
        if metabolite_id is None or not target:
            report.skipped_rows += 1
            if metabolite_id is None and cell('input').strip() and len(unmatched) < 20:
                unmatched.add(cell('input').strip()[:120])
            continue
        category = _category(cell('kind'), target, profile)
        endpoint_key = fold(target)[:120]
        if (metabolite_id, endpoint_key) in seen:
            report.duplicate_rows += 1
            continue
        seen.add((metabolite_id, endpoint_key))
        outcome, value, unit, class_label = _outcome(cell('prediction'), target, category, profile)
        report.matched_molecules.add(metabolite_id)
        report.predictions.append(Prediction(
            metabolite_id=metabolite_id, category=category, endpoint_key=endpoint_key, endpoint_label=target[:300],
            outcome=outcome, numeric_value=value, unit=unit, class_label=class_label,
            probability=_probability(cell('probability'), category, profile),
            raw_row={key: (value or '')[:MAX_CELL] for key, value in row.items() if key},
            model_name=model_name,
        ))
    if not report.rows:
        raise UnreadableResults('empty_file')
    report.unmatched_inputs = sorted(unmatched)
    return report


def _bound_molecule(conn, analysis_id: str) -> dict[str, Any] | None:
    """Le fichier de ce job est-il rattaché à une molécule ? (amendement de l'ADR-0027 du 22 décembre 2026)

    L'export de l'interface web de ProTox ne nomme pas sa molécule — le formulaire n'en accepte qu'une à la fois —,
    alors la molécule est désignée au dépôt. Un job d'import porte donc soit un fichier de lot, soit un fichier de
    molécule, jamais les deux.
    """
    row = conn.execute(
        """SELECT t.submission_id, t.metabolite_id, t.source_sha256, t.object_key, t.source_file_name,
                  s.species_id, s.tool, s.tool_version
           FROM toxicity_submission_molecules t JOIN toxicity_submissions s ON s.id = t.submission_id
           WHERE t.analysis_id = %s FOR UPDATE OF t""", (analysis_id,)).fetchone()
    if not row:
        return None
    if not row[2] or not row[3]:
        raise AnalysisError('no_results_file', "Aucun fichier de résultats n'a été déposé pour cette molécule.")
    return {'id': str(row[0]), 'metabolite_id': str(row[1]), 'sha256': row[2], 'object_key': row[3],
            'file_name': row[4], 'species_id': str(row[5]), 'tool': row[6], 'tool_version': row[7]}


def _submission(conn, analysis_id: str) -> dict[str, Any]:
    row = conn.execute(
        """SELECT id, species_id, tool, tool_version, source_sha256, object_key, source_file_name
           FROM toxicity_submissions WHERE analysis_id = %s FOR UPDATE""", (analysis_id,)).fetchone()
    if not row:
        raise AnalysisError('submission_not_found', 'Le lot de résultats est introuvable.')
    if not row[4] or not row[5]:
        raise AnalysisError('no_results_file', "Aucun fichier de résultats n'a été déposé pour ce lot.")
    return {'id': str(row[0]), 'species_id': str(row[1]), 'tool': row[2], 'tool_version': row[3],
            'sha256': row[4], 'object_key': row[5], 'file_name': row[6]}


def _read_file(object_key: str, expected_sha256: str) -> bytes:
    root = media_storage_path().resolve()
    path = (root / object_key).resolve()
    if not str(path).startswith(str(root) + os.sep):
        raise AnalysisError('invalid_object_key', 'Chemin de fichier refusé.')
    try:
        content = path.read_bytes()
    except OSError:
        raise AnalysisError('results_file_missing', 'Le fichier déposé est introuvable sur le serveur.') from None
    if hashlib.sha256(content).hexdigest() != expected_sha256:
        raise AnalysisError('results_file_altered', 'Le fichier déposé ne correspond plus à son empreinte.')
    return content


def run_toxicity_import(conn, analysis: dict[str, Any], http, check_cancel) -> Outcome:
    """Importe un fichier de résultats déposé par un chercheur. Aucun appel réseau : tout vient du fichier."""
    species = load_species(conn, analysis['species_id'])
    bound = _bound_molecule(conn, analysis['id'])
    submission = bound or _submission(conn, analysis['id'])
    profiles = load_profiles()
    profile = profiles.get(submission['tool']) or profiles['generic']
    content = _read_file(submission['object_key'], submission['sha256'])
    molecules = [{'id': str(row[0]), 'inchikey': row[1], 'name': row[2], 'submitted_smiles': row[3]} for row in conn.execute(
        """SELECT m.id, m.inchikey, m.preferred_name, s.submitted_smiles FROM toxicity_submission_molecules s
           JOIN metabolites m ON m.id = s.metabolite_id WHERE s.submission_id = %s""", (submission['id'],))]
    if not molecules:
        raise AnalysisError('no_molecules', 'Ce lot ne contient aucune molécule.')
    check_cancel(0)
    model_name = profile.get('label', submission['tool'])
    bound_id = bound['metabolite_id'] if bound else None
    try:
        report = parse_results(content, molecules, profile, model_name, bound_metabolite_id=bound_id)
    except UnreadableResults as error:
        raise AnalysisError('unreadable_results', f'Fichier de résultats illisible ({error.code}).') from None
    if not report.predictions:
        raise AnalysisError('no_prediction_matched',
                            "Aucune ligne de ce fichier n'a pu être lue pour cette molécule. Vérifiez que le fichier est bien celui-ci."
                            if bound else
                            'Aucune ligne du fichier ne correspond aux molécules soumises. Vérifiez que le fichier vient bien de ce lot.')
    check_cancel(len(report.predictions))
    for index, prediction in enumerate(report.predictions):
        if index % 200 == 0:
            check_cancel(index)
        conn.execute(
            """INSERT INTO toxicity_predictions (submission_id, metabolite_id, category, endpoint_key, endpoint_label, outcome,
                 numeric_value, unit, class_label, probability, raw_row, model_name, model_version)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
               ON CONFLICT (submission_id, metabolite_id, endpoint_key) DO NOTHING""",
            (submission['id'], prediction.metabolite_id, prediction.category, prediction.endpoint_key, prediction.endpoint_label,
             prediction.outcome, prediction.numeric_value, prediction.unit, prediction.class_label, prediction.probability,
             json.dumps(prediction.raw_row, ensure_ascii=False), prediction.model_name, submission['tool_version']))
    summary = {'rows': report.rows, 'predictions': len(report.predictions), 'molecules': len(report.matched_molecules),
               'submittedMolecules': len(molecules), 'skippedRows': report.skipped_rows, 'duplicateRows': report.duplicate_rows,
               'mismatchedRows': report.mismatched_rows,
               'unmatchedInputs': report.unmatched_inputs, 'tool': submission['tool'], 'toolVersion': submission['tool_version'],
               'model': model_name, 'fileName': submission['file_name'],
               'boundMolecule': bound_id,
               'categories': sorted({prediction.category for prediction in report.predictions})}
    if bound:
        conn.execute('UPDATE toxicity_submission_molecules SET imported_at = now() WHERE submission_id = %s AND metabolite_id = %s',
                     (submission['id'], bound_id))
    # Le lot devient « à valider » dès qu'un fichier est lu : le réviseur n'attend pas que toutes les molécules
    # soient soumises. Il continue d'accepter les fichiers des molécules restantes.
    conn.execute("""UPDATE toxicity_submissions SET status = 'awaiting_validation', imported_at = now(), molecule_count = %s,
                    result_summary = %s::jsonb WHERE id = %s""",
                 (len(molecules), json.dumps(summary, ensure_ascii=False), submission['id']))
    resolved = {'speciesId': species['id'], 'submissionId': submission['id'], 'tool': submission['tool'],
                'toolVersion': submission['tool_version']}
    return Outcome('awaiting_validation', summary, hashlib.sha256(content).hexdigest(), tool_versions(), resolved)
