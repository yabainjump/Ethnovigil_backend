# Mise en production sur VPS cPanel

Même méthode que Tinguilin : les scripts sont posés dans `~` et lancés depuis `~` en SSH, avec les chemins sur la
ligne de commande. Node vient de nvm, PM2 fait tourner les processus. Les raisons sont dans
l'[ADR-0028](decisions/ADR-0028-deploiement-vps-cpanel.md).

| Script (dans `~`) | Rôle | Quand |
|---|---|---|
| `setup-ethnovigil-postgres.sh` | Installe PostgreSQL 18 dans le compte, crée la base, PM2 `ethnovigil-postgres` sur `127.0.0.1:5433` | Une fois (rejouable sans risque) |
| `deploy-ethnovigil-backend.sh` | API NestJS : build, sauvegarde, migrations, PM2 `ethnovigil-api` sur `127.0.0.1:3020` | À chaque mise à jour |
| `deploy-ethnovigil-science.sh` | Programme de calcul Python (RDKit), PM2 `ethnovigil-science`, aucun port | À chaque mise à jour |
| `deploy-ethnovigil-frontend.sh` | Application web statique dans `~/public_html/ethnovigil.yaba-in.com` | À chaque mise à jour |

Les scripts sont versionnés dans `deploy/` du dépôt backend. Le site `api.ethnovigil.yaba-in.com` ne contient
qu'un `.htaccess` de proxy vers le port 3020. Les deux dépôts GitHub sont publics : aucun identifiant n'est demandé.

**Pourquoi un PostgreSQL à part.** Celui du VPS est en version 10 (fin de support en 2022). Les migrations
demandent au moins la version 13, et le compte n'a pas les droits pour le mettre à jour. PostgreSQL 18 est donc
installé dans le compte lui-même, sans root, et n'écoute que la boucle locale. Le PostgreSQL 10 de cPanel n'est
pas touché.

Ni le code, ni le `.env`, ni la base, ni les photos ne sont sous `public_html` : les scripts refusent de tourner
sinon.

---

## Ce qu'un déploiement touche, et ce qu'il ne touche jamais

Les dépôts ne contiennent que du code. Toutes les données vivent ailleurs, et aucun script ne les efface.

| Emplacement | Contenu | Au déploiement |
|---|---|---|
| `~/apps/ethnovigil_backend` | Code de l'API et du calcul, `.env`, `node_modules`, `dist` | Code remis à jour par `git reset --hard`. Le `.env` est **sauvegardé avant**, puis conservé. Un fichier posé à la main est conservé |
| `~/apps/ethnovigil_frontend` | Code de l'application | Code remis à jour, build régénéré |
| `~/public_html/ethnovigil.yaba-in.com` | Le site publié | **Remplacé à l'identique du build** (sauf `.well-known`). Ne rien y ranger à la main |
| `~/apps/ethnovigil-data/media` | Photos d'enquête, fichiers de résultats déposés, photos de profil, justificatifs | **Jamais touché** |
| `~/apps/ethnovigil-data/postgres` | La base de données | **Jamais touché**. Une sauvegarde est prise avant chaque migration |
| `~/apps/ethnovigil-data/logs`, `…/lotus` | Journaux, fichiers LOTUS | Jamais touchés |
| `~/backups/ethnovigil` | Sauvegardes de la base, et du `.env` (les 20 dernières, dans `env/`) | Complétées à chaque déploiement |
| `~/apps/ethnovigil-science-venv`, `~/apps/ethnovigil-postgres` | Python et PostgreSQL installés | Mis à jour seulement si les versions épinglées changent |

Garde-fous :
- Le script refuse de démarrer si `MEDIA_STORAGE_PATH` pointe dans le dépôt ou sous `public_html`.
- Il refuse aussi une branche qui contiendrait un fichier `.env`, car celui-ci remplacerait celui de production.
- Les scripts n'utilisent pas `git clean` : un fichier inconnu de Git n'est jamais effacé.

Pour retrouver un `.env` : `ls -lt ~/backups/ethnovigil/env/`, puis le recopier dans
`~/apps/ethnovigil_backend/.env` (et `chmod 600`).

---

## Déploiement courant (après un `push`)

```bash
cd ~
# Backend (API + migrations, avec sauvegarde de la base avant)
cd ~
APP_DIR="$HOME/apps/ethnovigil_backend" NPM_BIN="$HOME/.nvm/versions/node/v22.23.5/bin/npm" PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" bash ./deploy-ethnovigil-backend.sh

# Calcul (worker Python)
cd ~
APP_DIR="$HOME/apps/ethnovigil_backend" PYTHON_BIN="python3.12" NPM_BIN="$HOME/.nvm/versions/node/v22.23.5/bin/npm" PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" bash ./deploy-ethnovigil-science.sh

# Front
cd ~
APP_DIR="$HOME/apps/ethnovigil_frontend" WEB_DIR="$HOME/public_html/ethnovigil.yaba-in.com" NPM_BIN="$HOME/.nvm/versions/node/v22.23.5/bin/npm" bash ./deploy-ethnovigil-frontend.sh
```

L'ordre compte : le backend et ses migrations d'abord, le front ensuite.

`PM2_BIN` est volontairement le PM2 de Tinguilin : le compte garde **un seul démon PM2**, donc une seule liste
`pm2 save` et le cron `@reboot` déjà en place. L'API tourne quand même sur Node 22, car le script donne à PM2 le
chemin exact du Node à utiliser.

Si un script change dans le dépôt, recopie-les dans `~` :
`cp ~/apps/ethnovigil_backend/deploy/*.sh ~/`.

---

## Premier déploiement

### 1. Ce qui a été vérifié sur le serveur (28 novembre 2026)

| Élément | Constat | Conséquence |
|---|---|---|
| Node | `v20.20.2` (Tinguilin) et `v22.23.5` installé par `nvm install 22` | EthnoVigil utilise le 22 |
| Python | `/bin/python3.12`, `venv` disponible | `PYTHON_BIN="python3.12"` |
| PostgreSQL du système | 10.23, pas de `sudo` | PostgreSQL 18 dans le compte (étape 3) |
| Proxy Apache | `mod_proxy_http` chargé ; Tinguilin utilise déjà une règle `[P]` | Même méthode pour l'API |
| Ports | 3000 à 3013 en grande partie occupés | API sur **3020**, PostgreSQL sur **5433** |

Dans cPanel → **Domains**, crée `ethnovigil.yaba-in.com` et `api.ethnovigil.yaba-in.com`, chacun avec son dossier
dans `public_html`, puis **SSL/TLS Status → Run AutoSSL**.

### 2. Dépôt et scripts

```bash
cd ~
mkdir -p ~/apps ~/apps/ethnovigil-data/media ~/backups/ethnovigil
chmod 700 ~/apps/ethnovigil-data/media ~/backups/ethnovigil
git clone https://github.com/yabainjump/Ethnovigil_backend.git ~/apps/ethnovigil_backend
cp ~/apps/ethnovigil_backend/deploy/*.sh ~/
ls -l ~/*ethnovigil*.sh
```

### 3. PostgreSQL 18

```bash
cd ~
APP_DIR="$HOME/apps/ethnovigil_backend" NPM_BIN="$HOME/.nvm/versions/node/v22.23.5/bin/npm" PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" bash ./setup-ethnovigil-postgres.sh
```

Le script :
1. installe `micromamba` puis PostgreSQL 18 (conda-forge) dans `~/apps/ethnovigil-postgres`, en quelques minutes ;
2. crée les données dans `~/apps/ethnovigil-data/postgres`, en `127.0.0.1:5433` seulement ;
3. le démarre sous PM2 (`ethnovigil-postgres`) ;
4. crée l'utilisateur et la base `ethnovigil`, avec un mot de passe aléatoire.

À la fin, il affiche **une seule fois** la ligne `DATABASE_URL=…` : copie-la pour l'étape 4. Si tu la perds,
relance le script avec `RESET_APP_PASSWORD=1` devant : il en crée une nouvelle.

Attendu :

```
✅ POSTGRES OK (postgres (PostgreSQL) 18.x, 127.0.0.1:5433, base ethnovigil)
```

L'administration de cette base passe par la socket locale, sans mot de passe et sans réseau :
`~/apps/ethnovigil-postgres/bin/psql -h ~/apps/ethnovigil-data/postgres-run -p 5433 -d ethnovigil`.

### 4. Le `.env`

```bash
cp ~/apps/ethnovigil_backend/production.env.example ~/apps/ethnovigil_backend/.env
chmod 600 ~/apps/ethnovigil_backend/.env
nano ~/apps/ethnovigil_backend/.env
```

À remplir :

```
HOST=127.0.0.1
PORT=3020
NODE_ENV=production
CORS_ORIGINS=https://ethnovigil.yaba-in.com,https://localhost
DATABASE_URL=            ← la ligne affichée à l'étape 3
DATABASE_SSL=false
JWT_SECRET=              ← résultat de : openssl rand -base64 48
JWT_EXPIRES_IN_SECONDS=43200   ← session de 12 h, une journée de terrain
MEDIA_STORAGE_PATH=/home/yabain/apps/ethnovigil-data/media
```

- `HOST=127.0.0.1` : avec `0.0.0.0`, le port serait ouvert sur Internet, sans TLS.
- `https://localhost` dans `CORS_ORIGINS` est l'origine de l'application Android : sans elle, le téléphone ne se
  synchronise plus.
- `MEDIA_STORAGE_PATH` : chemin **absolu**, hors de `public_html`.
- **Aide documentaire et synthèse par plante** (J10, ADR-0034) : facultatives. Sans `ANTHROPIC_API_KEY` (ou
  `OPENROUTER_API_KEY` selon `AI_PROVIDER`), les deux fonctions sont **entièrement absentes** de l'écran plutôt que
  dégradées, et aucun appel ne part du serveur. Pour les activer, ajoute la clé du seul fournisseur choisi. Utilise
  une clé **propre au serveur**, distincte de celle du poste de développement : les dépenses des deux restent
  alors distinctes dans la console du fournisseur, et révoquer l'une n'arrête pas l'autre. La clé n'est jamais
  versionnée, jamais renvoyée par l'API, jamais journalisée ; le `.env` est en `chmod 600` et le déploiement ne
  l'écrase pas.

### 5. Backend

Lance la commande « Backend » du déploiement courant. Attendu à la fin :

```
==> Sauvegarde avant migration : /home/yabain/backups/ethnovigil/ethnovigil-….dump
✅ BACKEND OK (http://127.0.0.1:3020/api)
```

### 6. Sous-domaine de l'API

Le `.htaccess` du dépôt vise le port 3000 : on le copie en remplaçant par 3020.

```bash
sed 's#127.0.0.1:3000#127.0.0.1:3020#' ~/apps/ethnovigil_backend/deploy/apache/api.htaccess > ~/public_html/api.ethnovigil.yaba-in.com/.htaccess
curl -i https://api.ethnovigil.yaba-in.com/api/health
```

Attendu : `200` et `{"status":"ok","service":"ethnovigil-api",…}`.

**Prérequis root depuis le 22 décembre 2026.** Une mise à jour d'EasyApache (correctif cPanel `EA4-418`) interdit par
défaut le drapeau `[P]` dans un `.htaccess`. Le `curl` ci-dessus répond alors `403` avec une page HTML d'Apache, et
`/etc/apache2/logs/error_log` dit `proxy [P] flag is not permitted in per-directory context`. L'autorisation se donne
dans la configuration de ce seul sous-domaine, depuis le terminal WHM, et non pour tout le serveur : celui-ci héberge
d'autres comptes, qui pourraient sinon faire passer des requêtes vers les services internes de la machine.

```bash
for t in std ssl; do
  mkdir -p /etc/apache2/conf.d/userdata/$t/2_4/yabain/api.ethnovigil.yaba-in.com
  echo "RewriteOptions AllowPerDirProxy" > /etc/apache2/conf.d/userdata/$t/2_4/yabain/api.ethnovigil.yaba-in.com/allow-perdir-proxy.conf
done
/scripts/rebuildhttpdconf && httpd -t && /scripts/restartsrv_httpd
```

`httpd -t` vérifie la configuration avant le redémarrage : s'il signale une erreur, Apache n'est pas redémarré.

### 7. Calcul

Lance la commande « Calcul ». La première fois, l'installation de RDKit prend quelques minutes. Attendu :

```
RDKit 2026.09.2 | psycopg 3.3.9
Base joignable, schéma in silico présent.
✅ Programme de calcul en ligne (PID …)
```

Puis l'import LOTUS, **une seule fois** (une dizaine de minutes). Télécharge depuis
https://zenodo.org/records/19360665 les trois fichiers listés dans `science/lotus-manifest.json`, puis :

```bash
mkdir -p ~/apps/ethnovigil-data/lotus      # y déposer les trois fichiers
cd ~/apps/ethnovigil_backend/science
~/apps/ethnovigil-science-venv/bin/python -m ethnovigil_science.lotus_import --dir ~/apps/ethnovigil-data/lotus
```

Attendu : 674 422 occurrences et 227 298 structures.

### 8. Front

Lance la commande « Front ». Attendu : `✅ Application web publiée dans …`. Contrôle :

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://ethnovigil.yaba-in.com/
curl -s -o /dev/null -w '%{http_code}\n' https://ethnovigil.yaba-in.com/tabs/dashboard   # 200, pas 404
```

Si le build est tué faute de mémoire, ajoute `NODE_OPTIONS=--max-old-space-size=3072` devant la commande.

### 9. Premier compte administrateur

Il n'existe aucun compte par défaut.

```bash
cd ~/apps/ethnovigil_backend
nano .env        # ajoute temporairement les quatre lignes ci-dessous
```

```
BOOTSTRAP_USER_EMAIL=adresse@exemple.org
BOOTSTRAP_USER_PASSWORD=une-phrase-de-passe-longue
BOOTSTRAP_USER_NAME=Administratrice
BOOTSTRAP_USER_ROLE=admin
```

```bash
PATH="$HOME/.nvm/versions/node/v22.23.5/bin:$PATH" npm run user:create
nano .env        # retire les quatre lignes BOOTSTRAP_*
```

### 10. Redémarrage du serveur

Le cron `@reboot … pm2 resurrect` de Tinguilin relance toute la liste sauvegardée, EthnoVigil compris : les
scripts font `pm2 save` à chaque passage. PostgreSQL redémarre avec les autres ; l'API et le worker réessaient
seuls tant qu'il n'est pas prêt.

```bash
$HOME/.nvm/versions/node/v20.20.2/bin/pm2 status   # ethnovigil-postgres, ethnovigil-api, ethnovigil-science : online
```

---

## Vérification dans le navigateur

Sur https://ethnovigil.yaba-in.com :

1. connexion avec le compte administrateur ;
2. une adresse profonde rechargée (F5) affiche l'application, pas un 404 ;
3. la console du navigateur ne montre aucune erreur CORS ni de politique de sécurité ;
4. sur une fiche plante validée, la rubrique « Phytochimie » dessine les structures (RDKit.js bien servi) ;
5. une analyse lancée passe de « en attente » à « à valider » (le worker répond).

L'APK construit depuis la branche publiée pointe sur `https://api.ethnovigil.yaba-in.com/api`, et cette adresse est
fixée à la compilation : la version de production ne propose plus de la changer, et efface une adresse enregistrée
auparavant sur l'appareil. Pour une recette contre un poste local, il faut une version de développement, qui garde
le réglage dans Profil → ⋮ → Synchronisation.

## Aperçu des liens

Un lien vers le site collé dans WhatsApp, Facebook, LinkedIn ou X affiche une carte construite à partir des balises
Open Graph et Twitter de `ethnovigil_frontend/src/index.html`. Les robots de ces services n'exécutent pas JavaScript :
ces balises sont donc statiques, en français, avec des adresses absolues sur `https://ethnovigil.yaba-in.com`. Si le
domaine change, il faut reprendre `canonical`, `og:url`, `og:image` et `twitter:image`.

- L'image est `src/assets/social/ethnovigil-apercu-v1.jpg` : 1200 × 630, JPEG de 73 ko (au-delà de 300 ko, WhatsApp
  peut l'ignorer). Sa source, `tools/social-preview.html`, se rend dans Chrome à 1200 × 630 puis se capture en JPEG.
  La composition reste centrée, car WhatsApp recadre parfois l'image en carré.
- Une image modifiée prend un nouveau nom (`…-v2.jpg`), reporté dans `og:image` et `twitter:image` : ces services
  gardent un aperçu en cache tant que l'adresse de l'image ne change pas.
- Après la publication du front, vérifier que l'image est servie :

```bash
curl -sI https://ethnovigil.yaba-in.com/assets/social/ethnovigil-apercu-v1.jpg | head -3   # 200, image/jpeg
```

- Puis rafraîchir les caches : Facebook avec son outil de débogage du partage (*Sharing Debugger*, « Récupérer à
  nouveau »), LinkedIn avec *Post Inspector*. WhatsApp n'offre pas d'outil : un message déjà envoyé garde l'ancien
  aperçu ; un nouveau partage relit en général les balises, et l'adresse suivie de `?v=2` force une nouvelle lecture.

---

## Entretien de PostgreSQL

Les deux tâches d'entretien ont leur script, versionné dans `deploy/` comme les autres. Copie-les dans `~` après
un déploiement qui les modifie : `cp ~/apps/ethnovigil_backend/deploy/*.sh ~/`.

### Sauvegarde quotidienne

```bash
cd ~ && bash ./backup-ethnovigil-db.sh
```

Le script se connecte par la socket locale, donc sans mot de passe. Il écrit d'abord un fichier temporaire, le
relit avec `pg_restore --list` et ne le garde que s'il contient des tables : une sauvegarde interrompue ou vide
est écartée. Il garde les **14 dernières quotidiennes** dans `~/backups/ethnovigil/daily/`, et la première
sauvegarde de chaque mois pendant **6 mois** dans `monthly/` (un lien physique, qui ne prend pas de place en
plus). Rien n'est supprimé tant qu'une sauvegarde n'a pas réussi, ni si la place libre est insuffisante. Les
sauvegardes prises avant les migrations par `deploy-ethnovigil-backend.sh` restent à la racine de
`~/backups/ethnovigil/` et ne sont jamais touchées par la rotation.

Pour la lancer chaque nuit, un seul script pose tout :

```bash
cp ~/apps/ethnovigil_backend/deploy/install-backup-cron.sh ~/ && cd ~ && bash ./install-backup-cron.sh
```

Il copie `backup-ethnovigil-db.sh` dans `~`, crée `~/apps/ethnovigil-data/logs/`, lance une première sauvegarde
et **n'ajoute la ligne à la crontab que si celle-ci a réussi**. Les lignes déjà présentes — le `@reboot … pm2
resurrect` notamment — sont conservées : la crontab est relue, complétée, puis réécrite, après une copie de
l'ancienne dans `~/crontab-avant-sauvegarde-<date>.txt`. Relancé, il constate que la ligne existe et s'arrête.
Si `crontab` est indisponible sur l'hébergement, il s'arrête sans rien changer et affiche la ligne à poser à la
main avec `crontab -e` :

```cron
17 3 * * * /bin/bash $HOME/backup-ethnovigil-db.sh >> $HOME/apps/ethnovigil-data/logs/backup.log 2>&1
```

L'heure se règle par `CRON_HOUR` et `CRON_MINUTE`, à une heure creuse et jamais pendant un déploiement.

Vérifie le lendemain : `tail -n 20 ~/apps/ethnovigil-data/logs/backup.log` et `ls -lh ~/backups/ethnovigil/daily/`.

Ces fichiers contiennent des données d'enquête réelles. Ils restent dans le compte, en `chmod 600`, et ne sortent
pas du serveur sans chiffrement. Une copie hors du serveur reste à organiser : une seule machine, c'est un seul
incident matériel.

Pour restaurer une sauvegarde :

```bash
~/apps/ethnovigil-postgres/bin/pg_restore --clean --if-exists --dbname "postgresql://…" ~/backups/ethnovigil/daily/ethnovigil-<date>.dump
```

### Mises à jour de sécurité

Elles ne viennent pas toutes seules, contrairement à un paquet du système. Une fois par mois, ou à chaque annonce
de version mineure :

```bash
cd ~
APP_DIR="$HOME/apps/ethnovigil_backend" PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" bash ./update-ethnovigil-postgres.sh
```

Le script prend d'abord une sauvegarde vérifiée, reste dans la série 18, ne redémarre que si la version a changé,
puis contrôle que la base répond et que `/api/health` répond aussi. En cas d'échec, il affiche la commande qui
réinstalle la version précédente. `CHECK_ONLY=1` montre ce qu'il installerait, sans rien changer.

On reste sur la version 18 : une version majeure demande une migration des données (`pg_upgrade`), à préparer.

### Journal

`pm2 logs ethnovigil-postgres --lines 50 --nostream`. Aucune requête n'est journalisée.

## Dépannage

| Symptôme | Geste |
|---|---|
| « .env manquant » | Étape 4 |
| « EthnoVigil demande Node 22.12 » | `NPM_BIN` pointe encore sur Node 20 |
| « le port 5433 est déjà pris » | `PG_PORT=5434` devant la commande de l'étape 3, et le même port dans `DATABASE_URL` |
| `pg_dump: error: aborting because of server version mismatch` | Le script a pris le `pg_dump` 10 du système : vérifier que `~/apps/ethnovigil-postgres/bin/pg_dump` existe |
| « MEDIA_STORAGE_PATH doit être absolu » | `/home/yabain/apps/ethnovigil-data/media` |
| `api…/api/health` en 503 ou 500 | API arrêtée (`pm2 status`), ou port du `.htaccess` différent de `PORT` |
| `api…/api/health` en 403, page HTML d'Apache | Proxy `[P]` refusé par Apache depuis le correctif `EA4-418` : prérequis root de l'étape 6. Le journal `/etc/apache2/logs/error_log` le confirme |
| « blocked by CORS policy » dans le navigateur | D'abord `curl -i https://api…/api/health` : une page d'erreur d'Apache (403, 503) ne porte aucun en-tête CORS, et le navigateur l'annonce comme un refus CORS. Seulement si l'API répond `200` : ajouter l'origine à `CORS_ORIGINS`, puis relancer le script backend |
| Structures chimiques non dessinées | Relancer le script front : son `.htaccess` déclare le type `.wasm` |
| Deux en-têtes `Cache-Control` sur le site ou l'API | Le `.htaccess` du site principal de `public_html` s'applique aux sous-dossiers. Relancer le script front, et recopier `api.htaccess` (étape 6) : tous deux annulent cet héritage |
| Analyses bloquées « en attente » | `pm2 logs ethnovigil-science --lines 50 --nostream` |
| Message « In-memory PM2 is out-of-date » | Deux versions de PM2 se croisent : utiliser partout le même `PM2_BIN` |

Journaux : `pm2 logs ethnovigil-api --lines 60 --nostream`, `pm2 logs ethnovigil-science --lines 60 --nostream`.
Ils ne contiennent ni secret, ni donnée personnelle, ni contenu d'enquête.

## Revenir en arrière

Le script récupère toujours la tête d'une branche distante (`git reset --hard origin/<branche>`). Pour revenir au
code d'un commit connu, crée sur GitHub une branche qui pointe dessus (par exemple `retour`), puis :

```bash
cd ~
BRANCH=retour SKIP_MIGRATIONS=1 APP_DIR="$HOME/apps/ethnovigil_backend" NPM_BIN=… PM2_BIN=… bash ./deploy-ethnovigil-backend.sh
```

Pour la base, restaure la sauvegarde prise juste avant la migration fautive (celles des déploiements sont à la
racine de `~/backups/ethnovigil/`, les quotidiennes dans `daily/`) :

```bash
~/apps/ethnovigil-postgres/bin/pg_restore --clean --if-exists --dbname "postgresql://…" ~/backups/ethnovigil/ethnovigil-<date>.dump
```
