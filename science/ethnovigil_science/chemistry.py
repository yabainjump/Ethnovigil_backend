"""Validation et normalisation des structures avec RDKit.

La structure n'est pas « corrigée » : RDKit la lit, la contrôle (valence, aromaticité), calcule l'InChI, l'InChIKey,
la formule et la masse monoisotopique, puis écrit un SMILES canonique. Un écart avec l'InChIKey attendue est signalé
au réviseur ; un squelette différent rejette la structure.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from rdkit import Chem, RDLogger, rdBase
from rdkit.Chem import rdMolDescriptors

RDLogger.DisableLog('rdApp.*')
RDKIT_VERSION = rdBase.rdkitVersion
MAX_SMILES_LENGTH = 4000
INCHIKEY_LENGTH = 27


class InvalidStructure(ValueError):
    """Structure illisible ou incohérente ; `code` est une raison courte, sans donnée sensible."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class Structure:
    canonical_smiles: str
    inchi: str
    inchikey: str
    formula: str
    exact_mass: float
    warnings: tuple[str, ...] = field(default_factory=tuple)


def is_inchikey(value: str | None) -> bool:
    if not value or len(value) != INCHIKEY_LENGTH:
        return False
    head, middle, tail = value[:14], value[15:25], value[26:]
    return value[14] == '-' and value[25] == '-' and (head + middle + tail).isalpha() and value.isupper()


def standardize(smiles: str | None, expected_inchikey: str | None = None) -> Structure:
    text = (smiles or '').strip()
    if not text or len(text) > MAX_SMILES_LENGTH:
        raise InvalidStructure('empty_or_too_long')
    molecule = Chem.MolFromSmiles(text)
    if molecule is None:
        raise InvalidStructure('unparsable')
    warnings: list[str] = []
    if len(Chem.GetMolFrags(molecule)) > 1:
        warnings.append('multiple_fragments')
    inchi = Chem.MolToInchi(molecule) or ''
    inchikey = Chem.InchiToInchiKey(inchi) if inchi else ''
    if not is_inchikey(inchikey):
        raise InvalidStructure('no_inchikey')
    if expected_inchikey and inchikey != expected_inchikey:
        if inchikey[:14] != expected_inchikey[:14]:
            raise InvalidStructure('inchikey_mismatch')
        warnings.append('stereo_or_protonation_differs')
    return Structure(
        canonical_smiles=Chem.MolToSmiles(molecule),
        inchi=inchi,
        inchikey=inchikey,
        formula=rdMolDescriptors.CalcMolFormula(molecule),
        exact_mass=round(rdMolDescriptors.CalcExactMolWt(molecule), 6),
        warnings=tuple(warnings),
    )
