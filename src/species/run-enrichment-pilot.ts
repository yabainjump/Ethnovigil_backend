import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ScientificEnrichmentRepository } from './scientific-enrichment.repository.js';
import { ScientificEnrichmentService } from './scientific-enrichment.service.js';

// Pilote J4.2 : collecte des propositions pour dix taxons existants. Aucune décision n’est prise ici.
const preferredNames = [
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
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const db = app.get(DataSource);
    const admins = await db.query<Array<AuthenticatedUser>>(
      `SELECT id,email,phone_e164 AS "phoneE164",display_name AS "displayName",role FROM users WHERE active=true AND role='admin' ORDER BY created_at LIMIT 1`,
    );
    if (!admins[0]) throw new Error('An active administrator is required');
    const species = await db.query<Array<{ id: string; scientific_name: string }>>(
      `SELECT id,scientific_name FROM botanical_species
       WHERE lower(scientific_name)=ANY($1::text[])
       ORDER BY scientific_name LIMIT 10`,
      [preferredNames.map((name) => name.toLowerCase())],
    );
    if (!species.length) throw new Error('No pilot species found in the catalogue');
    const service = app.get(ScientificEnrichmentService);
    const started = await service.start(
      { speciesIds: species.map((row) => row.id), idempotencyKey: 'j4.2-enrichment-pilot-v1' },
      admins[0],
    );
    const repo = app.get(ScientificEnrichmentRepository);
    let job = await repo.getJob(started.id);
    const deadline = Date.now() + 15 * 60_000;
    while (job && ['queued', 'running'].includes(job.status) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      job = await repo.getJob(started.id);
    }
    if (!job || ['queued', 'running'].includes(job.status)) throw new Error('Enrichment pilot timed out');
    const byStatus = await db.query<Array<{ status: string; count: number }>>(
      'SELECT status,count(*)::int AS count FROM scientific_enrichment_results WHERE job_id=$1 GROUP BY status ORDER BY status',
      [started.id],
    );
    console.log(
      JSON.stringify({
        jobId: started.id,
        reused: started.reused,
        status: job.status,
        species: species.map((row) => row.scientific_name),
        providers: started.providers,
        processed: job.processed_count,
        errors: job.error_count,
        results: byStatus,
      }),
    );
  } finally {
    await app.close();
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Enrichment pilot failed');
  process.exitCode = 1;
});
