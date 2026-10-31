export interface AppEnvironment {
  host: string;
  port: number;
  nodeEnv: 'development' | 'test' | 'production';
  corsOrigins: string[];
  databaseUrl: string;
  databaseSsl: boolean;
  jwtSecret: string;
  jwtExpiresInSeconds: number;
  mediaStoragePath: string;
  gbifUsername?: string;
  gbifPassword?: string;
  ncbiApiKey?: string;
  inaturalistAccessToken?: string;
}

const allowedEnvironments = new Set(['development', 'test', 'production']);

export function validateEnvironment(source: Record<string, unknown>): Record<string, unknown> {
  const host = String(source['HOST'] ?? '127.0.0.1').trim();
  const port = Number(source['PORT'] ?? 3000);
  const nodeEnv = String(source['NODE_ENV'] ?? 'development');
  const corsOrigins = parseCorsOrigins(String(source['CORS_ORIGINS'] ?? 'http://localhost:8100,http://localhost:4200,https://localhost'));
  const databaseUrl = String(source['DATABASE_URL'] ?? '').trim();
  const databaseSsl = parseBoolean(source['DATABASE_SSL'] ?? false, 'DATABASE_SSL');
  const jwtSecret = String(source['JWT_SECRET'] ?? '');
  const jwtExpiresInSeconds = Number(source['JWT_EXPIRES_IN_SECONDS'] ?? 900);
  const mediaStoragePath = String(source['MEDIA_STORAGE_PATH'] ?? '.local/media').trim();
  if (!host || /[\s/]/.test(host)) {
    throw new Error('HOST must be a hostname or IP address without a protocol or path');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  if (!allowedEnvironments.has(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production');
  }
  if (!databaseUrl || !['postgres:', 'postgresql:'].includes(parseUrl(databaseUrl, 'DATABASE_URL').protocol)) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL');
  }
  if (jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
  if (!Number.isInteger(jwtExpiresInSeconds) || jwtExpiresInSeconds < 60 || jwtExpiresInSeconds > 86_400) {
    throw new Error('JWT_EXPIRES_IN_SECONDS must be between 60 and 86400');
  }
  if (!mediaStoragePath || mediaStoragePath.includes('\0')) throw new Error('MEDIA_STORAGE_PATH must be a valid non-empty path');
  return { ...source, HOST: host, PORT: port, NODE_ENV: nodeEnv, CORS_ORIGINS: corsOrigins,
    DATABASE_URL: databaseUrl, DATABASE_SSL: databaseSsl, JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN_SECONDS: jwtExpiresInSeconds, MEDIA_STORAGE_PATH: mediaStoragePath };
}

export function appEnvironment(): AppEnvironment {
  const validated = validateEnvironment(process.env);
  return {
    host: String(validated['HOST']),
    port: Number(validated['PORT']),
    nodeEnv: String(validated['NODE_ENV']) as AppEnvironment['nodeEnv'],
    corsOrigins: validated['CORS_ORIGINS'] as string[],
    databaseUrl: String(validated['DATABASE_URL']),
    databaseSsl: Boolean(validated['DATABASE_SSL']),
    jwtSecret: String(validated['JWT_SECRET']),
    jwtExpiresInSeconds: Number(validated['JWT_EXPIRES_IN_SECONDS']),
    mediaStoragePath: String(validated['MEDIA_STORAGE_PATH']),
    gbifUsername: optionalSecret(validated['GBIF_USERNAME']),
    gbifPassword: optionalSecret(validated['GBIF_PASSWORD']),
    ncbiApiKey: optionalSecret(validated['NCBI_API_KEY']),
    inaturalistAccessToken: optionalSecret(validated['INATURALIST_ACCESS_TOKEN']),
  };
}

function optionalSecret(value: unknown): string | undefined {
  const normalized = String(value ?? '').trim();
  return normalized || undefined;
}

function parseUrl(value: string, name: string): URL {
  try { return new URL(value); } catch { throw new Error(`${name} must be a valid URL`); }
}

function parseBoolean(value: unknown, name: string): boolean {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new Error(`${name} must be true or false`);
}

function parseCorsOrigins(value: string): string[] {
  const origins = value.split(',').map((origin) => origin.trim()).filter(Boolean);
  if (origins.length === 0) throw new Error('CORS_ORIGINS must contain at least one origin');
  for (const origin of origins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new Error(`Invalid CORS origin: ${origin}`);
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || origin === '*') {
      throw new Error(`Invalid CORS origin: ${origin}`);
    }
  }
  return [...new Set(origins)];
}
