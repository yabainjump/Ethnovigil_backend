import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { ScientificImportService } from './scientific-import.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
const names = [
  'Prunus africana',
  'Garcinia kola',
  'Alstonia boonei',
  'Voacanga africana',
  'Rauvolfia vomitoria',
];
async function main() {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const { AppModule } = await import('../app.module.js');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  try {
    const db = app.get(DataSource);
    const rows = await db.query<Array<AuthenticatedUser>>(
      `SELECT id,email,phone_e164 AS "phoneE164",display_name AS "displayName",role FROM users WHERE active=true AND role='admin' ORDER BY created_at LIMIT 1`,
    );
    if (!rows[0]) throw new Error('An active administrator is required');
    const result = await app.get(ScientificImportService).start(names, rows[0]);
    console.log(JSON.stringify(result));
  } finally {
    await app.close();
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Pilot import failed');
  process.exitCode = 1;
});
