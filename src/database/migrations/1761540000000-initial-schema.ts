import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1761540000000 implements MigrationInterface {
  name = 'InitialSchema1761540000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar(254) NOT NULL,
        display_name varchar(120) NOT NULL, password_hash varchar NOT NULL,
        role varchar(16) NOT NULL CHECK (role IN ('collector','reviewer','admin')),
        active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX uq_users_email_lower ON users(lower(email));
      CREATE TABLE surveys (
        id uuid PRIMARY KEY, code varchar(32) NOT NULL UNIQUE, owner_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        title varchar(200) NOT NULL, investigator_name varchar(120) NOT NULL,
        region varchar(120) NOT NULL DEFAULT '', department varchar(120) NOT NULL DEFAULT '',
        subdivision varchar(120) NOT NULL DEFAULT '', locality varchar(160) NOT NULL DEFAULT '',
        objective text NOT NULL DEFAULT '', general_notes text NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','completed','archived')),
        revision integer NOT NULL DEFAULT 1 CHECK (revision > 0), legacy_id varchar(64) UNIQUE,
        client_created_at timestamptz NOT NULL, client_updated_at timestamptz NOT NULL,
        server_created_at timestamptz NOT NULL DEFAULT now(), server_updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE INDEX idx_surveys_owner_updated ON surveys(owner_id, server_updated_at DESC);
      CREATE TABLE observations (
        id uuid PRIMARY KEY, survey_id uuid NOT NULL REFERENCES surveys(id) ON DELETE RESTRICT,
        local_name varchar(160) NOT NULL, local_name_language varchar(80) NOT NULL DEFAULT '',
        presumed_scientific_name varchar(200) NOT NULL DEFAULT '', botanical_family varchar(160) NOT NULL DEFAULT '',
        other_local_names jsonb NOT NULL DEFAULT '[]'::jsonb,
        identification_certainty varchar(16) NOT NULL DEFAULT 'unknown' CHECK (identification_certainty IN ('unknown','low','medium','high')),
        identification_status varchar(16) NOT NULL DEFAULT 'unknown' CHECK (identification_status IN ('unknown','provisional','confirmed')),
        identification_notes text NOT NULL DEFAULT '', life_form varchar(16) NOT NULL DEFAULT 'unknown'
          CHECK (life_form IN ('tree','shrub','herb','liana','other','unknown')),
        general_description text NOT NULL DEFAULT '', leaves_description text NOT NULL DEFAULT '',
        flowers_description text NOT NULL DEFAULT '', fruits_description text NOT NULL DEFAULT '',
        bark_or_stem_description text NOT NULL DEFAULT '', roots_description text NOT NULL DEFAULT '',
        observed_habitat text NOT NULL DEFAULT '', plant_condition text NOT NULL DEFAULT '', additional_notes text NOT NULL DEFAULT '',
        revision integer NOT NULL DEFAULT 1 CHECK (revision > 0), legacy_id varchar(64),
        client_created_at timestamptz NOT NULL, client_updated_at timestamptz NOT NULL,
        server_created_at timestamptz NOT NULL DEFAULT now(), server_updated_at timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz
      );
      CREATE INDEX idx_observations_survey_updated ON observations(survey_id, server_updated_at DESC);
      CREATE TABLE ethnobotanical_uses (
        id uuid PRIMARY KEY, observation_id uuid NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
        category varchar(120) NOT NULL, reported_indication text NOT NULL DEFAULT '', plant_part varchar(120) NOT NULL DEFAULT '',
        reported_preparation text NOT NULL DEFAULT '', reported_administration text NOT NULL DEFAULT '',
        reported_frequency varchar(200) NOT NULL DEFAULT '', reported_precautions text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT ''
      );
      CREATE INDEX idx_uses_observation ON ethnobotanical_uses(observation_id);
      CREATE TABLE information_sources (
        id uuid PRIMARY KEY, observation_id uuid NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
        type varchar(24) NOT NULL CHECK (type IN ('direct-observation','interview','literature','other')),
        respondent_alias varchar(120) NOT NULL DEFAULT '', collected_at timestamptz NOT NULL,
        consent varchar(24) NOT NULL CHECK (consent IN ('not-applicable','obtained','refused','not-documented')),
        provenance_notes text NOT NULL DEFAULT ''
      );
      CREATE INDEX idx_sources_observation ON information_sources(observation_id);
      CREATE TABLE observation_locations (
        observation_id uuid PRIMARY KEY REFERENCES observations(id) ON DELETE CASCADE,
        latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
        longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
        accuracy double precision CHECK (accuracy IS NULL OR accuracy >= 0), altitude double precision,
        captured_at timestamptz NOT NULL, acquisition_mode varchar(16) NOT NULL CHECK (acquisition_mode IN ('automatic','manual')),
        notes text NOT NULL DEFAULT ''
      );
      CREATE TABLE botanical_photos (
        id uuid PRIMARY KEY, observation_id uuid NOT NULL REFERENCES observations(id) ON DELETE RESTRICT,
        type varchar(24) NOT NULL CHECK (type IN ('whole-plant','leaf','flower','fruit','bark','root','other')),
        object_key varchar(512) UNIQUE, mime_type varchar(64) NOT NULL CHECK (mime_type IN ('image/jpeg','image/png')),
        size bigint NOT NULL CHECK (size BETWEEN 0 AND 12582912), sha256 varchar(64) NOT NULL CHECK (sha256 ~ '^[0-9a-fA-F]{64}$'),
        client_created_at timestamptz NOT NULL, caption text NOT NULL DEFAULT '',
        transfer_status varchar(24) NOT NULL DEFAULT 'metadata-only' CHECK (transfer_status IN ('metadata-only','pending','uploaded','error')),
        deleted_at timestamptz
      );
      CREATE INDEX idx_photos_observation ON botanical_photos(observation_id);
      CREATE TABLE audit_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
        entity_type varchar(40) NOT NULL, entity_id uuid NOT NULL, action varchar(32) NOT NULL,
        revision integer, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_audit_entity ON audit_events(entity_type, entity_id, created_at DESC);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS audit_events;
      DROP TABLE IF EXISTS botanical_photos;
      DROP TABLE IF EXISTS observation_locations;
      DROP TABLE IF EXISTS information_sources;
      DROP TABLE IF EXISTS ethnobotanical_uses;
      DROP TABLE IF EXISTS observations;
      DROP TABLE IF EXISTS surveys;
      DROP TABLE IF EXISTS users;
    `);
  }
}
