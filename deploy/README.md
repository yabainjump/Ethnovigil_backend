# Déploiement du serveur EthnoVigil

Deux processus permanents sous PM2, aucun exposé directement : Apache fait le proxy du sous-domaine API vers la
boucle locale, et le worker de calcul n'ouvre aucun port.

| Fichier | Rôle |
|---|---|
| `pm2/ecosystem.config.cjs` | Les deux processus : `ethnovigil-api` (NestJS) et `ethnovigil-science` (worker Python) |
| `deploy-ethnovigil-backend.sh` | Récupère la branche, construit, sauvegarde la base, migre, (re)démarre l'API, vérifie `/api/health` |
| `deploy-ethnovigil-science.sh` | Reconstruit l'environnement Python hors dépôt, vérifie RDKit et la base, (re)démarre le worker |
| `deploy-ethnovigil-frontend.sh` | Construit l'application web depuis le dépôt frontend et la publie dans le docroot |
| `apache/api.htaccess` | Proxy à déposer dans le docroot du sous-domaine API |

Les trois scripts se copient dans `~` sur le serveur et se lancent depuis `~`, comme pour Tinguilin. La marche à
suivre complète est dans [`docs/deployment.md`](../docs/deployment.md).
