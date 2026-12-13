#!/usr/bin/env bash
#
# Pose la sauvegarde quotidienne de la base EthnoVigil sur le serveur.
#
#   cd ~ && bash ./install-backup-cron.sh
#
# Le script ne fait rien d'irréversible : il copie `backup-ethnovigil-db.sh` dans `~`, crée le dossier de
# journaux, lance une première sauvegarde pour la voir réussir, puis ajoute une ligne à la crontab du compte
# sans toucher aux lignes existantes. Relancé, il constate que tout est en place et s'arrête.
#
# Variables utiles :
#   APP_DIR        dépôt backend sur le serveur (défaut ~/apps/ethnovigil_backend)
#   CRON_HOUR      heure de la sauvegarde (défaut 3) ; CRON_MINUTE (défaut 17)
#   SKIP_FIRST_RUN=1   n'exécute pas la première sauvegarde (à éviter : elle sert de preuve)

set -euo pipefail
umask 077

APP_DIR="${APP_DIR:-$HOME/apps/ethnovigil_backend}"
LOG_DIR="${LOG_DIR:-$HOME/apps/ethnovigil-data/logs}"
LOG_FILE="$LOG_DIR/backup.log"
SCRIPT_NAME="backup-ethnovigil-db.sh"
TARGET="$HOME/$SCRIPT_NAME"
CRON_MINUTE="${CRON_MINUTE:-17}"
CRON_HOUR="${CRON_HOUR:-3}"
CRON_LINE="$CRON_MINUTE $CRON_HOUR * * * /bin/bash \$HOME/$SCRIPT_NAME >> \$HOME/apps/ethnovigil-data/logs/backup.log 2>&1"

log() { printf '%s %s\n' "$(date '+%F %T')" "$*"; }
fail() { log "ERREUR : $*"; exit 1; }

# 1. Le script de sauvegarde, posé dans ~ et exécutable.
if [ -f "$APP_DIR/deploy/$SCRIPT_NAME" ]; then
  cp "$APP_DIR/deploy/$SCRIPT_NAME" "$TARGET"
  log "Script de sauvegarde copié depuis $APP_DIR/deploy."
elif [ -f "$TARGET" ]; then
  log "Dépôt introuvable dans $APP_DIR : on garde le $SCRIPT_NAME déjà posé dans ~."
else
  fail "Ni $APP_DIR/deploy/$SCRIPT_NAME ni $TARGET. Récupère d'abord le dépôt backend."
fi
chmod 700 "$TARGET"

# 2. Le dossier de journaux, que cron ne créera pas tout seul.
mkdir -p "$LOG_DIR"
[ -f "$LOG_FILE" ] || : > "$LOG_FILE"
chmod 600 "$LOG_FILE"

# 3. Une première sauvegarde, pour ne pas découvrir une erreur dans trois semaines.
if [ "${SKIP_FIRST_RUN:-0}" = "1" ]; then
  log "Première sauvegarde ignorée à la demande (SKIP_FIRST_RUN=1)."
else
  log "Première sauvegarde en cours…"
  if bash "$TARGET" >> "$LOG_FILE" 2>&1; then
    log "Première sauvegarde réussie. Journal : $LOG_FILE"
  else
    log "La première sauvegarde a échoué. Vingt dernières lignes du journal :"
    tail -n 20 "$LOG_FILE" || true
    fail "Aucune ligne n'a été ajoutée à la crontab : corrige d'abord la cause."
  fi
fi

# 4. La ligne de crontab, ajoutée aux lignes existantes, jamais à leur place.
CURRENT=""
CRON_ERR="$(mktemp)"
trap 'rm -f "$CRON_ERR"' EXIT
if CURRENT="$(crontab -l 2>"$CRON_ERR")"; then
  :
elif grep -qi 'no crontab' "$CRON_ERR"; then
  CURRENT=""
  log "Aucune crontab pour ce compte : elle va être créée."
else
  log "Lecture de la crontab impossible :"
  cat "$CRON_ERR" >&2
  fail "Rien n'a été modifié. Ajoute la ligne à la main avec 'crontab -e' :
  $CRON_LINE"
fi

if printf '%s\n' "$CURRENT" | grep -qF "$SCRIPT_NAME"; then
  log "La crontab appelle déjà $SCRIPT_NAME : rien à ajouter."
  printf '%s\n' "$CURRENT" | grep -nF "$SCRIPT_NAME"
else
  BEFORE="$HOME/crontab-avant-sauvegarde-$(date +%F-%H%M%S).txt"
  printf '%s\n' "$CURRENT" > "$BEFORE"
  chmod 600 "$BEFORE"
  log "Crontab actuelle recopiée dans $BEFORE (pour revenir en arrière)."
  {
    if [ -n "$CURRENT" ]; then printf '%s\n' "$CURRENT"; fi
    printf '# Sauvegarde quotidienne de la base EthnoVigil (docs/deployment.md)\n'
    printf '%s\n' "$CRON_LINE"
  } | crontab -
  log "Ligne ajoutée à la crontab :"
  printf '  %s\n' "$CRON_LINE"
fi

log "En place. Demain, vérifie : tail -n 20 $LOG_FILE ; ls -lh \$HOME/backups/ethnovigil/daily/"
