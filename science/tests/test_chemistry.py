import pytest

from ethnovigil_science.chemistry import InvalidStructure, is_inchikey, standardize


def test_rdkit_reproduces_lotus_inchikeys_for_every_ndole_structure(ndole_structures):
    """Les 35 structures LOTUS du ndolé sont lues par RDKit, qui retrouve exactement l'InChIKey publiée."""
    assert len(ndole_structures) == 35
    for row in ndole_structures:
        structure = standardize(row['smiles'] or row['smiles_2d'], expected_inchikey=row['inchikey'])
        assert structure.inchikey == row['inchikey']
        assert structure.formula == row['formula']
        assert structure.exact_mass == pytest.approx(float(row['exact_mass']), abs=1e-3)
        assert structure.inchi.startswith('InChI=1S/')


def test_quercetin_from_pubchem_smiles():
    # SMILES et InChIKey tels que renvoyés par PubChem pour le CID 5280343 (fixtures/pubchem_cid_5280343.json).
    structure = standardize('C1=CC(=C(C=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O)O)O)O)O', expected_inchikey='REFJWTPEDVJJIY-UHFFFAOYSA-N')
    assert structure.formula == 'C15H10O7'
    assert structure.warnings == ()


@pytest.mark.parametrize('smiles, code', [('', 'empty_or_too_long'), ('C' * 4001, 'empty_or_too_long'), ('C1CC', 'unparsable'),
                                          ('c1cccc1', 'unparsable')])
def test_unreadable_structures_are_rejected(smiles, code):
    with pytest.raises(InvalidStructure) as error:
        standardize(smiles)
    assert error.value.code == code


def test_different_skeleton_is_rejected(ndole_structures):
    luteolin = next(row for row in ndole_structures if row['name_traditional'] == 'Luteolin')
    quercetin = next(row for row in ndole_structures if row['name_traditional'] == 'Quercetin')
    with pytest.raises(InvalidStructure) as error:
        standardize(luteolin['smiles'], expected_inchikey=quercetin['inchikey'])
    assert error.value.code == 'inchikey_mismatch'


def test_stereo_difference_is_flagged_not_rejected(ndole_structures):
    # Même squelette (14 premiers caractères), stéréochimie différente : signalé au réviseur.
    first = next(row for row in ndole_structures if row['inchikey'] == 'XATNGESTVSBAGC-QCTCLMFKSA-N')
    flat = next(row for row in ndole_structures if row['inchikey'] == 'XATNGESTVSBAGC-UHFFFAOYSA-N')
    structure = standardize(flat['smiles'], expected_inchikey=first['inchikey'])
    assert 'stereo_or_protonation_differs' in structure.warnings
    assert structure.inchikey == flat['inchikey']


def test_inchikey_shape():
    assert is_inchikey('REFJWTPEDVJJIY-UHFFFAOYSA-N')
    assert not is_inchikey('REFJWTPEDVJJIY-UHFFFAOYSA')
    assert not is_inchikey('refjwtpedvjjiy-uhfffaoysa-n')
