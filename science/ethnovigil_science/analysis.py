"""Éléments communs aux moteurs d'analyse in silico : erreurs, résultat, versions et lecture de l'espèce."""

from __future__ import annotations

import hashlib
import json
import platform
from dataclasses import dataclass, field
from typing import Any

from . import VERSION
from .chemistry import RDKIT_VERSION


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
