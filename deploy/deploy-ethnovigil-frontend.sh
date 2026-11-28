#!/usr/bin/env bash
# Déploiement FRONT EthnoVigil (Angular/Ionic, statique), façon Tinguilin (ADR-0028).
# Script à copier dans ~ puis à lancer depuis ~ :
#
#   cd ~
#   APP_DIR="$HOME/apps/ethnovigil_frontend" \
#   WEB_DIR="$HOME/public_html/ethnovigil.yaba-in.com" \
#   NPM_BIN="$HOME/.nvm/versions/node/v22.X.Y/bin/npm" \
#   bash ./deploy-ethnovigil-frontend.sh
#
# API_URL vaut par défaut https://api.ethnovigil.yaba-in.com/api ; à passer aussi si le domaine diffère.
#
# Le build est statique : Apache sert `www/`. L'adresse de l'API est inscrite dans le build, donc
# `src/environments/environment.prod.ts` est réécrit à chaque déploiement depuis API_URL. Ce n'est pas une
# modification du code : le fichier versionné garde la valeur par défaut, et `git reset --hard` la restaure.
#
# Variables utiles : APP_DIR, WEB_DIR, API_URL, REPO_URL, BRANCH, NPM_BIN.
set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/apps/ethnovigil_frontend}"
WEB_DIR="${WEB_DIR:-$HOME/public_html/ethnovigil.yaba-in.com}"
API_URL="${API_URL:-https://api.ethnovigil.yaba-in.com/api}"
REPO_URL="${REPO_URL:-https://github.com/yabainjump/Ethnovigil_frontend.git}"
BRANCH="${BRANCH:-main}"
NPM_BIN="${NPM_BIN:-npm}"
BUILD_DIR='www'

# --- Garde-fous ---
case "$WEB_DIR" in
  '' | "$HOME/public_html" | "$HOME/public_html/")
    echo "ERREUR: WEB_DIR doit être le dossier dédié du sous-domaine, pas le public_html partagé."
    echo "        cPanel → Domains → colonne Document Root donne le bon chemin."
    exit 1 ;;
esac
case "$APP_DIR/" in
  "$WEB_DIR"/*) echo "ERREUR: APP_DIR ($APP_DIR) est dans WEB_DIR : le code source serait publié. Mets-le dans \$HOME/apps."; exit 1 ;;
esac
case "$API_URL" in
  https://*) ;;
  *) echo "ERREUR: API_URL doit commencer par https:// (reçu « $API_URL »)."; exit 1 ;;
esac
case "$API_URL" in
  */) echo "ERREUR: API_URL ne doit pas finir par une barre oblique."; exit 1 ;;
esac
API_ORIGIN="$(printf '%s' "$API_URL" | sed -E 's#^(https://[^/]+).*#\1#')"

# --- Node ---
if [ "$NPM_BIN" = 'npm' ]; then
  command -v npm >/dev/null 2>&1 || { echo "ERREUR: npm introuvable. Donne son chemin complet via NPM_BIN."; exit 1; }
  NODE_BIN="$(dirname "$(command -v npm)")"
else
  [ -x "$NPM_BIN" ] || { echo "ERREUR: NPM_BIN ($NPM_BIN) n'est pas exécutable."; exit 1; }
  NODE_BIN="$(dirname "$NPM_BIN")"
fi
export PATH="$NODE_BIN:$PATH"
# Le build Angular est le poste le plus gourmand du déploiement.
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}"

NODE_VERSION="$(node -p 'process.versions.node')"
if [ "${NODE_VERSION%%.*}" -lt 22 ]; then
  echo "ERREUR: Node 22.12 ou plus est requis (trouvé $NODE_VERSION)."
  exit 1
fi

echo "==> Web | dépôt=$APP_DIR | docroot=$WEB_DIR | api=$API_URL"

# --- Récupération du code, hors docroot ---
if [ ! -d "$APP_DIR/.git" ]; then
  mkdir -p "$APP_DIR"
  git -C "$APP_DIR" init -q
  git -C "$APP_DIR" remote add origin "$REPO_URL" 2>/dev/null \
    || git -C "$APP_DIR" remote set-url origin "$REPO_URL"
fi
cd "$APP_DIR"
git fetch --prune origin "$BRANCH"
# Pas de `git clean` : il effacerait tout fichier non suivi posé dans le dépôt. `git reset --hard` suffit, et le
# build Angular vide lui-même son dossier de sortie.
git reset --hard "origin/$BRANCH"

# --- Adresse de l'API inscrite dans le build ---
cat > src/environments/environment.prod.ts <<ENVIRONMENT
// Réécrit à chaque déploiement par deploy-ethnovigil-frontend.sh depuis API_URL (ADR-0028).
export const environment = {
  production: true,
  apiUrl: '$API_URL',
};
ENVIRONMENT

# --- Construction ---
"$NPM_BIN" ci --no-audit --no-fund
"$NPM_BIN" run build
[ -f "$BUILD_DIR/index.html" ] || { echo "ERREUR: build absent ($BUILD_DIR/index.html)."; exit 1; }
[ -f "$BUILD_DIR/assets/rdkit/RDKit_minimal.wasm" ] || {
  echo "ERREUR: RDKit_minimal.wasm absent du build : les structures ne s'afficheraient pas."
  exit 1
}

# --- .htaccess : routage de l'application, en-têtes de sécurité, cache ---
cat > "$BUILD_DIR/.htaccess" <<HTACCESS
DirectoryIndex index.html
Options -Indexes -MultiViews

# RDKit.js est compilé par le navigateur : le type doit être exact, sinon la compilation en flux échoue.
AddType application/wasm .wasm

# Le docroot est sous public_html : le .htaccess du site principal s'applique aussi ici, et il y interdit toute mise
# en cache (no-store, Expires 0). On annule cet héritage pour poser notre propre politique de cache.
<IfModule mod_expires.c>
  ExpiresActive Off
</IfModule>

<IfModule mod_headers.c>
  Header unset Cache-Control
  Header unset Pragma
  Header unset Expires
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "DENY"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set Permissions-Policy "camera=(self), microphone=(), geolocation=(self), payment=()"
  Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
  # 'wasm-unsafe-eval' : RDKit.js dessine les structures hors ligne. Les SVG produits sont servis en data:
  # dans une balise <img>, donc isolés du document. Aucune autre origine n'est jointe que celle de l'API.
  # Les photographies de référence des fiches sont affichées depuis Wikimedia Commons, seule source d'images du
  # catalogue : ses deux serveurs d'images sont autorisés, et eux seuls.
  Header always set Content-Security-Policy "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://upload.wikimedia.org https://thumb.wikimedia.org; font-src 'self' data:; connect-src 'self' $API_ORIGIN; worker-src 'self' blob:; manifest-src 'self'"
  # Les noms des fichiers construits portent une empreinte : ils ne changent jamais sous le même nom.
  <FilesMatch "\.(js|css|woff2?|wasm|png|svg|ico)\$">
    Header always set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  # index.html porte la liste de ces fichiers : il doit être revalidé à chaque visite.
  <FilesMatch "^index\.html\$">
    Header always set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  RewriteRule ^index\.html\$ - [L]
  # Routage Angular : une adresse profonde rechargée doit rendre l'application, pas un 404.
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>
HTACCESS

# --- Publication ---
# Le docroot devient l'exact reflet du build : tout autre fichier y est supprimé, sauf .well-known (certificats).
# C'est sans risque, car l'application n'y écrit jamais rien : les fichiers déposés partent dans MEDIA_STORAGE_PATH,
# hors racine web. Ne jamais ranger de fichier à la main dans ce dossier.
mkdir -p "$WEB_DIR"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete --exclude '.well-known' "$BUILD_DIR"/ "$WEB_DIR"/
else
  find "$WEB_DIR" -mindepth 1 -maxdepth 1 ! -name '.well-known' -exec rm -rf {} +
  cp -a "$BUILD_DIR"/. "$WEB_DIR"/
fi

echo "✅ Application web publiée dans $WEB_DIR (API : $API_URL)"
