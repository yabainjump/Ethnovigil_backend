// Processus de production EthnoVigil sous PM2 (ADR-0028) : l'API NestJS et le programme de calcul Python.
//
// Les deux processus sont lancés par `deploy/deploy-ethnovigil-backend.sh` et `deploy/deploy-ethnovigil-science.sh`,
// qui fournissent APP_CWD, NODE_INTERPRETER et SCIENCE_PYTHON.
// Aucune valeur sensible ne vit ici : elles viennent du `.env` de production, qui reste sur le serveur.
const fs = require('node:fs');
const path = require('node:path');

const APP_CWD = process.env.APP_CWD || process.cwd();
const HOME = process.env.HOME || '';
// Journaux hors du dépôt, avec les autres données : le dépôt ne contient que du code et le .env.
const LOG_DIR = path.join(HOME, 'apps', 'ethnovigil-data', 'logs');

// Même lecture que `ethnovigil_science.config` : lignes `CLE=valeur`, commentaires et lignes vides ignorés.
function dotenv(file) {
  const values = {};
  let text = '';
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return values;
  }
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    const separator = trimmed.indexOf('=');
    if (!trimmed || trimmed.startsWith('#') || separator < 1) continue;
    values[trimmed.slice(0, separator).trim()] = trimmed
      .slice(separator + 1)
      .trim()
      .replace(/^["']|["']$/g, '');
  }
  return values;
}

// Le worker Python lit `DATABASE_URL` dans l'environnement ou, à défaut, dans le `.env` du dépôt. On le lui passe
// explicitement : le câblage reste visible ici, et il ne dépend pas de l'emplacement du code.
const settings = dotenv(path.join(APP_CWD, '.env'));
const scienceEnv = { PYTHONUNBUFFERED: '1' };
for (const key of ['DATABASE_URL', 'MEDIA_STORAGE_PATH']) {
  if (settings[key]) scienceEnv[key] = settings[key];
}

const shared = {
  exec_mode: 'fork',
  instances: 1,
  autorestart: true,
  merge_logs: true,
  log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
  exp_backoff_restart_delay: 200,
  min_uptime: '30s',
};

// PostgreSQL 18 installé dans le compte par `deploy/setup-ethnovigil-postgres.sh` : le PostgreSQL du système (10)
// est trop ancien pour les migrations et n'est pas modifiable sans root (ADR-0028).
const PG_HOME = process.env.PG_HOME || path.join(HOME, 'apps', 'ethnovigil-postgres');
const PG_DATA = process.env.PG_DATA || path.join(HOME, 'apps', 'ethnovigil-data', 'postgres');

module.exports = {
  apps: [
    {
      ...shared,
      name: 'ethnovigil-postgres',
      script: path.join(PG_HOME, 'bin', 'postgres'),
      args: ['-D', PG_DATA],
      interpreter: 'none',
      cwd: PG_DATA,
      // PM2 arrête par SIGINT : pour PostgreSQL, c'est l'arrêt rapide et propre (transactions annulées, données
      // écrites). Un SIGKILL forcerait une récupération au redémarrage : on lui laisse donc une minute.
      kill_timeout: 60_000,
      min_uptime: '10s',
      max_memory_restart: process.env.PM2_POSTGRES_MAX_MEMORY || '1G',
      out_file: path.join(LOG_DIR, 'postgres-out.log'),
      error_file: path.join(LOG_DIR, 'postgres-error.log'),
    },
    {
      ...shared,
      name: 'ethnovigil-api',
      script: 'dist/main.js',
      // Chemin absolu du Node 22 voulu. Sans lui, PM2 prend le Node qui a lancé son démon, partagé avec
      // les autres applications du compte (Tinguilin tourne sur Node 20).
      interpreter: process.env.NODE_INTERPRETER || 'node',
      cwd: APP_CWD,
      listen_timeout: 15_000,
      // `enableShutdownHooks()` ferme Fastify et TypeORM : on lui laisse le temps de finir les requêtes en cours.
      kill_timeout: 10_000,
      max_memory_restart: process.env.PM2_API_MAX_MEMORY || '512M',
      out_file: path.join(LOG_DIR, 'api-out.log'),
      error_file: path.join(LOG_DIR, 'api-error.log'),
      // Le reste de la configuration est lu par `dist/main.js` lui-même (`process.loadEnvFile()` sur `cwd`).
      env: { NODE_ENV: 'production' },
    },
    {
      ...shared,
      name: 'ethnovigil-science',
      script: process.env.SCIENCE_PYTHON || path.join(HOME, 'apps', 'ethnovigil-science-venv', 'bin', 'python'),
      args: ['-m', 'ethnovigil_science.worker'],
      interpreter: 'none',
      cwd: path.join(APP_CWD, 'science'),
      // Sur SIGTERM, le worker annule sa transaction et rend le job à la file. Une analyse phytochimique peut
      // demander plusieurs secondes : un arrêt trop bref la ferait repasser par la reprise des jobs perdus.
      kill_timeout: 30_000,
      max_memory_restart: process.env.PM2_SCIENCE_MAX_MEMORY || '2G',
      out_file: path.join(LOG_DIR, 'science-out.log'),
      error_file: path.join(LOG_DIR, 'science-error.log'),
      env: scienceEnv,
    },
  ],
};
