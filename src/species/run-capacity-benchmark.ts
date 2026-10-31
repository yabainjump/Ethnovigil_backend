import 'reflect-metadata';
import { performance } from 'node:perf_hooks';

async function main() {
  try { process.loadEnvFile(); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const source = (await import('../database/data-source.js')).default;
  await source.initialize();
  try {
    await source.query(`CREATE TEMP TABLE catalog_capacity_probe (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scientific_name varchar(240) NOT NULL,
      genus varchar(120) NOT NULL, family varchar(160) NOT NULL, validation_status varchar(24) NOT NULL
    ) ON COMMIT PRESERVE ROWS`);
    await source.query('CREATE INDEX capacity_name_idx ON catalog_capacity_probe(lower(scientific_name))');
    const report: Array<Record<string, number>> = [];
    for (const rows of [100, 1_000, 10_000]) {
      await source.query('TRUNCATE catalog_capacity_probe');
      const before = process.memoryUsage().heapUsed;
      const insertStarted = performance.now();
      await source.query(`INSERT INTO catalog_capacity_probe(scientific_name,genus,family,validation_status)
        SELECT 'Capacity taxon '||n,'Capacity','Testaceae','validated' FROM generate_series(1,$1::int) n`, [rows]);
      const insertMs = performance.now() - insertStarted;
      await source.query('ANALYZE catalog_capacity_probe');
      const searchStarted = performance.now();
      await source.query(`SELECT id,scientific_name FROM catalog_capacity_probe
        WHERE lower(scientific_name) LIKE '%taxon 9%' ORDER BY scientific_name LIMIT 30 OFFSET 0`);
      const searchMs = performance.now() - searchStarted;
      const pageStarted = performance.now();
      await source.query('SELECT id,scientific_name FROM catalog_capacity_probe ORDER BY scientific_name LIMIT 30 OFFSET $1', [Math.max(0, rows - 30)]);
      const pageMs = performance.now() - pageStarted;
      const size = await source.query<Array<{ bytes: string }>>(`SELECT pg_total_relation_size('pg_temp.catalog_capacity_probe')::text bytes`);
      report.push({ rows, insertMs: round(insertMs), searchMs: round(searchMs), lastPageMs: round(pageMs), bytes: Number(size[0].bytes), heapDeltaBytes: Math.max(0, process.memoryUsage().heapUsed - before) });
    }
    console.log(JSON.stringify({ isolatedTemporaryTable: true, measuredAt: new Date().toISOString(), report }));
  } finally { await source.destroy(); }
}

function round(value: number) { return Math.round(value * 100) / 100; }
void main().catch((error) => { console.error(error instanceof Error ? error.message : 'Capacity benchmark failed'); process.exitCode = 1; });
