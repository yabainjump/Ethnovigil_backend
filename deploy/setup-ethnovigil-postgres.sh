#!/usr/bin/env bash
# PostgreSQL 18 d'EthnoVigil dans le compte cPanel, sans root, sous PM2 (ADR-0028).
# Le PostgreSQL du système (10) reste celui de cPanel et n'est pas touché. À lancer depuis ~ :
#
#   cd ~
#   APP_DIR="$HOME/apps/ethnovigil_backend" \
#   NPM_BIN="$HOME/.nvm/versions/node/v22.X.Y/bin/npm" \
#   PM2_BIN="$HOME/.nvm/versions/node/v20.20.2/bin/pm2" \
#   bash ./setup-ethnovigil-postgres.sh
#
# Rejouable sans risque : ce qui existe déjà est gardé (binaires, données, rôle, base). La première fois, il
# affiche une seule fois la ligne DATABASE_URL à recopier dans le .env du backend.
#
# Autres variables : PG_PORT (5433), PG_VERSION (18), PG_HOME, PG_DATA, PG_RUN, DB_NAME, DB_USER,
#                    RESET_APP_PASSWORD=1 (nouveau mot de passe pour l'application, réaffiché).
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/ethnovigil_backend}"
NPM_BIN="${NPM_BIN:-npm}"
PG_VERSION="${PG_VERSION:-18}"
PG_PORT="${PG_PORT:-5433}"
TOOLS_DIR="${TOOLS_DIR:-$HOME/apps/ethnovigil-tools}"
PG_HOME="${PG_HOME:-$HOME/apps/ethnovigil-postgres}"
PG_DATA="${PG_DATA:-$HOME/apps/ethnovigil-data/postgres}"
PG_RUN="${PG_RUN:-$HOME/apps/ethnovigil-data/postgres-run}"
DB_NAME="${DB_NAME:-ethnovigil}"
DB_USER="${DB_USER:-ethnovigil}"
PM2_APP_NAME='ethnovigil-postgres'

# --- Garde-fous : rien sous public_html, identifiants SQL simples ---
for dir in "$TOOLS_DIR" "$PG_HOME" "$PG_DATA" "$PG_RUN"; do
  case "$dir/" in
    "$HOME/public_html"/*) echo "ERREUR: $dir est sous public_html : la base deviendrait publique."; exit 1 ;;
    /*) ;;
    *) echo "ERREUR: $dir doit être un chemin absolu."; exit 1 ;;
  esac
done
for name in "$DB_NAME" "$DB_USER"; do
  [[ "$name" =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || { echo "ERREUR: nom SQL invalide : $name"; exit 1; }
done
[[ "$PG_PORT" =~ ^[0-9]+$ ]] || { echo "ERREUR: PG_PORT doit être un nombre."; exit 1; }
[ -f "$APP_DIR/deploy/pm2/ecosystem.config.cjs" ] || {
  echo "ERREUR: $APP_DIR/deploy/pm2/ecosystem.config.cjs introuvable. Clone d'abord le dépôt backend."
  exit 1
}

# --- PM2 ---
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

echo "==> POSTGRES $PG_VERSION | binaires=$PG_HOME | données=$PG_DATA | port=127.0.0.1:$PG_PORT"

# --- 1. Binaires : micromamba puis PostgreSQL de conda-forge, dans le compte ---
MICROMAMBA="$TOOLS_DIR/bin/micromamba"
export MAMBA_ROOT_PREFIX="$TOOLS_DIR/mamba"
if [ ! -x "$PG_HOME/bin/postgres" ]; then
  if [ ! -x "$MICROMAMBA" ]; then
    mkdir -p "$TOOLS_DIR/bin"
    curl -fsSL --retry 3 -o "$MICROMAMBA" \
      https://github.com/mamba-org/micromamba-releases/releases/latest/download/micromamba-linux-64
    chmod 755 "$MICROMAMBA"
  fi
  "$MICROMAMBA" create --yes --quiet --prefix "$PG_HOME" --override-channels -c conda-forge "postgresql=$PG_VERSION"
fi
PG_BIN="$PG_HOME/bin"
INSTALLED="$("$PG_BIN/postgres" --version)"
case "$INSTALLED" in
  *" $PG_VERSION."*) echo "==> $INSTALLED" ;;
  *) echo "ERREUR: $INSTALLED installé, $PG_VERSION attendu."; exit 1 ;;
esac

# --- 2. Cluster de données, créé une seule fois ---
mkdir -p "$PG_RUN" "$HOME/apps/ethnovigil-data/logs"
chmod 700 "$PG_RUN" "$HOME/apps/ethnovigil-data/logs"
if [ ! -f "$PG_DATA/PG_VERSION" ]; then
  if ss -ltn 2>/dev/null | grep -qE "[:.]$PG_PORT\b"; then
    echo "ERREUR: le port $PG_PORT est déjà pris. Choisis-en un autre avec PG_PORT=…"
    exit 1
  fi
  mkdir -p "$PG_DATA"
  chmod 700 "$PG_DATA"
  # Le super-utilisateur porte le nom du compte : il ne se connecte que par la socket locale (peer), sans mot de
  # passe et sans réseau. L'application, elle, passe par 127.0.0.1 avec un mot de passe (scram-sha-256).
  "$PG_BIN/initdb" --pgdata="$PG_DATA" --username="$(id -un)" --encoding=UTF8 --locale=C.UTF-8 \
    --auth-local=peer --auth-host=scram-sha-256 >/dev/null
  cat >> "$PG_DATA/postgresql.conf" <<CONF

# --- EthnoVigil (setup-ethnovigil-postgres.sh) ---
listen_addresses = '127.0.0.1'
port = $PG_PORT
unix_socket_directories = '$PG_RUN'
unix_socket_permissions = 0700
max_connections = 40
shared_buffers = 256MB
# Journal sur stderr, recueilli par PM2. Aucune requête n'est journalisée : elles portent des paroles de répondants.
logging_collector = off
log_line_prefix = '%m [%p] '
log_statement = 'none'
log_min_duration_statement = -1
CONF
  echo "==> Cluster créé dans $PG_DATA"
fi

# --- 3. Démarrage sous PM2 (s'il tourne déjà, on ne le redémarre pas : l'API resterait coupée un instant) ---
if "$PG_BIN/pg_isready" --quiet --host="$PG_RUN" --port="$PG_PORT"; then
  echo "==> PostgreSQL déjà en ligne, laissé tel quel"
else
  PG_HOME="$PG_HOME" PG_DATA="$PG_DATA" APP_CWD="$APP_DIR" \
    "$PM2_BIN" startOrReload "$APP_DIR/deploy/pm2/ecosystem.config.cjs" --only "$PM2_APP_NAME" --update-env
fi
for _ in $(seq 1 30); do
  "$PG_BIN/pg_isready" --quiet --host="$PG_RUN" --port="$PG_PORT" && break
  sleep 1
done
"$PG_BIN/pg_isready" --quiet --host="$PG_RUN" --port="$PG_PORT" || {
  echo "❌ PostgreSQL ne répond pas. Logs :"
  "$PM2_BIN" logs "$PM2_APP_NAME" --lines 40 --nostream || true
  exit 1
}
"$PM2_BIN" save

# --- 4. Rôle et base de l'application ---
admin_psql() { "$PG_BIN/psql" --host="$PG_RUN" --port="$PG_PORT" --dbname=postgres --no-psqlrc -v ON_ERROR_STOP=1 -qtA "$@"; }
NEW_PASSWORD=''
if [ -z "$(admin_psql -c "select 1 from pg_roles where rolname = '$DB_USER'")" ]; then
  NEW_PASSWORD="$(openssl rand -hex 24)"
  # Le mot de passe passe par l'entrée standard, jamais par la ligne de commande (visible dans `ps`).
  printf "CREATE ROLE %s LOGIN PASSWORD '%s';\n" "$DB_USER" "$NEW_PASSWORD" | admin_psql
elif [ "${RESET_APP_PASSWORD:-0}" = '1' ]; then
  NEW_PASSWORD="$(openssl rand -hex 24)"
  printf "ALTER ROLE %s PASSWORD '%s';\n" "$DB_USER" "$NEW_PASSWORD" | admin_psql
fi
if [ -z "$(admin_psql -c "select 1 from pg_database where datname = '$DB_NAME'")" ]; then
  admin_psql -c "CREATE DATABASE $DB_NAME OWNER $DB_USER ENCODING 'UTF8' TEMPLATE template0"
  admin_psql -c "REVOKE ALL ON DATABASE $DB_NAME FROM PUBLIC"
fi

echo "✅ POSTGRES OK ($INSTALLED, 127.0.0.1:$PG_PORT, base $DB_NAME)"
echo "   Sauvegardes : le script backend utilise $PG_BIN/pg_dump (même version que le serveur)."
if [ -n "$NEW_PASSWORD" ]; then
  echo
  echo "   Ligne à mettre dans $APP_DIR/.env (affichée une seule fois) :"
  echo
  echo "   DATABASE_URL=postgresql://$DB_USER:$NEW_PASSWORD@127.0.0.1:$PG_PORT/$DB_NAME"
  echo
fi
