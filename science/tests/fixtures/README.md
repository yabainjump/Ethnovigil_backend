# Jeux de test du programme de calcul

Les structures, les noms, les identifiants et les références sont réels et publics. **Une seule exception, signalée ci-dessous : les valeurs de prédiction toxicologique du fichier d'exemple sont fictives.**

| Fichier | Contenu | Source et licence |
|---|---|---|
| `lotus_ndole_occurrences.csv` | Les 48 occurrences de *Gymnanthemum amygdalinum* (ndolé) | LOTUS, version figée 260413, Zenodo, DOI 10.5281/zenodo.19360665, CC BY 4.0 |
| `lotus_ndole_structures.csv` | Les 35 structures correspondantes (SMILES, InChI, InChIKey, classes) | idem |
| `gbif_ndole.json` | Fiches GBIF 5397785 et 3130899 et synonymes de 3130899, réduits aux champs utilisés | API GBIF v1, consultée le 21 novembre 2026 |
| `pubchem_cid_5280343.json` | Propriétés de la quercétine (CID 5280343) | PubChem PUG-REST, consulté le 21 novembre 2026 |
| `doi_handle_10.1055_s-2007-969351.json` | Existence d'un DOI cité par LOTUS pour le ndolé | API des handles de doi.org, consultée le 21 novembre 2026 |
| `toxicity_results_example.csv` | **Valeurs de prédiction fictives**, au format décrit par la FAQ de ProTox 3.0 | Construit pour tester la lecture du format (J8). La structure est celle de la quercétine, réelle, mais **aucune valeur de ce fichier ne décrit la toxicité d'une molécule** et aucune ne doit être citée |
| `protox3_web_tamoxifen.csv` | **Fichier réel**, 45 prédictions pour le tamoxifène, tous modèles cochés | Export de l'interface web de ProTox 3.0 (tox.charite.de/protox3), téléchargé le 22 décembre 2026. Le tamoxifène est la molécule d'exemple de la FAQ, pas une molécule du projet. Ces valeurs sont de **vraies sorties de modèle** : elles valent ce que vaut un modèle de prédiction, et ne décrivent pas un fait établi. Elles servent ici à vérifier le format, pas à documenter une toxicité. Service réservé aux usages académiques et non commerciaux ; site sous licence CC BY-ND 4.0 |

Les fichiers LOTUS ont été extraits de la base après import (script de développement, non versionné). Les colonnes reprennent celles des tables `lotus_occurrences` et `lotus_structures`.
