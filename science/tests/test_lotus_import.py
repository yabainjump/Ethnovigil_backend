import csv
import gzip
import hashlib

import pytest

from ethnovigil_science.lotus_import import ChecksumMismatch, occurrences, structures, verify_files

PREFIX = 'http://www.wikidata.org/entity/'


def write_gz(path, header, rows):
    with gzip.open(path, 'wt', encoding='utf-8', newline='') as handle:
        writer = csv.writer(handle)
        writer.writerow(header)
        writer.writerows(rows)
    return hashlib.md5(path.read_bytes()).hexdigest()


@pytest.fixture
def release(tmp_path, ndole_occurrences, ndole_structures):
    """Reconstitue des fichiers au format Zenodo (en-têtes LOTUS d'origine) à partir des lignes réelles du ndolé."""
    occ = tmp_path / 'frozen.csv.gz'
    meta = tmp_path / 'frozen_metadata.csv.gz'
    occ_md5 = write_gz(occ, ['structure_inchikey', 'organism_name', 'reference_doi', 'manual_validation', 'organism_wikidata',
                             'structure_wikidata', 'reference_wikidata'],
                       [[r['inchikey'], r['organism_name'], r['reference_doi'], r['manual_validation'], PREFIX + r['organism_wikidata'], '',
                         PREFIX + r['reference_wikidata'] if r['reference_wikidata'] else ''] for r in ndole_occurrences])
    header = ['structure_wikidata', 'structure_inchikey', 'structure_inchi', 'structure_smiles', 'structure_smiles_2D',
              'structure_molecular_formula', 'structure_exact_mass', 'structure_xlogp', 'structure_cid', 'structure_nameIupac',
              'structure_nameTraditional', 'structure_taxonomy_npclassifier_01pathway', 'structure_taxonomy_npclassifier_02superclass',
              'structure_taxonomy_npclassifier_03class', 'structure_taxonomy_classyfire_02superclass', 'structure_taxonomy_classyfire_03class',
              'structure_taxonomy_classyfire_04directparent']
    rows = [[PREFIX + r['wikidata'], r['inchikey'], r['inchi'], r['smiles'], r['smiles_2d'], r['formula'], r['exact_mass'], r['xlogp'] or 'NA',
             r['pubchem_cid'], r['name_iupac'], r['name_traditional'], r['np_pathway'], r['np_superclass'], r['np_class'], r['cf_superclass'],
             r['cf_class'], r['cf_direct_parent']] for r in ndole_structures]
    meta_md5 = write_gz(meta, header, rows + rows[:5])  # le fichier réel répète une structure par organisme et référence
    manifest = {'files': {'occurrences': {'name': occ.name, 'md5': occ_md5}, 'metadata': {'name': meta.name, 'md5': meta_md5}}}
    return tmp_path, manifest


def test_checksums_are_verified_before_import(release):
    folder, manifest = release
    files = verify_files(folder, manifest)
    assert {item['role'] for item in files} == {'occurrences', 'metadata'}
    assert all(len(item['sha256']) == 64 and item['bytes'] > 0 for item in files)
    manifest['files']['metadata']['md5'] = '0' * 32
    with pytest.raises(ChecksumMismatch):
        verify_files(folder, manifest)


def test_missing_file_is_refused(release):
    folder, manifest = release
    manifest['files']['metadata']['name'] = 'absent.csv.gz'
    with pytest.raises(FileNotFoundError):
        verify_files(folder, manifest)


def test_rows_are_parsed_without_alteration(release, ndole_occurrences):
    folder, _ = release
    parsed = list(occurrences(folder / 'frozen.csv.gz'))
    assert len(parsed) == len(ndole_occurrences) == 48
    assert parsed[0][2] == 'Q15553103'  # préfixe Wikidata retiré
    assert parsed[0][0] == ndole_occurrences[0]['inchikey']
    unique = list(structures(folder / 'frozen_metadata.csv.gz'))
    assert len(unique) == 35  # une ligne par InChIKey
    assert all(row[7] is None or isinstance(row[7], float) for row in unique)  # 'NA' devient NULL
