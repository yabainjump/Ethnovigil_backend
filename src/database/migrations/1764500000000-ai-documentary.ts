import type { MigrationInterface, QueryRunner } from 'typeorm';

// J10 (ADR-0034) : couche IA documentaire. Le modèle ne crée aucune donnée nouvelle — il propose des affirmations
// documentaires `pending` dans la table que J4.2 a posée, et qu'un réviseur tranche depuis l'écran existant.
// Ces deux tables n'ajoutent que la traçabilité : d'où vient une proposition, quel modèle l'a écrite, à partir de
// quel texte, et quel passage elle cite. `documentary_assertions` n'est pas modifiée.
export class AiDocumentary1764500000000 implements MigrationInterface {
  name = 'AiDocumentary1764500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE ai_extractions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        source_id uuid NOT NULL REFERENCES scientific_sources(id) ON DELETE RESTRICT,
        status varchar(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'running', 'completed', 'failed')),
        provider varchar(24) NOT NULL CHECK (provider IN ('anthropic', 'openrouter')),
        model varchar(120) NOT NULL,
        model_version varchar(120) NOT NULL DEFAULT '',
        response_id varchar(160) NOT NULL DEFAULT '',
        input_sha256 char(64) NOT NULL,
        input_chars integer NOT NULL DEFAULT 0 CHECK (input_chars >= 0),
        proposed_count integer NOT NULL DEFAULT 0 CHECK (proposed_count >= 0),
        discarded_count integer NOT NULL DEFAULT 0 CHECK (discarded_count >= 0),
        safe_message text NOT NULL DEFAULT '',
        requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        finished_at timestamptz)`);
    // Une seule extraction à la fois par couple espèce–source : relancer pendant qu'elle tourne doublerait les
    // propositions à examiner, pour le même texte et le même coût.
    await queryRunner.query(`
      CREATE UNIQUE INDEX ai_extractions_active_idx ON ai_extractions (species_id, source_id)
        WHERE status IN ('pending', 'running')`);
    await queryRunner.query(`
      CREATE INDEX ai_extractions_species_idx ON ai_extractions (species_id, created_at DESC)`);
    // Le lien qui dit qu'une affirmation a été proposée par un modèle, et le passage exact qu'elle cite. Sans ligne
    // ici, une affirmation est une saisie humaine : c'est ce qui distingue les deux à l'écran et dans les rapports.
    await queryRunner.query(`
      CREATE TABLE ai_extraction_assertions (
        assertion_id uuid PRIMARY KEY REFERENCES documentary_assertions(id) ON DELETE CASCADE,
        extraction_id uuid NOT NULL REFERENCES ai_extractions(id) ON DELETE CASCADE,
        quoted_passage text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now())`);
    await queryRunner.query(`
      CREATE INDEX ai_extraction_assertions_extraction_idx ON ai_extraction_assertions (extraction_id)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS ai_extraction_assertions');
    await queryRunner.query('DROP TABLE IF EXISTS ai_extractions');
  }
}
