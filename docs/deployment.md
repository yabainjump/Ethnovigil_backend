# Mise en production sur VPS cPanel

Même méthode que Tinguilin : trois scripts posés dans `~`, lancés depuis `~` en SSH, avec les chemins sur la ligne
de commande. Node vient de nvm, PM2 fait tourner les processus. Les raisons sont dans
l'[ADR-0028](decisions/ADR-0028-deploiement-vps-cpanel.md).

| Script (dans `~`) | Ce qu'il déploie | Dépôt récupéré | Destination |
|---|---|---|---|
| `deploy-ethnovigil-backend.sh` | API NestJS, migrations | `Ethnovigil_backend` | `~/apps/ethnovigil_backend`, PM2 `ethnovigil-api`, port 3000 |
| `deploy-ethnovigil-science.sh` | Programme de calcul Python (RDKit) | même dépôt | PM2 `ethnovigil-science`, aucun port |
| `deploy-ethnovigil-frontend.sh` | Application web statique | `Ethnovigil_frontend` | `~/public_html/ethnovigil.yaba-in.com` |

Les trois scripts sont versionnés dans `deploy/` du dépôt backend. Le site de l'API,
`api.ethnovigil.yaba-in.com`, ne contient qu'un `.htaccess` de proxy vers le port 3000.

Ni le code, ni le `.env`, ni les photos ne sont sous `public_html` : les scripts refusent de tourner sinon.

---

## Déploiement courant (après un `push`)

```bash
cd ~
# Backend (API + migrations, avec sauvegarde de la base avant)
cd ~
APP_DIR="$HOME/apps/ethnovigil_backend" NPM_BIN="$HOME/.nvm/versions/node/v22.X.Y/bin/npm" PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" bash ./deploy-ethnovigil-backend.sh

# Calcul (worker Python)
cd ~
APP_DIR="$HOME/apps/ethnovigil_backend" PYTHON_BIN="python3.13" NPM_BIN="$HOME/.nvm/versions/node/v22.X.Y/bin/npm" PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" bash ./deploy-ethnovigil-science.sh

# Front
cd ~
APP_DIR="$HOME/apps/ethnovigil_frontend" WEB_DIR="$HOME/public_html/ethnovigil.yaba-in.com" NPM_BIN="$HOME/.nvm/versions/node/v22.X.Y/bin/npm" bash ./deploy-ethnovigil-frontend.sh
```

Remplace `v22.X.Y` par la version installée (étape 1). L'ordre compte : le backend et ses migrations d'abord,
le front ensuite.

`PM2_BIN` est volontairement le PM2 de Tinguilin : le compte garde **un seul démon PM2**, donc une seule liste
`pm2 save` et le cron `@reboot` déjà en place. L'API tourne quand même sur Node 22 : le script donne à PM2 le
chemin exact du Node à utiliser.

Si un script change dans le dépôt, recopie-le dans `~` (étape 3.1).

---

## Premier déploiement

### 1. Node 22 avec nvm

EthnoVigil demande **Node 22.12 ou plus** ; Tinguilin reste sur son Node 20.

```bash
source ~/.nvm/nvm.sh
nvm install 22
ls ~/.nvm/versions/node/          # note le v22.X.Y affiché
```

Tinguilin n'est pas touché : ses commandes donnent le chemin complet de son Node 20, comme celles d'EthnoVigil
donnent celui du Node 22.

### 2. Vérifier le serveur

```bash
command -v python3.13 || command -v python3.12 || python3 --version   # Python 3.11 à 3.14 pour RDKit
command -v pg_dump                                                    # sauvegarde avant migration
httpd -M 2>/dev/null | grep -E 'proxy_module|proxy_http_module'      # proxy du sous-domaine API
ss -ltn | grep -E ':3000\b' || echo "port 3000 libre"                 # Tinguilin utilise 3001
```

- **Pas de `python3.13`** → mets la version trouvée dans `PYTHON_BIN` (3.11 au minimum).
- **Pas de `pg_dump`** → à installer : le script backend refuse de migrer sans sauvegarde. C'est voulu.
- **Pas de `proxy_http_module`** → à faire activer (EasyApache 4 → `mod_proxy`, `mod_proxy_http`) avant l'étape 5.
- **Port 3000 occupé** → choisis-en un autre dans le `.env` (`PORT=`) et dans `api.htaccess`.

Dans cPanel → **Domains**, crée `ethnovigil.yaba-in.com` et `api.ethnovigil.yaba-in.com`, chacun avec son
dossier dans `public_html`, puis **SSL/TLS Status → Run AutoSSL**.

### 3. Base PostgreSQL

cPanel → **PostgreSQL Databases** : crée la base, l'utilisateur, associe-les. Puis vérifie :

```bash
psql "postgresql://UTILISATEUR:MOT_DE_PASSE@127.0.0.1:5432/BASE" -c "select version();"
```

cPanel préfixe souvent les noms par le compte (`moncompte_ethnovigil`) : reprends exactement ce qu'il affiche.

### 3.1 Récupérer les scripts et écrire le `.env`

```bash
cd ~
mkdir -p ~/apps ~/apps/ethnovigil-data/media ~/backups/ethnovigil
chmod 700 ~/apps/ethnovigil-data/media ~/backups/ethnovigil

git clone https://github.com/yabainjump/Ethnovigil_backend.git ~/apps/ethnovigil_backend
cp ~/apps/ethnovigil_backend/deploy/deploy-ethnovigil-*.sh ~/

cp ~/apps/ethnovigil_backend/production.env.example ~/apps/ethnovigil_backend/.env
chmod 600 ~/apps/ethnovigil_backend/.env
nano ~/apps/ethnovigil_backend/.env
```

À remplir :

```
HOST=127.0.0.1
PORT=3000
NODE_ENV=production
CORS_ORIGINS=https://ethnovigil.yaba-in.com,https://localhost
DATABASE_URL=postgresql://UTILISATEUR:MOT_DE_PASSE@127.0.0.1:5432/BASE
DATABASE_SSL=false
JWT_SECRET=           ← résultat de : openssl rand -base64 48
MEDIA_STORAGE_PATH=/home/COMPTE/apps/ethnovigil-data/media
```

- `HOST=127.0.0.1` : avec `0.0.0.0`, le port 3000 serait ouvert sur Internet, sans TLS.
- `https://localhost` dans `CORS_ORIGINS` est l'origine de l'application Android : sans elle, le téléphone ne se
  synchronise plus.
- `MEDIA_STORAGE_PATH` : chemin **absolu**, hors de `public_html` (`echo $HOME` donne le début).

### 4. Backend

Lance la commande « Backend » du déploiement courant. Attendu à la fin :

```
==> Sauvegarde avant migration : /home/COMPTE/backups/ethnovigil/ethnovigil-….dump
✅ BACKEND OK (http://127.0.0.1:3000/api)
```

### 5. Sous-domaine de l'API

```bash
cp ~/apps/ethnovigil_backend/deploy/apache/api.htaccess ~/public_html/api.ethnovigil.yaba-in.com/.htaccess
curl -i https://api.ethnovigil.yaba-in.com/api/health
```

Attendu : `200` et `{"status":"ok","service":"ethnovigil-api",…}`. Une erreur 500 vient presque toujours de
`mod_proxy` absent (étape 2).

### 6. Calcul

Lance la commande « Calcul ». La première fois, l'installation de RDKit (environ 150 Mo) prend quelques minutes.
Attendu :

```
RDKit 2026.09.2 | psycopg 3.3.9
Base joignable, schéma in silico présent.
✅ Programme de calcul en ligne (PID …)
```

Puis l'import LOTUS, **une seule fois** (une dizaine de minutes) : télécharge depuis
https://zenodo.org/records/19360665 les trois fichiers listés dans `science/lotus-manifest.json`, puis :

```bash
mkdir -p ~/apps/ethnovigil-data/lotus      # y déposer les trois fichiers
cd ~/apps/ethnovigil_backend/science
~/apps/ethnovigil-science-venv/bin/python -m ethnovigil_science.lotus_import --dir ~/apps/ethnovigil-data/lotus
```

Attendu : 674 422 occurrences, 227 298 structures.

Si RDKit refuse de s'installer, l'API et le site marchent quand même : seules les rubriques « Phytochimie » et
« Toxicologie prédictive » restent sans résultat.

### 7. Front

Lance la commande « Front ». Attendu : `✅ Application web publiée dans …`. Contrôle :

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://ethnovigil.yaba-in.com/
curl -s -o /dev/null -w '%{http_code}\n' https://ethnovigil.yaba-in.com/tabs/dashboard   # 200, pas 404
```

Si le build est tué faute de mémoire, ajoute `NODE_OPTIONS=--max-old-space-size=3072` devant la commande.

### 8. Premier compte administrateur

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
PATH="$HOME/.nvm/versions/node/v22.X.Y/bin:$PATH" npm run user:create
nano .env        # retire les quatre lignes BOOTSTRAP_*
```

### 9. Redémarrage du serveur

Le cron `@reboot … pm2 resurrect` de Tinguilin relance toute la liste sauvegardée, EthnoVigil compris : les
scripts font `pm2 save` à chaque passage. Vérifie juste que les deux processus y figurent :

```bash
$HOME/.nvm/versions/node/v20.20.2/bin/pm2 status    # ethnovigil-api et ethnovigil-science : online
```

---

## Vérification dans le navigateur

Sur https://ethnovigil.yaba-in.com :

1. connexion avec le compte administrateur ;
2. une adresse profonde rechargée (F5) affiche l'application, pas un 404 ;
3. la console du navigateur ne montre aucune erreur CORS ni de politique de sécurité ;
4. sur une fiche plante validée, la rubrique « Phytochimie » dessine les structures (RDKit.js bien servi) ;
5. une analyse lancée passe de « en attente » à « à valider » (le worker répond).

L'APK construit depuis la branche publiée pointe déjà sur `https://api.ethnovigil.yaba-in.com/api`. L'écran
**Plus → Synchronisation** permet d'en changer pour une recette.

---

## Dépannage

| Symptôme | Geste |
|---|---|
| « .env manquant » | Étape 3.1 |
| « EthnoVigil demande Node 22.12 » | `NPM_BIN` pointe encore sur Node 20 : étape 1 |
| « pg_dump absent » | Installer le client PostgreSQL. `ALLOW_MIGRATION_WITHOUT_BACKUP=1` passe outre, en connaissance de cause |
| « MEDIA_STORAGE_PATH doit être absolu » | `/home/COMPTE/apps/ethnovigil-data/media` |
| `api…/api/health` en 500 | `mod_proxy` absent (étape 2) |
| Le site s'affiche, mais « blocked by CORS policy » | Ajouter l'origine à `CORS_ORIGINS`, puis relancer le script backend |
| Structures chimiques non dessinées | Relancer le script front : son `.htaccess` déclare le type `.wasm` |
| Analyses bloquées « en attente » | `pm2 logs ethnovigil-science --lines 50 --nostream` |
| Message « In-memory PM2 is out-of-date » | Deux versions de PM2 se croisent : utiliser partout le même `PM2_BIN` |

Journaux : `pm2 logs ethnovigil-api --lines 60 --nostream`, `pm2 logs ethnovigil-science --lines 60 --nostream`.
Ils ne contiennent ni secret, ni donnée personnelle, ni contenu d'enquête.

## Revenir en arrière

Le script récupère toujours la tête d'une branche distante (`git reset --hard origin/<branche>`). Pour revenir
au code d'un commit connu, crée sur GitHub une branche qui pointe dessus (par exemple `retour`), puis :

```bash
cd ~
BRANCH=retour SKIP_MIGRATIONS=1 APP_DIR="$HOME/apps/ethnovigil_backend" NPM_BIN=… PM2_BIN=… bash ./deploy-ethnovigil-backend.sh
```

Pour la base, restaure la sauvegarde prise juste avant la migration fautive :

```bash
pg_restore --clean --if-exists --dbname "postgresql://…" ~/backups/ethnovigil/ethnovigil-<date>.dump
```

Les sauvegardes contiennent des données d'enquête réelles : elles ne sortent pas du serveur sans chiffrement, et
leur rotation reste à mettre en place.
