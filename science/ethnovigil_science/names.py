"""Noms botaniques interrogés dans LOTUS : nom du catalogue, synonymes du catalogue et, si possible, synonymes GBIF.

Chaque nom garde son origine (`kind`), affichée au réviseur : un synonyme hétérotypique ou « pro parte » peut
désigner une autre plante, et la relation trouvée par ce nom doit être vérifiée avant d'être acceptée.
"""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass

from .http import HttpClient, NotFound

MAX_GBIF_PAGES = 5
GBIF_SYNONYM_KINDS = {
    'HOMOTYPIC_SYNONYM': 'gbif_homotypic_synonym',
    'HETEROTYPIC_SYNONYM': 'gbif_heterotypic_synonym',
    'PROPARTE_SYNONYM': 'gbif_proparte_synonym',
    'SYNONYM': 'gbif_synonym',
}
KIND_PRIORITY = ['accepted_name', 'catalog_synonym', 'gbif_accepted', 'gbif_homotypic_synonym', 'gbif_synonym',
                 'gbif_heterotypic_synonym', 'gbif_proparte_synonym']


@dataclass(frozen=True)
class CandidateName:
    name: str
    kind: str


def fold(name: str) -> str:
    """Clé de comparaison : Unicode NFKC, espaces réduits, minuscules (identique à lower() de PostgreSQL ici)."""
    return ' '.join(unicodedata.normalize('NFKC', name or '').split()).lower()


def merge(names: list[CandidateName]) -> list[CandidateName]:
    """Dédoublonne par clé repliée en gardant l'origine la plus sûre ; ordre stable pour l'empreinte."""
    best: dict[str, CandidateName] = {}
    for candidate in names:
        key = fold(candidate.name)
        if not key:
            continue
        current = best.get(key)
        if current is None or KIND_PRIORITY.index(candidate.kind) < KIND_PRIORITY.index(current.kind):
            best[key] = CandidateName(' '.join(candidate.name.split()), candidate.kind)
    return sorted(best.values(), key=lambda item: (KIND_PRIORITY.index(item.kind), fold(item.name)))


def gbif_names(gbif_key: str, http: HttpClient) -> list[CandidateName]:
    """Nom accepté GBIF et synonymes de rang espèce. Lève SourceUnavailable si GBIF ne répond pas."""
    if not gbif_key.isdigit():
        return []
    try:
        usage = http.get_json(f'https://api.gbif.org/v1/species/{gbif_key}')
    except NotFound:
        return []
    names: list[CandidateName] = []
    accepted_key = str(usage.get('acceptedKey') or usage.get('key') or gbif_key)
    accepted_name = usage.get('canonicalName') or ''
    if accepted_key != gbif_key:
        try:
            accepted = http.get_json(f'https://api.gbif.org/v1/species/{accepted_key}')
            accepted_name = accepted.get('canonicalName') or ''
            if accepted_name:
                names.append(CandidateName(accepted_name, 'gbif_accepted'))
        except NotFound:
            pass
    offset = 0
    for _ in range(MAX_GBIF_PAGES):
        page = http.get_json(f'https://api.gbif.org/v1/species/{accepted_key}/synonyms?limit=100&offset={offset}')
        for row in page.get('results', []):
            kind = GBIF_SYNONYM_KINDS.get(str(row.get('taxonomicStatus')))
            # GBIF liste parfois le nom accepté lui-même (autre auteur) parmi ses synonymes : il garde son statut accepté.
            if kind and row.get('rank') == 'SPECIES' and row.get('canonicalName') and fold(row['canonicalName']) != fold(accepted_name):
                names.append(CandidateName(row['canonicalName'], kind))
        if page.get('endOfRecords', True):
            break
        offset += 100
    return names
