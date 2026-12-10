#!/usr/bin/env bash
# Mise à jour de sécurité du PostgreSQL d'EthnoVigil (version mineure de la série 18), une fois par mois. Depuis ~ :
#
#   cd ~
#   APP_DIR="$HOME/apps/ethnovigil_backend" \
#   PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" \
#   bash ./update-ethnovigil-postgres.sh
#
# CHECK_ONLY=1 montre seulement ce que la mise à jour installerait, sans rien changer.
#
# Étapes : sauvegarde vérifiée (backup-ethnovigil-db.sh), mise à jour dans la série 18, redémarrage seulement si
# la version a changé, puis contrôle de la base et de /api/health. Une version majeure n'est jamais installée :
# elle demande une migration des données (pg_upgrade), à préparer à part.
#
# Autres variables : TOOLS_DIR, PG_HOME, PG_RUN, PG_PORT, PG_VERSION (18), BACKUP_SCRIPT.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/ethnovigil_backend}"
TOOLS_DIR="${TOOLS_DIR:-$HOME/apps/ethnovigil-tools}"
PG_HOME="${PG_HOME:-$HOME/apps/ethnovigil-postgres}"
PG_RUN="${PG_RUN:-$HOME/apps/ethnovigil-data/postgres-run}"
PG_PORT="${PG_PORT:-5433}"
PG_VERSION="${PG_VERSION:-18}"
PM2_BIN="${PM2_BIN:-pm2}"
BACKUP_SCRIPT="${BACKUP_SCRIPT:-$HOME/backup-ethnovigil-db.sh}"
[ -f "$BACKUP_SCRIPT" ] || BACKUP_SCRIPT="$APP_DIR/deploy/backup-ethnovigil-db.sh"
PM2_APP_NAME='ethnovigil-postgres'
MICROMAMBA="$TOOLS_DIR/bin/micromamba"
# Même racine que setup-ethnovigil-postgres.sh : les paquets déjà téléchargés y sont réutilisés.
export MAMBA_ROOT_PREFIX="$TOOLS_DIR/mamba"

fail() { echo "ERREUR: $*"; exit 1; }
pg_version() { "$PG_HOME/bin/postgres" --version | awk '{ print $NF }'; }
mamba_update() {
  "$MICROMAMBA" update --yes --prefix "$PG_HOME" --override-channels -c conda-forge "postgresql=$PG_VERSION" "$@"
}

[[ "$PG_VERSION" =~ ^[0-9]+$ ]] || fail "PG_VERSION doit être un nombre."
[ -x "$MICROMAMBA" ] || fail "micromamba introuvable ($MICROMAMBA) : PostgreSQL a-t-il été installé par setup-ethnovigil-postgres.sh ?"
[ -x "$PG_HOME/bin/postgres" ] || fail "PostgreSQL introuvable dans $PG_HOME."
BEFORE="$(pg_version)"
echo "==> PostgreSQL installé : $BEFORE"

if [ "${CHECK_ONLY:-0}" = '1' ]; then
  mamba_update --dry-run
  echo "==> Simulation seulement : rien n'a été modifié."
  exit 0
fi

command -v "$PM2_BIN" >/dev/null 2>&1 || fail "pm2 introuvable. Donne son chemin complet via PM2_BIN."
[ -f "$BACKUP_SCRIPT" ] || fail "backup-ethnovigil-db.sh introuvable : copie les scripts dans ~ (cp ~/apps/ethnovigil_backend/deploy/*.sh ~/)."

# --- 1. Sauvegarde vérifiée avant tout changement ---
bash "$BACKUP_SCRIPT"

# --- 2. Mise à jour, bornée à la série majeure en place ---
mamba_update
AFTER="$(pg_version)"
case "$AFTER" in
  "$PG_VERSION".*) ;;
  *) fail "version $AFTER installée au lieu de la série $PG_VERSION. PostgreSQL n'a pas été redémarré.
       Pour revenir en arrière : $MICROMAMBA install --yes --prefix $PG_HOME --override-channels -c conda-forge \"postgresql=$BEFORE\"" ;;
esac
if [ "$AFTER" = "$BEFORE" ]; then
  echo "✅ Déjà à jour ($BEFORE) : PostgreSQL n'a pas été redémarré."
  exit 0
fi

# --- 3. Redémarrage (arrêt propre, une minute accordée par l'écosystème PM2) ---
echo "==> $BEFORE → $AFTER : redémarrage de $PM2_APP_NAME"
"$PM2_BIN" restart "$PM2_APP_NAME"
for _ in $(seq 1 60); do
  "$PG_HOME/bin/pg_isready" --quiet --host="$PG_RUN" --port="$PG_PORT" && break
  sleep 1
done
"$PG_HOME/bin/pg_isready" --quiet --host="$PG_RUN" --port="$PG_PORT" || {
  echo "❌ PostgreSQL ne répond plus après la mise à jour. Journal :"
  "$PM2_BIN" logs "$PM2_APP_NAME" --lines 40 --nostream || true
  echo "   Pour revenir à $BEFORE :"
  echo "   $MICROMAMBA install --yes --prefix $PG_HOME --override-channels -c conda-forge \"postgresql=$BEFORE\" && $PM2_BIN restart $PM2_APP_NAME"
  exit 1
}

# --- 4. L'API se reconnecte seule ; on vérifie qu'elle répond ---
API_PORT="$(sed -n 's/^[[:space:]]*PORT[[:space:]]*=//p' "$APP_DIR/.env" 2>/dev/null | tail -n 1 | tr -d "\r\"' ")"
API_PORT="${API_PORT:-3000}"
for _ in $(seq 1 30); do
  curl -fsS -o /dev/null "http://127.0.0.1:$API_PORT/api/health" && break
  sleep 1
done
curl -fsS -o /dev/null "http://127.0.0.1:$API_PORT/api/health" \
  || fail "PostgreSQL $AFTER répond, mais pas l'API (pm2 logs ethnovigil-api --lines 50 --nostream)."
echo "✅ PostgreSQL $BEFORE → $AFTER, base et API en ligne."
