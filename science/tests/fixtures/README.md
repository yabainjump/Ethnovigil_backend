# Jeux de test du programme de calcul

Toutes les données sont réelles et publiques. Aucune n'a été inventée.

| Fichier | Contenu | Source et licence |
|---|---|---|
| `lotus_ndole_occurrences.csv` | Les 48 occurrences de *Gymnanthemum amygdalinum* (ndolé) | LOTUS, version figée 260413, Zenodo, DOI 10.5281/zenodo.19360665, CC BY 4.0 |
| `lotus_ndole_structures.csv` | Les 35 structures correspondantes (SMILES, InChI, InChIKey, classes) | idem |
| `gbif_ndole.json` | Fiches GBIF 5397785 et 3130899 et synonymes de 3130899, réduits aux champs utilisés | API GBIF v1, consultée le 21 novembre 2026 |
| `pubchem_cid_5280343.json` | Propriétés de la quercétine (CID 5280343) | PubChem PUG-REST, consulté le 21 novembre 2026 |
| `doi_handle_10.1055_s-2007-969351.json` | Existence d'un DOI cité par LOTUS pour le ndolé | API des handles de doi.org, consultée le 21 novembre 2026 |

Les fichiers LOTUS ont été extraits de la base après import (script de développement, non versionné). Les colonnes reprennent celles des tables `lotus_occurrences` et `lotus_structures`.
