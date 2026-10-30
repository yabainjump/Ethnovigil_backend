import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Jalon4Science1761814800000 implements MigrationInterface {
  name = 'Jalon4Science1761814800000';
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE accreditations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        issuing_body varchar(200) NOT NULL, type varchar(120) NOT NULL, reference_number varchar(120) NOT NULL,
        valid_until date, document_key varchar(512), document_mime_type varchar(64),
        status varchar(24) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','rejected','expired')),
        reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL, review_note text NOT NULL DEFAULT '', reviewed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_accreditations_user_status ON accreditations(user_id,status);
      CREATE TABLE botanical_species (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), scientific_name varchar(240) NOT NULL, genus varchar(120) NOT NULL,
        family varchar(160) NOT NULL, taxonomic_author varchar(200) NOT NULL DEFAULT '', synonyms jsonb NOT NULL DEFAULT '[]'::jsonb,
        local_names jsonb NOT NULL DEFAULT '[]'::jsonb, description text NOT NULL DEFAULT '', morphological_features jsonb NOT NULL DEFAULT '{}'::jsonb,
        reference_photos jsonb NOT NULL DEFAULT '[]'::jsonb, scientific_references jsonb NOT NULL DEFAULT '[]'::jsonb,
        validation_status varchar(24) NOT NULL DEFAULT 'draft' CHECK(validation_status IN ('draft','validated','retired')),
        version integer NOT NULL DEFAULT 1 CHECK(version > 0), created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        validated_by uuid REFERENCES users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_species_scientific_name ON botanical_species(scientific_name);
      CREATE INDEX idx_species_genus ON botanical_species(genus); CREATE INDEX idx_species_family ON botanical_species(family);
      CREATE TABLE identification_proposals (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), observation_id uuid NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
        species_id uuid REFERENCES botanical_species(id) ON DELETE RESTRICT, proposed_name varchar(240) NOT NULL, notes text NOT NULL DEFAULT '',
        status varchar(24) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','corrected','rejected')),
        decision_reason text NOT NULL DEFAULT '', proposed_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL, reviewed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_identification_queue ON identification_proposals(status,created_at);
      CREATE TABLE ai_dataset_assets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), photo_id uuid NOT NULL UNIQUE REFERENCES botanical_photos(id) ON DELETE RESTRICT,
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE RESTRICT, license varchar(160) NOT NULL,
        consent_basis varchar(160) NOT NULL, quality_status varchar(24) NOT NULL DEFAULT 'pending' CHECK(quality_status IN ('pending','accepted','rejected')),
        dataset_split varchar(16) CHECK(dataset_split IN ('train','validation','test')), dataset_version varchar(40) NOT NULL,
        created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
  }
  async down(queryRunner: QueryRunner): Promise<void> { await queryRunner.query('DROP TABLE IF EXISTS ai_dataset_assets; DROP TABLE IF EXISTS identification_proposals; DROP TABLE IF EXISTS botanical_species; DROP TABLE IF EXISTS accreditations;'); }
}
