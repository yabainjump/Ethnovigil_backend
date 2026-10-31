import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExtensibleScientificCatalog1761832800000
  implements MigrationInterface
{
  name = 'ExtensibleScientificCatalog1761832800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE EXTENSION IF NOT EXISTS pg_trgm;

      ALTER TABLE scientific_imports DROP CONSTRAINT IF EXISTS scientific_imports_status_check;
      ALTER TABLE scientific_imports
        ADD COLUMN IF NOT EXISTS source varchar(40) NOT NULL DEFAULT 'federated',
        ADD COLUMN IF NOT EXISTS mode varchar(24) NOT NULL DEFAULT 'names',
        ADD COLUMN IF NOT EXISTS merge_strategy varchar(24) NOT NULL DEFAULT 'review',
        ADD COLUMN IF NOT EXISTS total_count integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS checkpoint jsonb NOT NULL DEFAULT '{"nextIndex":0}'::jsonb,
        ADD COLUMN IF NOT EXISTS configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS report jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS started_at timestamptz,
        ADD COLUMN IF NOT EXISTS paused_at timestamptz,
        ADD COLUMN IF NOT EXISTS last_error varchar(500);
      ALTER TABLE scientific_imports ADD CONSTRAINT scientific_imports_status_check
        CHECK(status IN ('queued','running','paused','review_pending','completed','partial','failed','cancelled'));
      UPDATE scientific_imports SET total_count=jsonb_array_length(requested_names) WHERE total_count=0;

      ALTER TABLE scientific_import_items
        ADD COLUMN IF NOT EXISTS source varchar(40) NOT NULL DEFAULT 'federated',
        ADD COLUMN IF NOT EXISTS source_record_id varchar(300),
        ADD COLUMN IF NOT EXISTS record_fingerprint char(64),
        ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS last_attempt_at timestamptz;

      ALTER TABLE reference_images
        ADD COLUMN IF NOT EXISTS thumbnail_url varchar(2000),
        ADD COLUMN IF NOT EXISTS mime_type varchar(120),
        ADD COLUMN IF NOT EXISTS byte_size bigint,
        ADD COLUMN IF NOT EXISTS download_status varchar(24) NOT NULL DEFAULT 'not_requested',
        ADD COLUMN IF NOT EXISTS retrieved_at timestamptz,
        ADD COLUMN IF NOT EXISTS source_sha1 varchar(64);

      CREATE TABLE taxon_external_identifiers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        provider varchar(40) NOT NULL,
        external_id varchar(300) NOT NULL,
        canonical_url varchar(2000),
        dataset_version varchar(120),
        verified_at timestamptz,
        UNIQUE(provider,external_id), UNIQUE(species_id,provider)
      );
      INSERT INTO taxon_external_identifiers(species_id,provider,external_id,canonical_url)
        SELECT id,'gbif',external_identifiers->>'gbif',NULLIF(external_identifiers->>'gbifUrl','')
        FROM botanical_species WHERE COALESCE(external_identifiers->>'gbif','')<>''
        ON CONFLICT DO NOTHING;

      CREATE TABLE taxonomic_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        provider varchar(40) NOT NULL,
        event_type varchar(40) NOT NULL,
        external_id varchar(300),
        previous_value jsonb NOT NULL DEFAULT '{}'::jsonb,
        current_value jsonb NOT NULL DEFAULT '{}'::jsonb,
        source_url varchar(2000), observed_at timestamptz NOT NULL DEFAULT now(),
        created_by uuid REFERENCES users(id) ON DELETE SET NULL
      );
      CREATE TABLE species_distributions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        country_code char(2), region varchar(160) NOT NULL DEFAULT '', locality varchar(240) NOT NULL DEFAULT '',
        occurrence_status varchar(40) NOT NULL DEFAULT 'reported', establishment_means varchar(80) NOT NULL DEFAULT '',
        habitat text NOT NULL DEFAULT '', source_provider varchar(40) NOT NULL, source_record_id varchar(300),
        source_url varchar(2000), verification_status varchar(24) NOT NULL DEFAULT 'pending',
        retrieved_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(species_id,source_provider,source_record_id)
      );
      CREATE TABLE scientific_import_errors (
        id bigserial PRIMARY KEY, import_id uuid NOT NULL REFERENCES scientific_imports(id) ON DELETE CASCADE,
        item_id uuid REFERENCES scientific_import_items(id) ON DELETE CASCADE,
        source varchar(40) NOT NULL, error_code varchar(80) NOT NULL, safe_message varchar(500) NOT NULL,
        retryable boolean NOT NULL DEFAULT false, attempt integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE catalog_packages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug varchar(120) NOT NULL UNIQUE, name varchar(240) NOT NULL,
        description text NOT NULL DEFAULT '', scope_type varchar(24) NOT NULL CHECK(scope_type IN ('region','family','custom')),
        filters jsonb NOT NULL DEFAULT '{}'::jsonb, version integer NOT NULL DEFAULT 1,
        status varchar(24) NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','retired')),
        item_count integer NOT NULL DEFAULT 0, estimated_bytes bigint NOT NULL DEFAULT 0,
        created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
      );
      CREATE TABLE catalog_package_species (
        package_id uuid NOT NULL REFERENCES catalog_packages(id) ON DELETE CASCADE,
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE RESTRICT,
        PRIMARY KEY(package_id,species_id)
      );

      CREATE INDEX idx_species_name_lower ON botanical_species(lower(scientific_name));
      CREATE INDEX idx_species_name_trgm ON botanical_species USING gin(scientific_name public.gin_trgm_ops);
      CREATE INDEX idx_species_family_lower ON botanical_species(lower(family));
      CREATE INDEX idx_species_genus_lower ON botanical_species(lower(genus));
      CREATE INDEX idx_synonym_name_trgm ON species_synonyms USING gin(scientific_name public.gin_trgm_ops);
      CREATE INDEX idx_vernacular_name_trgm ON vernacular_names USING gin(name public.gin_trgm_ops);
      CREATE INDEX idx_distribution_region_lower ON species_distributions(lower(region));
      CREATE INDEX idx_external_identifier_species ON taxon_external_identifiers(species_id);
      CREATE INDEX idx_taxonomic_history_species ON taxonomic_history(species_id,observed_at DESC);
      CREATE INDEX idx_scientific_import_status ON scientific_imports(status,created_at);
      CREATE INDEX idx_catalog_package_status ON catalog_packages(status,name);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS catalog_package_species,catalog_packages,scientific_import_errors,species_distributions,taxonomic_history,taxon_external_identifiers;
      DROP INDEX IF EXISTS idx_species_name_lower,idx_species_name_trgm,idx_species_family_lower,idx_species_genus_lower,idx_synonym_name_trgm,idx_vernacular_name_trgm,idx_scientific_import_status;
      ALTER TABLE reference_images DROP COLUMN IF EXISTS thumbnail_url,DROP COLUMN IF EXISTS mime_type,DROP COLUMN IF EXISTS byte_size,DROP COLUMN IF EXISTS download_status,DROP COLUMN IF EXISTS retrieved_at,DROP COLUMN IF EXISTS source_sha1;
      ALTER TABLE scientific_import_items DROP COLUMN IF EXISTS source,DROP COLUMN IF EXISTS source_record_id,DROP COLUMN IF EXISTS record_fingerprint,DROP COLUMN IF EXISTS attempt_count,DROP COLUMN IF EXISTS last_attempt_at;
      ALTER TABLE scientific_imports DROP CONSTRAINT IF EXISTS scientific_imports_status_check;
      ALTER TABLE scientific_imports DROP COLUMN IF EXISTS source,DROP COLUMN IF EXISTS mode,DROP COLUMN IF EXISTS merge_strategy,DROP COLUMN IF EXISTS total_count,DROP COLUMN IF EXISTS checkpoint,DROP COLUMN IF EXISTS configuration,DROP COLUMN IF EXISTS report,DROP COLUMN IF EXISTS started_at,DROP COLUMN IF EXISTS paused_at,DROP COLUMN IF EXISTS last_error;
      ALTER TABLE scientific_imports ADD CONSTRAINT scientific_imports_status_check CHECK(status IN ('running','review_pending','completed','partial','failed'));
    `);
  }
}
