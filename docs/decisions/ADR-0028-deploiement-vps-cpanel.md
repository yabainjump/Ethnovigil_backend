# ADR-0028 — Déploiement sur VPS cPanel : PM2, deux sous-domaines, proxy Apache

## Statut

Accepté le 28 novembre 2026, avant la poursuite du module in silico (J8.1). L'utilisatrice a retenu :

- **deux sous-domaines** : l'application web d'un côté, l'API de l'autre ;
- **PostgreSQL déjà installé** sur le VPS, base créée par ses soins. Le contrôle du serveur a montré ensuite
  un PostgreSQL 10 et l'absence de `sudo` : l'utilisatrice a alors retenu **un PostgreSQL 18 installé dans le
  compte, sans root, sous PM2** (point 13), plutôt qu'un accès root ou une base hébergée ailleurs ;
- **les trois composants déployés ensemble**, programme de calcul Python compris.

Cet ADR fixe la mise en production décidée le 20 novembre 2026 (VPS Hostinger, ADR-0022) et ne modifie aucune
décision acceptée. Il ne change pas le modèle de données.

## Contexte

Jusqu'ici la plateforme n'a tourné qu'en développement. La mise en ligne doit porter :

- l'API NestJS/Fastify, qui sert `/api` et détient les secrets ;
- l'application Angular/Ionic, qui est un build statique ;
- le worker Python du module in silico (RDKit), qui prend les analyses en file dans PostgreSQL et n'ouvre aucun
  port réseau (ADR-0022) ;
- PostgreSQL, et le stockage privé des photographies et des fichiers de résultats toxicologiques (ADR-0009).

L'hébergement est un VPS administré par cPanel. Apache y est le frontal, et les processus permanents ne peuvent
pas compter sur systemd pour un compte non privilégié. La méthode déjà éprouvée par le propriétaire du serveur
sur un autre projet est **PM2 plus un script de déploiement lancé à la main en SSH**, sans automatisation au
`git push`.

## Décision

1. **Deux sous-domaines, deux rôles.**
   - `ethnovigil.<domaine>` sert le build statique de l'application.
   - `api.<domaine>` ne contient qu'un `.htaccess` de proxy vers l'API locale. Les chemins publics gardent le
     préfixe `/api` du serveur NestJS, de sorte que `docs/backend-api.md` reste lisible tel quel.
2. **Rien n'écoute sur l'extérieur.** L'API est liée à `127.0.0.1` (`HOST=127.0.0.1`) et n'est joignable que par
   le proxy Apache, qui apporte TLS. Le worker de calcul n'écoute rien du tout. PostgreSQL reste sur la boucle
   locale.
3. **Trois processus PM2**, décrits par `deploy/pm2/ecosystem.config.cjs` : `ethnovigil-postgres`,
   `ethnovigil-api` et `ethnovigil-science`. Une seule instance chacun. Le worker reçoit un `kill_timeout` de 30 s : sur SIGTERM il
   annule sa transaction et rend le job à la file, et un arrêt plus bref ferait passer l'analyse par la reprise
   des jobs perdus. La persistance au redémarrage du serveur passe par `pm2 save` et un cron `@reboot`
   `pm2 resurrect`, faute de systemd accessible.
4. **Trois scripts de déploiement, lancés à la main depuis `~`, comme pour Tinguilin.**
   `deploy-ethnovigil-backend.sh`, `deploy-ethnovigil-science.sh` et `deploy-ethnovigil-frontend.sh` sont
   versionnés dans `deploy/` du dépôt backend, qui porte déjà la documentation et l'exploitation, puis copiés
   dans le dossier personnel du compte. Les chemins (`APP_DIR`, `WEB_DIR`) et l'outillage (`NPM_BIN`, `PM2_BIN`)
   se passent sur la ligne de commande. Chacun récupère sa branche par `git reset --hard`, construit, contrôle,
   puis publie. Le déploiement n'est pas déclenché par un `push` : la mise en ligne reste un geste
   décidé.
5. **Le dépôt vit hors de la racine web.** `$HOME/apps/…` pour le code, `$HOME/public_html/<sous-domaine>` pour
   ce qui est publié. Les scripts refusent de s'exécuter si le dépôt, l'environnement Python ou le stockage privé
   se trouvent sous `public_html`, car le `.env`, le code source ou les photographies deviendraient publics.
   **Les dépôts ne contiennent que du code.** Photos, fichiers déposés, base, journaux et sauvegardes vivent dans
   `~/apps/ethnovigil-data` et `~/backups/ethnovigil`, hors de toute opération Git. Les scripts n'emploient pas
   `git clean`, qui effacerait un fichier non suivi : `git reset --hard` suffit à mettre le code à jour. Les
   processus sont supprimés puis redémarrés à chaque déploiement, comme pour Tinguilin, pour que toute la
   configuration de l'écosystème s'applique.
6. **Le `.env` de production ne quitte jamais le serveur.** Il est créé à la main depuis
   `production.env.example`, protégé en `chmod 600`, préservé par chaque déploiement, et jamais versionné. Il est
   **sauvegardé avant chaque déploiement** dans `~/backups/ethnovigil/env` (les 20 dernières copies), et le
   script refuse une branche qui contiendrait un `.env` : `git reset --hard` le substituerait à celui de
   production.
   `CORS_ORIGINS` liste l'origine de l'application web et `https://localhost`, qui est celle de l'application
   Android (Capacitor, `androidScheme: 'https'`).
7. **Migrations précédées d'une sauvegarde.** `deploy-ethnovigil-backend.sh` prend un `pg_dump` au format `custom` dans
   `$HOME/backups/ethnovigil` avant d'appliquer les migrations, et **refuse de migrer** si `pg_dump` est absent,
   sauf demande explicite. C'est la garantie exigée par les consignes du projet : aucune migration sans plan de
   sauvegarde.
8. **L'adresse de l'API est une donnée de déploiement, pas du code.** `deploy-ethnovigil-frontend.sh` réécrit
   `src/environments/environment.prod.ts` depuis la variable `API_URL` avant le build, parce qu'un build statique
   ne peut pas lire de configuration au démarrage. Le fichier versionné garde la valeur par défaut du
   déploiement de production, et `git reset --hard` la restaure à chaque passage. L'écran « Synchronisation »
   permet toujours de pointer une autre API depuis un appareil, ce qui reste le moyen des recettes.
9. **Politique de sécurité du contenu servie par Apache.** Le `.htaccess` de l'application interdit toute origine
   tierce, n'autorise que l'origine de l'API en `connect-src`, et ajoute `'wasm-unsafe-eval'` à `script-src`,
   sans quoi RDKit.js ne pourrait plus dessiner les structures hors ligne. Aucun script en ligne n'est admis : le build de production désactive donc l'insertion des styles critiques d'Angular (`inlineCritical: false`), qui charge sinon la feuille de style par un `onload` en ligne. Bloqué, celui-ci laissait la feuille réservée à l'impression. Les réponses de l'API sont en
   `no-store` : elles peuvent contenir des photographies et des paroles de répondants.
10. **L'environnement Python vit hors du dépôt** (`$HOME/apps/ethnovigil-science-venv`), pour survivre aux
    `git reset --hard` et aux `git clean`. Les versions restent celles épinglées dans `science/requirements.txt`.
11. **L'import LOTUS reste un geste manuel**, hors déploiement : il dure environ onze minutes, ne doit pas être
    rejoué à chaque mise en ligne, et une version déjà importée n'est pas réimportée (ADR-0026).
12. **Node 22 par nvm, à côté du Node 20 de Tinguilin.** EthnoVigil demande Node 22.12 ou plus. Le compte
    partage un seul démon PM2 entre ses applications, et PM2 lance par défaut une application avec le Node qui a
    démarré le démon : l'écosystème fixe donc l'interpréteur de l'API par son chemin absolu
    (`NODE_INTERPRETER`). Partager le démon garde une seule liste `pm2 save` et le cron
    `@reboot pm2 resurrect` déjà en place.
13. **PostgreSQL 18 dans le compte, sous PM2.** Le serveur du système est PostgreSQL 10.23 (paquet AlmaLinux 8),
    hors support depuis novembre 2022. Les migrations exigent au moins la version 13 : `gen_random_uuid()` n'y
    est natif qu'à partir de 13, et `pg_trgm` n'y devient une extension « de confiance », activable par le
    propriétaire de la base, qu'à partir de 13. Le compte n'a pas de `sudo`.
    - `setup-ethnovigil-postgres.sh` installe PostgreSQL 18 de conda-forge (licence PostgreSQL, extensions
      contrib comprises) avec `micromamba`, dans `~/apps/ethnovigil-postgres`. La famille 18 est celle du
      développement (18.3).
    - Les données vivent dans `~/apps/ethnovigil-data/postgres` (`chmod 700`). Le serveur n'écoute que
      `127.0.0.1:5433` et une socket privée.
    - Le super-utilisateur porte le nom du compte et ne se connecte que par la socket, en `peer`. L'application
      a son propre rôle, propriétaire de sa seule base, en `scram-sha-256` sur la boucle locale. Son mot de
      passe est aléatoire, passé par l'entrée standard et affiché une seule fois.
    - Aucune requête n'est journalisée (`log_statement = 'none'`) : elles portent des paroles de répondants.
    - PM2 arrête le serveur par SIGINT, qui est l'arrêt rapide et propre de PostgreSQL, avec une minute de délai
      avant SIGKILL.
    - `deploy-ethnovigil-backend.sh` sauvegarde avec le `pg_dump` 18 du compte : celui du système, en
      version 10, refuserait de lire une base plus récente.

    Le PostgreSQL 10 de cPanel n'est pas touché et continue de servir les autres sites. La contrepartie est
    l'entretien : les correctifs de sécurité ne viennent plus du système, ils s'appliquent à la main
    (`micromamba update`, dans la famille 18), et un changement de version majeure demandera `pg_upgrade`.

14. **Session de 12 heures en production** (`JWT_EXPIRES_IN_SECONDS=43200`), retenue le 28 novembre 2026 au lieu de
    15 minutes. Le jeton n'est pas renouvelé : avec 15 minutes, il fallait se reconnecter sans cesse en ligne, et
    un collecteur qui redémarrait l'application hors ligne restait bloqué jusqu'à retrouver du réseau. Douze heures
    couvrent une journée de terrain. La contrepartie est l'exposition d'un jeton volé, stocké dans le stockage
    sécurisé d'Android, pendant au plus 12 heures. Un refus 401 renvoie désormais à la connexion sur tous les écrans
    en ligne ; la synchronisation garde sa propre gestion, sans interrompre la saisie.

## Alternatives écartées

- **Un seul sous-domaine, l'API proxifiée sous `/api` de l'application.** C'est ce que le code attendait, et cela
  supprimait le CORS pour le navigateur. Écarté au profit d'une séparation nette des deux rôles, choisie par
  l'utilisatrice : un sous-domaine d'API se journalise, se limite et se déplace indépendamment du site.
- **Déploiement automatique au `git push`** (webhook ou action). Écarté : le serveur héberge la base réelle de la
  thèse, et une migration ne doit pas partir sans décision humaine.
- **Passenger / « Setup Node.js App » de cPanel** pour l'API. Il sait lancer un processus Node, mais pas le worker
  Python, et il impose sa propre arborescence dans la racine web. PM2 couvre les deux processus avec la même
  commande et les mêmes journaux.
- **systemd pour le worker**, comme le suggérait `science/README.md`. Reste préférable si la racine est
  disponible ; PM2 est retenu parce qu'il fonctionne sans privilège et que l'exploitant connaît déjà l'outil. La
  section correspondante du README du programme de calcul mentionne désormais les deux voies.
- **Docker Compose** pour tout l'ensemble. Le `compose.yaml` du dépôt reste réservé au PostgreSQL de
  développement. Sur un VPS cPanel, superposer Docker à Apache et à cPanel complique l'exploitation sans rien
  apporter ici.
- **Adapter les migrations au PostgreSQL 10 du système.** Il aurait fallu réécrire des migrations déjà livrées
  et validées, et l'activation de `pg_trgm` exigerait encore un super-utilisateur. On aurait surtout placé les
  données d'enquête sur une version qui ne reçoit plus de correctifs.
- **Un accès root pour installer PostgreSQL 18 du dépôt officiel**, ou **une base hébergée ailleurs.** Proposés,
  non retenus : le premier demande un accès que le compte n'a pas, le second confierait les données d'enquête à
  un tiers.
- **Plusieurs instances de l'API.** Inutile à cette échelle, et la reprise des imports de catalogue suppose un
  seul écrivain.

## Conséquences

- La mise en ligne devient reproductible : trois commandes, dans un ordre fixe, documentées dans
  `docs/deployment.md`.
- Le build de production de l'application pointe désormais sur une API absolue. L'APK installé se synchronise
  donc avec la production sans réglage, et les recettes sur appareil continuent de passer par l'écran
  « Synchronisation ».
- Deux origines en production impliquent du CORS pour le navigateur : toute nouvelle adresse publique devra être
  ajoutée à `CORS_ORIGINS`, sous peine d'un échec silencieux côté navigateur.
- Le certificat TLS doit couvrir les deux sous-domaines. `AutoSSL` de cPanel le fait, à condition de laisser
  passer `/.well-known` — ce que les deux `.htaccess` prévoient.
- Les sauvegardes s'accumulent dans `$HOME/backups/ethnovigil` : leur rotation reste à décider, et elles
  contiennent des données d'enquête réelles, donc à ne jamais sortir du serveur sans chiffrement.
- Rien n'est encore vérifié sur le serveur : cet ADR décrit la méthode, pas une recette passée. Le premier
  déploiement vaudra vérification, en particulier la disponibilité de `mod_proxy` pour la règle `[P]` et
  l'installation de RDKit sur le Python du VPS.
