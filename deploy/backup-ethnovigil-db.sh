#!/usr/bin/env bash
# Sauvegarde quotidienne de la base EthnoVigil, avec rotation (docs/deployment.md, « Entretien de PostgreSQL »).
# Prévue pour cron, chaque nuit ; se lance aussi à la main depuis ~ :
#
#   cd ~ && bash ./backup-ethnovigil-db.sh
#
# Connexion par la socket locale du PostgreSQL installé dans le compte (setup-ethnovigil-postgres.sh), en
# authentification « peer » : aucun mot de passe n'est lu, ni passé sur la ligne de commande.
#
# Garde les KEEP_DAILY dernières sauvegardes quotidiennes (14 par défaut) et, en plus, la première sauvegarde
# réussie de chaque mois pendant KEEP_MONTHLY mois (6). La rotation ne supprime que dans daily/ et monthly/, et
# seulement après une sauvegarde vérifiée : celles prises avant les migrations par deploy-ethnovigil-backend.sh
# ne sont jamais touchées.
#
# Autres variables : BACKUP_DIR, PG_HOME, PG_RUN, PG_PORT, DB_NAME.
set -euo pipefail
umask 077

BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/ethnovigil}"
PG_HOME="${PG_HOME:-$HOME/apps/ethnovigil-postgres}"
PG_RUN="${PG_RUN:-$HOME/apps/ethnovigil-data/postgres-run}"
PG_PORT="${PG_PORT:-5433}"
DB_NAME="${DB_NAME:-ethnovigil}"
KEEP_DAILY="${KEEP_DAILY:-14}"
KEEP_MONTHLY="${KEEP_MONTHLY:-6}"
DAILY_DIR="$BACKUP_DIR/daily"
MONTHLY_DIR="$BACKUP_DIR/monthly"

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }
fail() { log "ERREUR: $*"; exit 1; }

# --- Garde-fous ---
for value in "$KEEP_DAILY" "$KEEP_MONTHLY" "$PG_PORT"; do
  [[ "$value" =~ ^[1-9][0-9]*$ ]] || fail "valeur numérique invalide : $value"
done
[[ "$DB_NAME" =~ ^[a-z_][a-z0-9_]{0,62}$ ]] || fail "nom de base invalide : $DB_NAME"
case "$BACKUP_DIR/" in
  "$HOME/public_html"/*) fail "$BACKUP_DIR est sous public_html : les sauvegardes deviendraient publiques." ;;
  /*) ;;
  *) fail "BACKUP_DIR doit être un chemin absolu." ;;
esac
PG_DUMP="$PG_HOME/bin/pg_dump"
PG_RESTORE="$PG_HOME/bin/pg_restore"
[ -x "$PG_DUMP" ] && [ -x "$PG_RESTORE" ] || fail "pg_dump ou pg_restore introuvable dans $PG_HOME/bin."
"$PG_HOME/bin/pg_isready" --quiet --host="$PG_RUN" --port="$PG_PORT" \
  || fail "PostgreSQL ne répond pas (pm2 status ethnovigil-postgres). Aucune sauvegarde supprimée."

mkdir -p "$DAILY_DIR" "$MONTHLY_DIR"
chmod 700 "$BACKUP_DIR" "$DAILY_DIR" "$MONTHLY_DIR"

# Une seule sauvegarde à la fois, si cron et un lancement manuel se croisent.
if command -v flock >/dev/null 2>&1; then
  exec 9>"$BACKUP_DIR/.backup.lock"
  flock -n 9 || { log "Une sauvegarde est déjà en cours : rien à faire."; exit 0; }
fi

# --- Place libre : au moins deux fois la dernière sauvegarde, et 50 Mo au minimum ---
LAST="$(ls -1 "$DAILY_DIR"/ethnovigil-*.dump 2>/dev/null | sort | tail -n 1 || true)"
NEED_KB=51200
if [ -n "$LAST" ]; then
  LAST_KB=$(( $(stat -c %s "$LAST") / 1024 * 2 ))
  [ "$LAST_KB" -gt "$NEED_KB" ] && NEED_KB="$LAST_KB"
fi
FREE_KB="$(df -Pk "$BACKUP_DIR" | awk 'NR == 2 { print $4 }')"
[ "$FREE_KB" -ge "$NEED_KB" ] \
  || fail "place insuffisante dans $BACKUP_DIR (${FREE_KB} Ko libres, ${NEED_KB} Ko demandés). Aucune sauvegarde supprimée."

# --- Sauvegarde dans un fichier temporaire, retenue seulement si elle se relit ---
FINAL="$DAILY_DIR/ethnovigil-$(date +%F-%H%M%S).dump"
TMP="$FINAL.partial"
trap 'rm -f "$TMP"' EXIT
"$PG_DUMP" --host="$PG_RUN" --port="$PG_PORT" --dbname="$DB_NAME" --format=custom --file="$TMP" \
  || fail "pg_dump a échoué. Aucune sauvegarde supprimée."
TABLES="$("$PG_RESTORE" --list "$TMP" | grep -c ' TABLE DATA ' || true)"
[ "$TABLES" -gt 0 ] || fail "sauvegarde illisible ou vide, écartée. Aucune sauvegarde supprimée."
mv "$TMP" "$FINAL"
chmod 600 "$FINAL"
log "Sauvegarde : $FINAL ($(du -h "$FINAL" | cut -f1), $TABLES tables)"

# --- Copie mensuelle : la première sauvegarde réussie du mois (lien physique, sans place en plus) ---
if ! ls "$MONTHLY_DIR"/ethnovigil-"$(date +%Y-%m)"-*.dump >/dev/null 2>&1; then
  ln "$FINAL" "$MONTHLY_DIR/" 2>/dev/null || cp -p "$FINAL" "$MONTHLY_DIR/"
  log "Copie mensuelle : $MONTHLY_DIR/$(basename "$FINAL")"
fi

# --- Rotation : les noms portent la date, le tri alphabétique est donc chronologique ---
prune() {
  ls -1 "$1"/ethnovigil-*.dump 2>/dev/null | sort -r | tail -n +"$(( $2 + 1 ))" | while read -r old; do
    rm -f -- "$old"
    log "Supprimée par rotation : $old"
  done
}
prune "$DAILY_DIR" "$KEEP_DAILY"
prune "$MONTHLY_DIR" "$KEEP_MONTHLY"
log "OK : $(ls -1 "$DAILY_DIR"/ethnovigil-*.dump | wc -l) quotidienne(s), $(ls -1 "$MONTHLY_DIR"/ethnovigil-*.dump | wc -l) mensuelle(s)."
