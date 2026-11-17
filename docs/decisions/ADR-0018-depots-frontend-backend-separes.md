# ADR-0018 — Publication en deux dépôts Git séparés

## Statut

Accepté le 17 novembre 2026.

## Contexte

Le code est développé dans un monorepo local contenant `ethnovigil_frontend`, `ethnovigil_backend` et des fichiers partagés (documentation, ADR, `AGENTS.md`, `design.md`, scripts Android, modèles d’import). La publication distante doit utiliser deux dépôts nommés `ethnovigil_frontend` et `ethnovigil_backend`.

## Décision

- Chaque dépôt est produit par `git subtree split` de son dossier, ce qui conserve l’historique depuis le renommage des modules (`6f2cd91`). L’historique antérieur reste dans le monorepo local.
- `ethnovigil_frontend` reçoit son code, les scripts Android (`scripts/`) adaptés à sa racine et les commandes `android:setup-jdk`/`android:build`.
- `ethnovigil_backend` reçoit toute la documentation : `docs/` (ADR compris), `AGENTS.md`, `design.md` et `data/` (modèles d’import).
- Chaque dépôt possède son propre `.gitignore` couvrant `.env`, `.local/` (médias privés, certificats de recette), `.tools/`, builds et keystores.
- Les deux documents Word du besoin métier, qui contiennent des données nominatives, ne sont pas publiés.
- Aucun commit publié ne porte de mention de co-auteur automatique.

## Conséquences

Les liens relatifs de la documentation vers le code frontend deviennent des références inter-dépôts. Les commandes racine `npm run lint|test|build` du monorepo ne sont plus disponibles dans les dépôts publiés : chaque dépôt utilise ses propres scripts npm.
