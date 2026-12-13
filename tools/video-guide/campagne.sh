#!/usr/bin/env bash
# Tourne les trois rôles dans une langue, dans l'ordre où les données apparaissent :
# l'enquêteur remplit et envoie, le réviseur relit ce qui vient d'arriver, l'administrateur
# regarde la plateforme ainsi peuplée.
#
#   EVG_PASSWORD='…' bash campagne.sh fr
#
set -euo pipefail
LANGUE="${1:-fr}"
cd "$(dirname "$0")"

if [ -z "${EVG_PASSWORD:-}" ]; then
  echo "EVG_PASSWORD manquant." >&2
  exit 1
fi

echo "— remise à zéro du terrain"
node seed-demo.mjs --reset-field

echo "— enquêteur (${LANGUE})"
node record.mjs --role collector --lang "$LANGUE"

echo "— manifestations de démonstration"
node seed-demo.mjs

echo "— réviseur (${LANGUE})"
node record.mjs --role reviewer --lang "$LANGUE"

echo "— administrateur (${LANGUE})"
node record.mjs --role admin --lang "$LANGUE"

echo "— terminé (${LANGUE})"
