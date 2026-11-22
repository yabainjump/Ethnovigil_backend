"""Import d'une version figée de LOTUS (Zenodo) dans PostgreSQL.

    python -m ethnovigil_science.lotus_import --dir <dossier des fichiers téléchargés>

Les empreintes MD5 publiées par Zenodo (lotus-manifest.json) sont vérifiées avant toute écriture ; les SHA-256
calculées sont conservées pour la reproductibilité. L'import tient dans une seule transaction : en cas d'échec,
rien n'est écrit. Une version déjà importée n'est pas réimportée.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import Any

from . import VERSION
from .config import MANIFEST_PATH
from .db import connect

csv.field_size_limit(10_000_000)
WIKIDATA_PREFIX = 'http://www.wikidata.org/entity/'
OCCURRENCE_COLUMNS = ('inchikey', 'organism_name', 'organism_wikidata', 'reference_doi', 'reference_wikidata', 'manual_validation')
STRUCTURE_COLUMNS = ('inchikey', 'wikidata', 'inchi', 'smiles', 'smiles_2d', 'formula', 'exact_mass', 'xlogp', 'pubchem_cid',
                     'name_iupac', 'name_traditional', 'np_pathway', 'np_superclass', 'np_class', 'cf_superclass', 'cf_class',
                     'cf_direct_parent')


class ChecksumMismatch(RuntimeError):
    pass


def load_manifest(path: Path = MANIFEST_PATH) -> dict[str, Any]:
    return json.loads(path.read_text(encoding='utf-8'))


def digest_file(path: Path) -> dict[str, Any]:
    md5, sha256, size = hashlib.md5(), hashlib.sha256(), 0
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b''):
            md5.update(chunk)
            sha256.update(chunk)
            size += len(chunk)
    return {'name': path.name, 'bytes': size, 'md5': md5.hexdigest(), 'sha256': sha256.hexdigest()}


def verify_files(folder: Path, manifest: dict[str, Any]) -> list[dict[str, Any]]:
    verified = []
    for role, expected in manifest['files'].items():
        path = folder / expected['name']
        if not path.is_file():
            raise FileNotFoundError(f'missing LOTUS file: {expected["name"]}')
        actual = digest_file(path)
        if actual['md5'] != expected['md5']:
            raise ChecksumMismatch(f'MD5 mismatch for {expected["name"]}')
        verified.append({'role': role, **actual})
    return verified


def _blank(value: str | None) -> str | None:
    value = (value or '').strip()
    return None if value in ('', 'NA', 'NaN', 'null') else value


def _wikidata(value: str | None) -> str | None:
    value = _blank(value)
    return value[len(WIKIDATA_PREFIX):] if value and value.startswith(WIKIDATA_PREFIX) else value


def _float(value: str | None) -> float | None:
    value = _blank(value)
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


def _rows(path: Path) -> Iterator[dict[str, str]]:
    with gzip.open(path, 'rt', encoding='utf-8', newline='') as handle:
        yield from csv.DictReader(handle)


def occurrences(path: Path) -> Iterator[tuple[Any, ...]]:
    for row in _rows(path):
        inchikey, organism = _blank(row.get('structure_inchikey')), _blank(row.get('organism_name'))
        if not inchikey or not organism:
            continue
        yield (inchikey, organism, _wikidata(row.get('organism_wikidata')), _blank(row.get('reference_doi')),
               _wikidata(row.get('reference_wikidata')), _blank(row.get('manual_validation')))


def structures(path: Path) -> Iterator[tuple[Any, ...]]:
    """Une ligne par InChIKey : le fichier de métadonnées répète la structure pour chaque organisme et référence."""
    seen: set[str] = set()
    for row in _rows(path):
        inchikey = _blank(row.get('structure_inchikey'))
        if not inchikey or inchikey in seen:
            continue
        seen.add(inchikey)
        yield (inchikey, _wikidata(row.get('structure_wikidata')), _blank(row.get('structure_inchi')),
               _blank(row.get('structure_smiles')), _blank(row.get('structure_smiles_2D')),
               _blank(row.get('structure_molecular_formula')), _float(row.get('structure_exact_mass')),
               _float(row.get('structure_xlogp')), _blank(row.get('structure_cid')),
               _blank(row.get('structure_nameIupac')), _blank(row.get('structure_nameTraditional')),
               _blank(row.get('structure_taxonomy_npclassifier_01pathway')),
               _blank(row.get('structure_taxonomy_npclassifier_02superclass')),
               _blank(row.get('structure_taxonomy_npclassifier_03class')),
               _blank(row.get('structure_taxonomy_classyfire_02superclass')),
               _blank(row.get('structure_taxonomy_classyfire_03class')),
               _blank(row.get('structure_taxonomy_classyfire_04directparent')))


def import_release(conn, folder: Path, manifest: dict[str, Any]) -> dict[str, Any]:
    files = verify_files(folder, manifest)
    by_role = {item['role']: folder / item['name'] for item in files}
    with conn.transaction():
        existing = conn.execute('SELECT id, status FROM lotus_releases WHERE version = %s FOR UPDATE', (manifest['version'],)).fetchone()
        if existing and existing[1] == 'ready':
            return {'version': manifest['version'], 'status': 'already_imported'}
        if existing:
            conn.execute('DELETE FROM lotus_releases WHERE id = %s', (existing[0],))
        release_id = conn.execute(
            """INSERT INTO lotus_releases (version, doi, license, source_url, files, importer_version, status)
               VALUES (%s, %s, %s, %s, %s, %s, 'importing') RETURNING id""",
            (manifest['version'], manifest['doi'], manifest['license'], manifest['record'], json.dumps(files), f'ethnovigil-science {VERSION}'),
        ).fetchone()[0]
        counts = {}
        for table, columns, source in (('lotus_occurrences', OCCURRENCE_COLUMNS, occurrences(by_role['occurrences'])),
                                       ('lotus_structures', STRUCTURE_COLUMNS, structures(by_role['metadata']))):
            count = 0
            with conn.cursor().copy(f'COPY {table} (release_id, {", ".join(columns)}) FROM STDIN') as copy:
                for row in source:
                    copy.write_row((release_id, *row))
                    count += 1
            counts[table] = count
        conn.execute("UPDATE lotus_releases SET status = 'ready', occurrence_count = %s, structure_count = %s WHERE id = %s",
                     (counts['lotus_occurrences'], counts['lotus_structures'], release_id))
    conn.execute('ANALYZE lotus_occurrences')
    conn.execute('ANALYZE lotus_structures')
    return {'version': manifest['version'], 'status': 'ready', 'occurrences': counts['lotus_occurrences'],
            'structures': counts['lotus_structures'], 'files': files}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='Importe une version figée de LOTUS dans PostgreSQL.')
    parser.add_argument('--dir', required=True, type=Path, help='dossier contenant les fichiers Zenodo')
    parser.add_argument('--manifest', type=Path, default=MANIFEST_PATH)
    args = parser.parse_args(argv)
    with connect(autocommit=True) as conn:
        result = import_release(conn, args.dir, load_manifest(args.manifest))
    print(json.dumps({key: value for key, value in result.items() if key != 'files'}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
