#!/usr/bin/env bash
# Déploiement du PROGRAMME DE CALCUL EthnoVigil (worker Python + PM2), façon Tinguilin (ADR-0022, ADR-0028).
# À lancer depuis ~, juste après deploy-ethnovigil-backend.sh :
#
#   cd ~
#   APP_DIR="$HOME/apps/ethnovigil_backend" \
#   PYTHON_BIN="python3.13" \
#   PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" \
#   bash ./deploy-ethnovigil-science.sh
#
# Le worker n'ouvre aucun port : il prend les analyses en file dans PostgreSQL. Il partage le dépôt et le .env
# du backend ; son environnement Python vit hors du dépôt pour survivre aux déploiements.
#
# Autres variables : VENV_DIR, NPM_BIN.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/ethnovigil_backend}"
VENV_DIR="${VENV_DIR:-$HOME/apps/ethnovigil-science-venv}"
PYTHON_BIN="${PYTHON_BIN:-python3.13}"
NPM_BIN="${NPM_BIN:-npm}"
PM2_APP_NAME='ethnovigil-science'

[ -d "$APP_DIR/science" ] || { echo "ERREUR: $APP_DIR/science est absent. Lance d'abord deploy-ethnovigil-backend.sh."; exit 1; }
[ -f "$APP_DIR/.env" ] || { echo "ERREUR: $APP_DIR/.env est absent. Lance d'abord deploy-ethnovigil-backend.sh."; exit 1; }

# L'environnement Python ne doit pas être dans le dépôt : `git clean` et `git reset` le détruiraient.
case "$VENV_DIR/" in
  "$APP_DIR"/*) echo "ERREUR: VENV_DIR ($VENV_DIR) est dans le dépôt. Mets-le dans \$HOME/apps."; exit 1 ;;
esac
case "$VENV_DIR/" in
  "$HOME/public_html"/*) echo "ERREUR: VENV_DIR ne doit pas être sous public_html."; exit 1 ;;
esac

# --- PM2 (fourni par l'installation Node de l'API) ---
if [ "$NPM_BIN" = 'npm' ]; then
  command -v npm >/dev/null 2>&1 || { echo "ERREUR: npm introuvable. Donne son chemin complet via NPM_BIN."; exit 1; }
  NODE_BIN="$(dirname "$(command -v npm)")"
else
  NODE_BIN="$(dirname "$NPM_BIN")"
fi
export PATH="$NODE_BIN:$PATH"
PM2_BIN="${PM2_BIN:-$NODE_BIN/pm2}"
[ -x "$PM2_BIN" ] || PM2_BIN='pm2'
command -v "$PM2_BIN" >/dev/null 2>&1 || { echo "ERREUR: pm2 introuvable. Installe-le : $NPM_BIN install -g pm2"; exit 1; }

# --- Python ---
command -v "$PYTHON_BIN" >/dev/null 2>&1 || {
  echo "ERREUR: $PYTHON_BIN introuvable. Le programme de calcul demande Python 3.13 (science/README.md)."
  echo "        Donne le chemin complet via PYTHON_BIN, par exemple /usr/bin/python3.13."
  exit 1
}
PY_VERSION="$("$PYTHON_BIN" -c 'import sys; print("%d.%d" % sys.version_info[:2])')"
case "$PY_VERSION" in
  3.11 | 3.12 | 3.13 | 3.14) ;;
  *) echo "ERREUR: Python 3.11 à 3.14 attendu (trouvé $PY_VERSION). RDKit 2026.9.2 ne publie pas de roue ailleurs."; exit 1 ;;
esac

echo "==> Calcul | dépôt=$APP_DIR | venv=$VENV_DIR | python=$PY_VERSION"

# --- Environnement Python, hors dépôt, reconstruit sans toucher au reste ---
[ -x "$VENV_DIR/bin/python" ] || "$PYTHON_BIN" -m venv "$VENV_DIR"
VENV_PY="$VENV_DIR/bin/python"
"$VENV_PY" -m pip install --quiet --upgrade pip
# RDKit pèse environ 150 Mo : la première installation prend quelques minutes.
"$VENV_PY" -m pip install --requirement "$APP_DIR/science/requirements.txt"

# --- Contrôles avant de (re)démarrer : chimie en place et base joignable ---
cd "$APP_DIR/science"
"$VENV_PY" - <<'PY'
import psycopg
import rdkit
from ethnovigil_science.db import connect

print(f'RDKit {rdkit.__version__} | psycopg {psycopg.__version__}')
with connect() as connection:
    schema = connection.execute("select to_regclass('insilico_analyses') is not null").fetchone()[0]
if not schema:
    raise SystemExit("ERREUR: la table insilico_analyses est absente. Applique les migrations (npm run db:migrate).")
print('Base joignable, schéma in silico présent.')
PY

# --- PM2 ---
SCIENCE_PYTHON="$VENV_PY" APP_CWD="$APP_DIR" \
  "$PM2_BIN" startOrReload "$APP_DIR/deploy/pm2/ecosystem.config.cjs" --only "$PM2_APP_NAME" --update-env
"$PM2_BIN" save

# --- Contrôle : le worker doit rester en vie (il boucle en attendant les jobs) ---
sleep 8
WORKER_PID="$("$PM2_BIN" pid "$PM2_APP_NAME" 2>/dev/null | tr -d '[:space:]')"
if [ -n "$WORKER_PID" ] && [ "$WORKER_PID" != '0' ] && kill -0 "$WORKER_PID" 2>/dev/null; then
  echo "✅ Programme de calcul en ligne (PID $WORKER_PID)"
  exit 0
fi
echo "❌ Le worker ne tient pas. Dernières lignes du journal :"
"$PM2_BIN" logs "$PM2_APP_NAME" --lines 40 --nostream || true
exit 1
