import type { MigrationInterface, QueryRunner } from 'typeorm';

// J6.2 (ADR-0025) : une affirmation documentaire peut désigner un terme du dictionnaire (ADR-0024), ce qui la rend
// comparable aux manifestations normalisées du terrain. Colonne facultative : les affirmations existantes restent valides.
export class LiteratureTerms1763900000000 implements MigrationInterface {
  name = 'LiteratureTerms1763900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE documentary_assertions ADD COLUMN normalized_term_id uuid REFERENCES normalized_terms(id) ON DELETE RESTRICT;
      CREATE INDEX idx_documentary_assertions_term ON documentary_assertions (species_id, normalized_term_id) WHERE verification_status = 'accepted';
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_documentary_assertions_term;
      ALTER TABLE documentary_assertions DROP COLUMN IF EXISTS normalized_term_id;
    `);
  }
}
