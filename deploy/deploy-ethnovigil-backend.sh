#!/usr/bin/env bash
# Déploiement BACKEND EthnoVigil (NestJS + PM2), façon Tinguilin (ADR-0028).
# Script à copier dans ~ puis à lancer depuis ~ :
#
#   cd ~
#   APP_DIR="$HOME/apps/ethnovigil_backend" \
#   NPM_BIN="$HOME/.nvm/versions/node/v22.X.Y/bin/npm" \
#   PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" \
#   bash ./deploy-ethnovigil-backend.sh
#
# Étapes : récupération de la branche, build, sauvegarde pg_dump, migrations, PM2, contrôle /api/health.
# Le .env de PRODUCTION doit exister dans APP_DIR (il n'est pas dans Git) et n'est jamais écrasé.
#
# Autres variables : REPO_URL, BRANCH, BACKUP_DIR, SKIP_MIGRATIONS=1, ALLOW_MIGRATION_WITHOUT_BACKUP=1.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/ethnovigil_backend}"
REPO_URL="${REPO_URL:-https://github.com/yabainjump/Ethnovigil_backend.git}"
BRANCH="${BRANCH:-main}"
NPM_BIN="${NPM_BIN:-npm}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/ethnovigil}"
# pg_dump doit être de la même version que le serveur : celui du PostgreSQL 18 installé dans le compte, s'il
# existe, sinon celui du système.
DEFAULT_PG_DUMP="$HOME/apps/ethnovigil-postgres/bin/pg_dump"
[ -x "$DEFAULT_PG_DUMP" ] || DEFAULT_PG_DUMP='pg_dump'
PG_DUMP_BIN="${PG_DUMP_BIN:-$DEFAULT_PG_DUMP}"
PM2_APP_NAME='ethnovigil-api'

# --- Garde-fou : ni le code ni le .env ne doivent être servis par Apache ---
case "$APP_DIR/" in
  "$HOME/public_html"/* | "$HOME/public_html/")
    echo "ERREUR: APP_DIR ($APP_DIR) est sous public_html. Le .env et le code source seraient servis par Apache."
    echo "        Mets le dépôt dans \$HOME/apps."
    exit 1 ;;
esac

# --- Node et PM2 ---
if [ "$NPM_BIN" = 'npm' ]; then
  command -v npm >/dev/null 2>&1 || { echo "ERREUR: npm introuvable. Donne son chemin complet via NPM_BIN."; exit 1; }
  NODE_BIN="$(dirname "$(command -v npm)")"
else
  [ -x "$NPM_BIN" ] || { echo "ERREUR: NPM_BIN ($NPM_BIN) n'est pas exécutable. Vérifie : ls ~/.nvm/versions/node/"; exit 1; }
  NODE_BIN="$(dirname "$NPM_BIN")"
fi
export PATH="$NODE_BIN:$PATH"
PM2_BIN="${PM2_BIN:-$NODE_BIN/pm2}"
[ -x "$PM2_BIN" ] || PM2_BIN='pm2'
command -v "$PM2_BIN" >/dev/null 2>&1 || { echo "ERREUR: pm2 introuvable. Installe-le : $NPM_BIN install -g pm2"; exit 1; }

NODE_VERSION="$("$NODE_BIN/node" -p 'process.versions.node')"
NODE_MAJOR="${NODE_VERSION%%.*}"
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "ERREUR: EthnoVigil demande Node 22.12 ou plus (trouvé $NODE_VERSION). Installe-le : nvm install 22"
  exit 1
fi

echo "==> BACKEND | APP_DIR=$APP_DIR | branch=$BRANCH | node=$NODE_VERSION"

# --- Récupération du code dans APP_DIR ---
# Aucune donnée ne vit dans le dépôt : photos et fichiers déposés sont sous MEDIA_STORAGE_PATH, la base, les
# journaux et les sauvegardes dans ~/apps/ethnovigil-data et ~/backups. Le dépôt ne contient que le code, le .env
# et ce que le build régénère (node_modules, dist).
if [ ! -d "$APP_DIR/.git" ]; then
  mkdir -p "$APP_DIR"
  git -C "$APP_DIR" init -q
  git -C "$APP_DIR" remote add origin "$REPO_URL" 2>/dev/null \
    || git -C "$APP_DIR" remote set-url origin "$REPO_URL"
fi
cd "$APP_DIR"

# Sauvegarde du .env avant toute opération Git, comme pour Tinguilin ; les 20 dernières sont gardées.
ENV_BACKUP_DIR="$BACKUP_DIR/env"
mkdir -p "$ENV_BACKUP_DIR"
chmod 700 "$BACKUP_DIR" "$ENV_BACKUP_DIR"
if [ -f .env ]; then
  cp -p .env "$ENV_BACKUP_DIR/env-$(date +%F-%H%M%S)"
  chmod 600 "$ENV_BACKUP_DIR"/env-*
  ls -1t "$ENV_BACKUP_DIR"/env-* | tail -n +21 | xargs -r rm -f
fi

git fetch --prune origin "$BRANCH"
# `git reset --hard` n'écrase un fichier non suivi que si la branche visée le contient. On refuse donc une branche
# qui porterait un .env : il remplacerait celui de production.
if git cat-file -e "origin/$BRANCH:.env" 2>/dev/null; then
  echo "ERREUR: la branche $BRANCH contient un fichier .env. Le déploiement remplacerait celui de production. Arrêt."
  exit 1
fi
# Pas de `git clean` : il effacerait tout fichier non suivi posé dans le dépôt. `git reset --hard` suffit à
# remettre le code à jour, fichiers supprimés en amont compris.
git reset --hard "origin/$BRANCH"

[ -f .env ] || {
  echo "ERREUR: .env manquant dans $APP_DIR."
  echo "        cp $APP_DIR/production.env.example $APP_DIR/.env, remplis-le, puis relance."
  exit 1
}
chmod 600 .env
LOG_DIR="$HOME/apps/ethnovigil-data/logs"
mkdir -p "$LOG_DIR"
chmod 700 "$LOG_DIR"

# Lecture d'une valeur du .env sans l'afficher.
read_env() {
  sed -n "s/^[[:space:]]*$1[[:space:]]*=//p" .env | tail -n 1 | tr -d '\r' | sed "s/^[\"']//; s/[\"']\$//"
}
APP_PORT="$(read_env PORT)"
APP_PORT="${APP_PORT:-3000}"
MEDIA_DIR="$(read_env MEDIA_STORAGE_PATH)"
DATABASE_URL="$(read_env DATABASE_URL)"
[ -n "$DATABASE_URL" ] || { echo "ERREUR: DATABASE_URL manquant dans .env."; exit 1; }

# --- Stockage privé (photos, fichiers déposés) : absolu, hors dépôt, hors racine web (ADR-0009) ---
case "$MEDIA_DIR" in
  /*) ;;
  *) echo "ERREUR: MEDIA_STORAGE_PATH doit être absolu (ex. $HOME/apps/ethnovigil-data/media)."; exit 1 ;;
esac
case "$MEDIA_DIR/" in
  "$HOME/public_html"/* | "$APP_DIR"/*)
    echo "ERREUR: MEDIA_STORAGE_PATH ($MEDIA_DIR) est sous public_html ou dans le dépôt."
    echo "        Les photos et les fichiers déposés seraient publics, ou effacés au déploiement."
    exit 1 ;;
esac
mkdir -p "$MEDIA_DIR"
chmod 700 "$MEDIA_DIR"

# --- Build ---
"$NPM_BIN" ci --no-audit --no-fund
"$NPM_BIN" run build
[ -f dist/main.js ] || { echo "ERREUR: dist/main.js manquant après build."; exit 1; }

# --- Sauvegarde puis migrations ---
if [ "${SKIP_MIGRATIONS:-0}" = '1' ]; then
  echo "==> Migrations ignorées (SKIP_MIGRATIONS=1)."
else
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR"
  if command -v "$PG_DUMP_BIN" >/dev/null 2>&1; then
    DUMP_FILE="$BACKUP_DIR/ethnovigil-$(date +%F-%H%M%S).dump"
    "$PG_DUMP_BIN" --format=custom --file="$DUMP_FILE" "$DATABASE_URL"
    chmod 600 "$DUMP_FILE"
    echo "==> Sauvegarde avant migration : $DUMP_FILE"
  elif [ "${ALLOW_MIGRATION_WITHOUT_BACKUP:-0}" = '1' ]; then
    echo "ATTENTION: pg_dump absent, migrations appliquées sans sauvegarde (demandé explicitement)."
  else
    echo "ERREUR: pg_dump absent, aucune sauvegarde possible avant la migration."
    echo "        Installe le client PostgreSQL, ou relance avec ALLOW_MIGRATION_WITHOUT_BACKUP=1 en connaissance de cause."
    exit 1
  fi
  "$NPM_BIN" run db:migrate
fi

# --- PM2 : (re)démarrage propre + persistance, comme pour Tinguilin ---
# Supprimer puis redémarrer applique toute la configuration de l'écosystème (journaux compris) ; un simple
# reload garderait les anciens réglages. NODE_INTERPRETER fixe la version de Node de l'API : le démon PM2 peut
# avoir été lancé par un autre Node (celui de Tinguilin), et sans cela l'API tournerait sur ce Node-là.
"$PM2_BIN" delete "$PM2_APP_NAME" >/dev/null 2>&1 || true
NODE_INTERPRETER="$NODE_BIN/node" APP_CWD="$APP_DIR" \
  "$PM2_BIN" start deploy/pm2/ecosystem.config.cjs --only "$PM2_APP_NAME"
"$PM2_BIN" save

# --- Healthcheck local ---
for _ in $(seq 1 30); do
  if curl -fsS --max-time 5 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1; then
    echo "✅ BACKEND OK (http://127.0.0.1:$APP_PORT/api)"
    exit 0
  fi
  sleep 2
done
echo "❌ Healthcheck KO. Logs:"
"$PM2_BIN" logs "$PM2_APP_NAME" --lines 40 --nostream || true
exit 1
