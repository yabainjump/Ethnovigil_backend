# Programme de calcul EthnoVigil (`ethnovigil_science`)

Worker Python sans port réseau (ADR-0022, ADR-0026). Il prend les analyses in silico en file dans PostgreSQL et écrit leurs résultats. Le téléphone et le navigateur ne lui parlent jamais : ils passent par l'API NestJS.

J7 contient le moteur phytochimique :
- import d'une version figée de LOTUS ;
- recherche des métabolites d'une espèce validée du catalogue, sous son nom et ses synonymes ;
- contrôle des structures par RDKit ;
- saisie manuelle d'un métabolite (CID PubChem et DOI).

## Installation

Python 3.13 :

```sh
python -m venv ../../.tools/science-venv        # en développement ; sur le serveur, un dossier hors du dépôt
../../.tools/science-venv/Scripts/python -m pip install -r requirements.txt   # Linux : bin/python
```

`DATABASE_URL` est lu dans l'environnement ou, à défaut, dans `ethnovigil_backend/.env`. La base doit avoir les migrations du serveur (`npm run db:migrate`, migration `Phytochemistry1764000000000`).

## Importer LOTUS

1. Télécharger depuis Zenodo (https://zenodo.org/records/19360665) les trois fichiers listés dans `lotus-manifest.json`, dans un dossier hors du dépôt, par exemple `.local/lotus`.
2. Lancer l'import :

```sh
python -m ethnovigil_science.lotus_import --dir ../../.local/lotus
```

Les MD5 publiés sont vérifiés avant toute écriture, et les SHA-256 sont conservés. L'import, en une seule transaction, prend environ 11 minutes en développement : 674 422 occurrences et 227 298 structures. Une version déjà importée n'est pas réimportée. La licence est CC BY 4.0, et l'attribution est affichée dans l'application.

## Lancer le worker

```sh
python -m ethnovigil_science.worker            # boucle, attente de 5 s sans job
python -m ethnovigil_science.worker --once     # au plus un job
```

Sur le VPS (ADR-0022), le worker tourne comme service permanent, par exemple une unité systemd :
- `Restart=on-failure` ;
- utilisateur dédié sans shell ;
- `DATABASE_URL` dans un fichier d'environnement lisible par ce seul utilisateur ;
- `CPUQuota` limité à 2 ou 3 cœurs.

Le worker s'arrête proprement sur SIGTERM : le job en cours revient en file. Il ne journalise que des identifiants et des types d'erreur, jamais de contenu.

Le worker n'appelle que des services publics, avec des données publiques :
- GBIF : synonymes ;
- PubChem : 4 requêtes par seconde au plus, pour une limite publiée de 5 ;
- doi.org : vérification d'un DOI.

## Tests

```sh
python -m pytest -q -p no:cacheprovider
```

Les tests de chimie, de noms et d'import n'utilisent que des fixtures réelles (`tests/fixtures/README.md`). Les tests PostgreSQL utilisent le schéma `ethnovigil_e2e`, créé par `npm run test:e2e`, dans une transaction annulée. Ils sont ignorés si ce schéma n'existe pas.
