import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ScientificCatalog1761825600000 implements MigrationInterface {
  name = 'ScientificCatalog1761825600000';
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE botanical_species ADD COLUMN IF NOT EXISTS specific_epithet varchar(120) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS infraspecific_rank varchar(40), ADD COLUMN IF NOT EXISTS infraspecific_epithet varchar(120),
        ADD COLUMN IF NOT EXISTS taxon_rank varchar(40) NOT NULL DEFAULT 'species', ADD COLUMN IF NOT EXISTS taxonomic_status varchar(40) NOT NULL DEFAULT 'unchecked',
        ADD COLUMN IF NOT EXISTS external_identifiers jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS last_verified_at timestamptz;
      ALTER TABLE observations ADD COLUMN IF NOT EXISTS confirmed_species_id uuid REFERENCES botanical_species(id) ON DELETE SET NULL;

      CREATE TABLE species_synonyms (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        scientific_name varchar(240) NOT NULL, authorship varchar(200) NOT NULL DEFAULT '', external_source varchar(40) NOT NULL,
        external_id varchar(160), validation_status varchar(24) NOT NULL DEFAULT 'pending' CHECK(validation_status IN ('pending','accepted','rejected')),
        UNIQUE(species_id,scientific_name,external_source));
      CREATE TABLE vernacular_names (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        name varchar(240) NOT NULL, language varchar(80) NOT NULL DEFAULT '', region varchar(160) NOT NULL DEFAULT '', community varchar(160) NOT NULL DEFAULT '',
        source_label varchar(300) NOT NULL DEFAULT '', spelling_variants jsonb NOT NULL DEFAULT '[]'::jsonb,
        verification_level varchar(24) NOT NULL DEFAULT 'unverified' CHECK(verification_level IN ('unverified','reported','verified')),
        created_at timestamptz NOT NULL DEFAULT now());
      CREATE INDEX idx_vernacular_search ON vernacular_names(lower(name));
      CREATE TABLE botanical_descriptions (species_id uuid PRIMARY KEY REFERENCES botanical_species(id) ON DELETE CASCADE,
        general_description text NOT NULL DEFAULT '', habit varchar(200) NOT NULL DEFAULT '', biological_type varchar(160) NOT NULL DEFAULT '', size_description varchar(300) NOT NULL DEFAULT '',
        stem_bark text NOT NULL DEFAULT '', leaves text NOT NULL DEFAULT '', flowers text NOT NULL DEFAULT '', fruits text NOT NULL DEFAULT '', seeds text NOT NULL DEFAULT '', roots text NOT NULL DEFAULT '',
        habitat text NOT NULL DEFAULT '', geographic_distribution text NOT NULL DEFAULT '', distinctive_features text NOT NULL DEFAULT '', similar_species text NOT NULL DEFAULT '', updated_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE reference_images (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        view_type varchar(32) NOT NULL CHECK(view_type IN ('whole_plant','leaves','flowers','fruits','seeds','bark','roots','used_part','unknown')),
        source_provider varchar(40) NOT NULL, source_url varchar(2000) NOT NULL, image_url varchar(2000), creator varchar(500) NOT NULL DEFAULT '',
        license varchar(120) NOT NULL DEFAULT '', license_url varchar(2000), attribution text NOT NULL DEFAULT '', external_id varchar(300), acquired_at timestamptz NOT NULL DEFAULT now(),
        sha256 char(64), validation_status varchar(24) NOT NULL DEFAULT 'pending' CHECK(validation_status IN ('pending','accepted','rejected')),
        review_note text NOT NULL DEFAULT '', reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL, reviewed_at timestamptz,
        availability varchar(24) NOT NULL DEFAULT 'external_link' CHECK(availability IN ('external_link','local_copy','unavailable')),
        local_object_key varchar(512), UNIQUE(source_provider,source_url), CHECK(availability <> 'local_copy' OR (sha256 IS NOT NULL AND local_object_key IS NOT NULL)));
      CREATE TABLE scientific_sources (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider varchar(40) NOT NULL, external_id varchar(300) NOT NULL,
        authors jsonb NOT NULL DEFAULT '[]'::jsonb, publication_year integer, title varchar(1000) NOT NULL, container_title varchar(500) NOT NULL DEFAULT '', doi varchar(300), pmid varchar(40), isbn varchar(80),
        official_url varchar(2000) NOT NULL, publication_type varchar(120) NOT NULL DEFAULT '', authorized_abstract text NOT NULL DEFAULT '', accessed_at timestamptz NOT NULL DEFAULT now(),
        rights varchar(500) NOT NULL DEFAULT '', license varchar(200) NOT NULL DEFAULT '', review_status varchar(24) NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','accepted','rejected')),
        review_note text NOT NULL DEFAULT '', reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL, reviewed_at timestamptz,
        UNIQUE(provider,external_id));
      CREATE TABLE species_sources (species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        source_id uuid NOT NULL REFERENCES scientific_sources(id) ON DELETE RESTRICT, relation_type varchar(32) NOT NULL DEFAULT 'candidate',
        PRIMARY KEY(species_id,source_id));
      CREATE TABLE documentary_assertions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        category varchar(40) NOT NULL, evidence_nature varchar(32) NOT NULL CHECK(evidence_nature IN ('traditional_report','field_observation','experimental','clinical','safety_authority')),
        statement text NOT NULL, plant_part varchar(160) NOT NULL DEFAULT '', preparation text NOT NULL DEFAULT '', administration_route varchar(160) NOT NULL DEFAULT '',
        reported_dose varchar(300) NOT NULL DEFAULT '', reported_duration varchar(300) NOT NULL DEFAULT '', population varchar(300) NOT NULL DEFAULT '',
        verification_status varchar(24) NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending','accepted','rejected')),
        review_note text NOT NULL DEFAULT '', reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL, reviewed_at timestamptz,
        created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE assertion_sources (assertion_id uuid NOT NULL REFERENCES documentary_assertions(id) ON DELETE CASCADE,
        source_id uuid NOT NULL REFERENCES scientific_sources(id) ON DELETE RESTRICT, relevant_passage text NOT NULL DEFAULT '', relevant_page varchar(80) NOT NULL DEFAULT '', PRIMARY KEY(assertion_id,source_id));
      CREATE TABLE scientific_imports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), fingerprint char(64) NOT NULL UNIQUE, requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        status varchar(24) NOT NULL CHECK(status IN ('running','review_pending','completed','partial','failed')), providers jsonb NOT NULL DEFAULT '[]'::jsonb,
        requested_names jsonb NOT NULL DEFAULT '[]'::jsonb, processed_count integer NOT NULL DEFAULT 0, error_count integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz);
      CREATE TABLE scientific_import_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), import_id uuid NOT NULL REFERENCES scientific_imports(id) ON DELETE CASCADE,
        requested_name varchar(240) NOT NULL, normalized_name varchar(240), status varchar(24) NOT NULL CHECK(status IN ('pending','accepted','rejected','ambiguous','error')),
        candidate_payload jsonb NOT NULL DEFAULT '{}'::jsonb, error_code varchar(80), reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
        review_note text NOT NULL DEFAULT '', reviewed_at timestamptz, species_id uuid REFERENCES botanical_species(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(import_id,requested_name));
      CREATE INDEX idx_scientific_import_queue ON scientific_import_items(status,created_at);
    `);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS assertion_sources,documentary_assertions,species_sources,scientific_sources,reference_images,botanical_descriptions,vernacular_names,species_synonyms,scientific_import_items,scientific_imports CASCADE;
      ALTER TABLE observations DROP COLUMN IF EXISTS confirmed_species_id;
      ALTER TABLE botanical_species DROP COLUMN IF EXISTS specific_epithet,DROP COLUMN IF EXISTS infraspecific_rank,DROP COLUMN IF EXISTS infraspecific_epithet,DROP COLUMN IF EXISTS taxon_rank,DROP COLUMN IF EXISTS taxonomic_status,DROP COLUMN IF EXISTS external_identifiers,DROP COLUMN IF EXISTS last_verified_at;`);
  }
}
