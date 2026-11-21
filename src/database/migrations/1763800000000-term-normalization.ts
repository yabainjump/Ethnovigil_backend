import type { MigrationInterface, QueryRunner } from 'typeorm';
import { SEED_NORMALIZED_TERMS } from '../../normalization/normalized-term-seed.js';
import { BODY_SYSTEMS, NORMALIZATION_ACTORS, NORMALIZATION_STATUSES, sqlList } from '../../observations/field-vocabulary.js';

// J6.1 (ADR-0024) : dictionnaire des termes normalisés (initialisé avec la liste de départ figée, « à valider ») et
// décision de normalisation par manifestation. Migration additive : le terme rapporté et les données existantes
// restent inchangés; toutes les manifestations commencent « à examiner ».
export class TermNormalization1763800000000 implements MigrationInterface {
  name = 'TermNormalization1763800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE normalized_terms (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        label varchar(160) NOT NULL CHECK (btrim(label) <> ''),
        body_system varchar(32) NOT NULL CHECK (body_system IN (${sqlList(BODY_SYSTEMS)})),
        synonyms text[] NOT NULL DEFAULT '{}' CHECK (cardinality(synonyms) <= 50),
        active boolean NOT NULL DEFAULT true,
        reviewed boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX uq_normalized_terms_label ON normalized_terms (lower(label));

      ALTER TABLE adverse_events
        ADD COLUMN proposed_term varchar(160) NOT NULL DEFAULT '',
        ADD COLUMN normalized_term varchar(160) NOT NULL DEFAULT '',
        ADD COLUMN normalized_term_id uuid REFERENCES normalized_terms(id) ON DELETE RESTRICT,
        ADD COLUMN normalization_status varchar(16) NOT NULL DEFAULT 'pending' CHECK (normalization_status IN (${sqlList(NORMALIZATION_STATUSES)})),
        ADD COLUMN normalization_by varchar(16) NOT NULL DEFAULT 'none' CHECK (normalization_by IN (${sqlList(NORMALIZATION_ACTORS)})),
        ADD CONSTRAINT adverse_events_normalization_consistency CHECK (
          (normalization_status = 'pending' AND normalized_term = '' AND normalized_term_id IS NULL AND normalization_by = 'none')
          OR (normalization_status = 'refused' AND normalized_term = '' AND normalized_term_id IS NULL AND normalization_by <> 'none')
          OR (normalization_status IN ('accepted', 'modified') AND btrim(normalized_term) <> '' AND normalization_by <> 'none'));
      CREATE INDEX idx_adverse_events_normalized_term ON adverse_events (normalized_term_id);
    `);
    for (const term of SEED_NORMALIZED_TERMS) {
      await queryRunner.query('INSERT INTO normalized_terms (id, label, body_system, synonyms) VALUES ($1, $2, $3, $4)',
        [term.id, term.label, term.bodySystem, [...term.synonyms]]);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_adverse_events_normalized_term;
      ALTER TABLE adverse_events DROP CONSTRAINT IF EXISTS adverse_events_normalization_consistency,
        DROP COLUMN IF EXISTS normalization_by, DROP COLUMN IF EXISTS normalization_status, DROP COLUMN IF EXISTS normalized_term_id,
        DROP COLUMN IF EXISTS normalized_term, DROP COLUMN IF EXISTS proposed_term;
      DROP TABLE IF EXISTS normalized_terms;
    `);
  }
}
