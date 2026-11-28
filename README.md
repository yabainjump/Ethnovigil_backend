# EthnoVigil API

Backend NestJS/Fastify d’EthnoVigil avec PostgreSQL, migrations TypeORM, JWT court, autorisation par rôles et synchronisation J3.2 idempotente.

## Commandes

```powershell
Copy-Item .env.example .env
docker compose up -d --wait
npm run db:migrate
npm run user:create
npm run start:dev
```

- `npm run db:revert` annule la dernière migration; cette commande est destructive et ne doit être utilisée qu’après sauvegarde et validation de la cible.
- `npm run test:e2e` utilise PostgreSQL natif via `DATABASE_URL` et crée uniquement le schéma isolé `ethnovigil_e2e`. Le test refuse d'exécuter son nettoyage hors de ce schéma. `E2E_DATABASE_URL` peut cibler une autre instance si nécessaire.
- `.env` est ignoré par Git. Ne jamais committer de secret ou de mot de passe de compte.

La documentation des routes et de l’exploitation est dans `docs/backend-api.md`. Les photographies J3.3 sont stockées sous `MEDIA_STORAGE_PATH`, qui doit rester privé, persistant et sauvegardé séparément de PostgreSQL.

## Documentation du projet

Ce dépôt héberge la documentation commune à l’API et à l’application mobile `ethnovigil_frontend` :

- [Consignes permanentes](AGENTS.md) et [charte visuelle](design.md) (ne pas modifier sans autorisation)
- [Architecture](docs/architecture.md), [données et synchronisation](docs/data-and-sync.md), [tests](docs/testing.md)
- [État du projet et prochaines étapes](docs/project-status.md)
- [Décisions d’architecture](docs/decisions/)
- Modèles d’import du catalogue : `data/`

Les chemins `ethnovigil_frontend/…` cités dans la documentation désignent le dépôt frontend.

## Programme de calcul in silico

Le dossier `science/` contient le worker Python des analyses in silico : import de LOTUS, moteur phytochimique contrôlé par RDKit et saisie manuelle par CID PubChem et DOI (J7, ADR-0026), puis lecture des fichiers de prédiction toxicologique déposés par un chercheur (J8, ADR-0027). Il n’a pas de port réseau et lit ses jobs dans PostgreSQL. Installation, import, lancement et tests : `science/README.md`.

La toxicologie procède par **import contrôlé** : aucun outil de prédiction n'offrant aujourd'hui un accès automatisé couvrant le besoin, le chercheur exécute l'outil lui-même et dépose son fichier de résultats. Le worker le relit, vérifie son empreinte, rapproche chaque ligne d'une molécule soumise et n'écrit que ce que le fichier contient. Le format de chaque outil est décrit dans `science/toxicity-profiles.json`.

## Rapports scientifiques

Le module `src/reports` produit le rapport d’une plante en douze rubriques, en PDF (`pdfkit`, police DejaVu Sans) et en CSV (J8.1, ADR-0030). Chaque version est archivée dans le stockage privé avec son instantané de données et ses empreintes. Les réviseurs et l’administrateur la valident ou la rejettent.

## Mise en production

Déploiement sur le VPS cPanel, comme pour Tinguilin (ADR-0028) : trois scripts copiés dans `~` et lancés à la main en SSH, l’API et le worker de calcul sous PM2, l’application web servie par Apache. Scripts, écosystème PM2 et proxy Apache : `deploy/`. Marche à suivre : [docs/deployment.md](docs/deployment.md).
