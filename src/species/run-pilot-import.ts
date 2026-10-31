import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { ScientificImportService } from './scientific-import.service.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ScientificCatalogRepository } from './scientific-catalog.repository.js';
const names = [
  'Prunus africana',
  'Garcinia kola',
  'Alstonia boonei',
  'Voacanga africana',
  'Rauvolfia vomitoria',
  'Azadirachta indica',
  'Moringa oleifera',
  'Annona muricata',
  'Carica papaya',
  'Ocimum gratissimum',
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
    const result = await app.get(ScientificImportService).start(
      { names, source: 'federated', mergeStrategy: 'review', confirmLicenses: true, idempotencyKey: 'j4.1-pilot-v1' }, rows[0],
    );
    const repo = app.get(ScientificCatalogRepository);
    let job = await repo.getImport(result.importId);
    const deadline = Date.now() + 10 * 60_000;
    while (job && ['queued', 'running'].includes(job.status) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      job = await repo.getImport(result.importId);
    }
    if (!job || ['queued', 'running'].includes(job.status)) throw new Error('Pilot import timed out');
    console.log(JSON.stringify({ ...result, status: job.status, processed: job.processed_count, errors: job.error_count }));
  } finally {
    await app.close();
  }
}
void main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Pilot import failed');
  process.exitCode = 1;
});
