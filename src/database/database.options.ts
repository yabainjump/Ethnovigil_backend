import type { DataSourceOptions } from 'typeorm';
import { DATABASE_ENTITIES } from './entities.js';
import { InitialSchema1761540000000 } from './migrations/1761540000000-initial-schema.js';
import { OfflineSync1761543600000 } from './migrations/1761543600000-offline-sync.js';
import { IdentityProfiles1761811200000 } from './migrations/1761811200000-identity-profiles.js';

export function databaseOptions(url: string, ssl: boolean): DataSourceOptions {
  return {
    type: 'postgres', url, ssl: ssl ? { rejectUnauthorized: true } : false,
    entities: DATABASE_ENTITIES, migrations: [InitialSchema1761540000000, OfflineSync1761543600000, IdentityProfiles1761811200000],
    synchronize: false, migrationsRun: false, logging: false,
  };
}
