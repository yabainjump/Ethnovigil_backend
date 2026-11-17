import type { MigrationInterface, QueryRunner } from 'typeorm';
import {
  BODY_SYSTEMS, CONCOMITANT_STATUSES, DOSE_STATUSES, EVENT_EVOLUTIONS, PLANT_CONTINUATIONS,
  RECHALLENGE_OUTCOMES, SEVERITIES, sqlList,
} from '../../observations/field-vocabulary.js';

// J5/J5.1 (ADR-0019) : migration strictement additive.
export class AdverseManifestations1763400000000 implements MigrationInterface {
  name = 'AdverseManifestations1763400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE observations ADD COLUMN plant_origins text[] NOT NULL DEFAULT '{}';

      ALTER TABLE ethnobotanical_uses
        ADD COLUMN plant_parts text[] NOT NULL DEFAULT '{}',
        ADD COLUMN preparation_methods text[] NOT NULL DEFAULT '{}',
        ADD COLUMN administration_routes text[] NOT NULL DEFAULT '{}',
        ADD COLUMN plant_quantity varchar(200) NOT NULL DEFAULT '',
        ADD COLUMN prepared_quantity varchar(200) NOT NULL DEFAULT '',
        ADD COLUMN administered_quantity varchar(200) NOT NULL DEFAULT '',
        ADD COLUMN use_duration varchar(200) NOT NULL DEFAULT '',
        ADD COLUMN dose_status varchar(16) NOT NULL DEFAULT 'not-asked'
          CHECK (dose_status IN (${sqlList(DOSE_STATUSES)}));

      CREATE TABLE adverse_events (
        id uuid PRIMARY KEY,
        observation_id uuid NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
        related_use_id uuid,
        reported_term varchar(500) NOT NULL CHECK (btrim(reported_term) <> ''),
        body_system varchar(32) NOT NULL DEFAULT 'unclassified' CHECK (body_system IN (${sqlList(BODY_SYSTEMS)})),
        onset_period varchar(200) NOT NULL DEFAULT '',
        onset_delay varchar(200) NOT NULL DEFAULT '',
        duration varchar(200) NOT NULL DEFAULT '',
        perceived_intensity varchar(200) NOT NULL DEFAULT '',
        evolution varchar(16) NOT NULL DEFAULT 'unknown' CHECK (evolution IN (${sqlList(EVENT_EVOLUTIONS)})),
        plant_continuation varchar(16) NOT NULL DEFAULT 'unknown' CHECK (plant_continuation IN (${sqlList(PLANT_CONTINUATIONS)})),
        rechallenge varchar(16) NOT NULL DEFAULT 'unknown' CHECK (rechallenge IN (${sqlList(RECHALLENGE_OUTCOMES)})),
        severity varchar(16) NOT NULL DEFAULT 'unknown' CHECK (severity IN (${sqlList(SEVERITIES)})),
        consequences text[] NOT NULL DEFAULT '{}',
        consequence_notes text NOT NULL DEFAULT '',
        concomitant_status varchar(16) NOT NULL DEFAULT 'unknown' CHECK (concomitant_status IN (${sqlList(CONCOMITANT_STATUSES)})),
        concomitant_products jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(concomitant_products) = 'array'),
        other_factors text NOT NULL DEFAULT '',
        notes text NOT NULL DEFAULT '',
        position integer NOT NULL DEFAULT 0
      );
      CREATE INDEX idx_adverse_events_observation ON adverse_events(observation_id, position);
      CREATE INDEX idx_adverse_events_body_system ON adverse_events(body_system);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS adverse_events;
      ALTER TABLE ethnobotanical_uses DROP COLUMN IF EXISTS dose_status, DROP COLUMN IF EXISTS use_duration,
        DROP COLUMN IF EXISTS administered_quantity, DROP COLUMN IF EXISTS prepared_quantity, DROP COLUMN IF EXISTS plant_quantity,
        DROP COLUMN IF EXISTS administration_routes, DROP COLUMN IF EXISTS preparation_methods, DROP COLUMN IF EXISTS plant_parts;
      ALTER TABLE observations DROP COLUMN IF EXISTS plant_origins;
    `);
  }
}
