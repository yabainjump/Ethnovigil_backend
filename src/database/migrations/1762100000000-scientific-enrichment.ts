import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ScientificEnrichment1762100000000 implements MigrationInterface {
  name = 'ScientificEnrichment1762100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE scientific_enrichment_jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        fingerprint char(64) NOT NULL UNIQUE,
        requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        status varchar(24) NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','paused','review_pending','completed','partial','failed','cancelled')),
        species_ids uuid[] NOT NULL,
        providers jsonb NOT NULL DEFAULT '[]'::jsonb,
        total_count integer NOT NULL,
        processed_count integer NOT NULL DEFAULT 0,
        error_count integer NOT NULL DEFAULT 0,
        checkpoint jsonb NOT NULL DEFAULT '{"nextIndex":0}'::jsonb,
        configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        paused_at timestamptz,
        completed_at timestamptz,
        last_error varchar(500)
      );
      CREATE TABLE scientific_enrichment_results (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        job_id uuid NOT NULL REFERENCES scientific_enrichment_jobs(id) ON DELETE CASCADE,
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE RESTRICT,
        status varchar(24) NOT NULL CHECK(status IN ('review_pending','conflict','no_change','accepted','rejected','error')),
        current_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
        proposed_changes jsonb NOT NULL DEFAULT '{}'::jsonb,
        source_summary jsonb NOT NULL DEFAULT '[]'::jsonb,
        unavailable_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
        error_code varchar(80),
        safe_message varchar(500),
        reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
        review_note text NOT NULL DEFAULT '',
        reviewed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(job_id,species_id)
      );
      CREATE INDEX idx_enrichment_jobs_status ON scientific_enrichment_jobs(status,created_at);
      CREATE INDEX idx_enrichment_results_queue ON scientific_enrichment_results(status,created_at);
      CREATE INDEX idx_enrichment_results_species ON scientific_enrichment_results(species_id,created_at DESC);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS scientific_enrichment_results;
      DROP TABLE IF EXISTS scientific_enrichment_jobs;
    `);
  }
}
