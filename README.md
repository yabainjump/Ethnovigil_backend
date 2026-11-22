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

Le dossier `science/` contient le worker Python des analyses in silico (J7, ADR-0026) : import de LOTUS, moteur phytochimique contrôlé par RDKit, saisie manuelle par CID PubChem et DOI. Il n’a pas de port réseau et lit ses jobs dans PostgreSQL. Installation, import, lancement et tests : `science/README.md`.
