"""Configuration du worker : DATABASE_URL vient de l'environnement ou, en développement, du .env du backend."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]
SCIENCE_DIR = BACKEND_DIR / 'science'
MANIFEST_PATH = SCIENCE_DIR / 'lotus-manifest.json'


def _dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    for line in path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def database_url() -> str:
    url = os.environ.get('DATABASE_URL') or _dotenv(BACKEND_DIR / '.env').get('DATABASE_URL', '')
    if not url:
        raise SystemExit('DATABASE_URL is required (environment or ethnovigil_backend/.env)')
    return url


def media_storage_path() -> Path:
    """Stockage privé des fichiers déposés (ADR-0009) : même racine que l'API, hors racine web."""
    value = os.environ.get('MEDIA_STORAGE_PATH') or _dotenv(BACKEND_DIR / '.env').get('MEDIA_STORAGE_PATH', '.local/media')
    path = Path(value)
    return path if path.is_absolute() else (BACKEND_DIR / path)


def database_schema() -> str | None:
    """Schéma facultatif (tests sur le schéma E2E). Restreint à un identifiant simple."""
    schema = os.environ.get('SCIENCE_DB_SCHEMA', '').strip()
    if schema and not schema.replace('_', '').isalnum():
        raise SystemExit('SCIENCE_DB_SCHEMA must be a plain identifier')
    return schema or None
