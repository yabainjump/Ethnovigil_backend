"""Fixtures : lignes réelles de LOTUS 260413 pour le ndolé et réponses réelles de GBIF, PubChem et doi.org (voir fixtures/README.md)."""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

import pytest

SCIENCE_DIR = Path(__file__).resolve().parents[1]
FIXTURES = Path(__file__).resolve().parent / 'fixtures'
sys.path.insert(0, str(SCIENCE_DIR))

from ethnovigil_science.http import NotFound  # noqa: E402


def read_csv(name: str) -> list[dict[str, str]]:
    with (FIXTURES / name).open(encoding='utf-8', newline='') as handle:
        return list(csv.DictReader(handle))


@pytest.fixture(scope='session')
def fixtures_dir() -> Path:
    return FIXTURES


@pytest.fixture(scope='session')
def ndole_structures() -> list[dict[str, str]]:
    return read_csv('lotus_ndole_structures.csv')


@pytest.fixture(scope='session')
def ndole_occurrences() -> list[dict[str, str]]:
    return read_csv('lotus_ndole_occurrences.csv')


class FakeHttp:
    """Répond à partir des fixtures ; une URL inconnue est traitée comme introuvable (404)."""

    def __init__(self, routes: dict[str, object]):
        self.routes = routes
        self.calls: list[str] = []

    def get_json(self, url: str):
        self.calls.append(url)
        for prefix, payload in self.routes.items():
            if url.startswith(prefix):
                return payload
        raise NotFound(url)


@pytest.fixture(scope='session')
def gbif_routes() -> dict[str, object]:
    data = json.loads((FIXTURES / 'gbif_ndole.json').read_text(encoding='utf-8'))
    return {
        'https://api.gbif.org/v1/species/5397785': data['usage_5397785'],
        'https://api.gbif.org/v1/species/3130899/synonyms': data['synonyms_3130899'],
        'https://api.gbif.org/v1/species/3130899': data['usage_3130899'],
    }


@pytest.fixture
def fake_http():
    return FakeHttp
