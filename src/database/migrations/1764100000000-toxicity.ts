import type { MigrationInterface, QueryRunner } from 'typeorm';

// J8 (ADR-0022 § 5, ADR-0027) : toxicologie prédictive par import contrôlé.
// Aucun outil de prédiction n'offre aujourd'hui un accès automatisé couvrant les points demandés. Le chercheur
// exécute lui-même l'outil, puis dépose son fichier de résultats. Le serveur de calcul rapproche chaque ligne d'une
// molécule acceptée du dossier et archive le fichier d'origine avec son empreinte.
// Règle non négociable (§ 2.4.16) : une valeur, une classe ou une confiance absente du fichier reste NULL.
export class Toxicity1764100000000 implements MigrationInterface {
  name = 'Toxicity1764100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE insilico_analyses DROP CONSTRAINT insilico_analyses_kind_check;
      ALTER TABLE insilico_analyses ADD CONSTRAINT insilico_analyses_kind_check
        CHECK (kind IN ('phytochemistry', 'manual_metabolite', 'toxicity_import'));

      CREATE TABLE toxicity_submissions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE RESTRICT,
        tool varchar(32) NOT NULL,
        tool_version varchar(60) NOT NULL DEFAULT '',
        predicted_on date,
        status varchar(24) NOT NULL DEFAULT 'awaiting_results'
          CHECK (status IN ('awaiting_results', 'importing', 'awaiting_validation', 'completed', 'failed', 'cancelled')),
        molecule_count integer NOT NULL DEFAULT 0,
        request_sha256 char(64) NOT NULL,
        source_file_name varchar(255) NOT NULL DEFAULT '',
        source_sha256 char(64),
        source_bytes integer,
        object_key varchar(255),
        analysis_id uuid REFERENCES insilico_analyses(id) ON DELETE SET NULL,
        result_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
        note varchar(1000) NOT NULL DEFAULT '',
        requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        imported_at timestamptz,
        CONSTRAINT toxicity_submissions_file_complete
          CHECK ((source_sha256 IS NULL) = (object_key IS NULL) AND (source_sha256 IS NULL) = (source_bytes IS NULL))
      );
      CREATE INDEX idx_toxicity_submissions_species ON toxicity_submissions (species_id, created_at DESC);
      -- Une seule soumission en attente de fichier par espèce et par outil : évite les lots oubliés.
      CREATE UNIQUE INDEX uq_toxicity_submissions_open ON toxicity_submissions (species_id, tool)
        WHERE status IN ('awaiting_results', 'importing');

      -- Molécules réellement soumises, figées à la création du lot : le fichier de résultats est rapproché de cette
      -- liste, et non de l'état courant du dossier, qui peut changer entre-temps.
      CREATE TABLE toxicity_submission_molecules (
        submission_id uuid NOT NULL REFERENCES toxicity_submissions(id) ON DELETE CASCADE,
        metabolite_id uuid NOT NULL REFERENCES metabolites(id) ON DELETE RESTRICT,
        submitted_smiles text NOT NULL,
        PRIMARY KEY (submission_id, metabolite_id)
      );

      CREATE TABLE toxicity_predictions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        submission_id uuid NOT NULL REFERENCES toxicity_submissions(id) ON DELETE CASCADE,
        metabolite_id uuid NOT NULL REFERENCES metabolites(id) ON DELETE RESTRICT,
        category varchar(24) NOT NULL
          CHECK (category IN ('acute', 'organ', 'endpoint', 'pathway', 'mie', 'target', 'metabolism', 'other')),
        endpoint_key varchar(120) NOT NULL,
        endpoint_label varchar(300) NOT NULL,
        -- Sorties du modèle. Toutes nullables : une valeur absente du fichier n'est jamais remplacée par un défaut.
        outcome varchar(16) CHECK (outcome IN ('active', 'inactive', 'value', 'class')),
        numeric_value double precision,
        unit varchar(40),
        class_label varchar(120),
        probability double precision CHECK (probability >= 0 AND probability <= 1),
        raw_row jsonb NOT NULL,
        model_name varchar(120) NOT NULL,
        model_version varchar(60) NOT NULL DEFAULT '',
        review_status varchar(16) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'accepted', 'rejected')),
        reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at timestamptz,
        review_note varchar(1000) NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (submission_id, metabolite_id, endpoint_key)
      );
      CREATE INDEX idx_toxicity_predictions_metabolite ON toxicity_predictions (metabolite_id, review_status);
      CREATE INDEX idx_toxicity_predictions_review ON toxicity_predictions (submission_id, review_status);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS toxicity_predictions;
      DROP TABLE IF EXISTS toxicity_submission_molecules;
      DROP TABLE IF EXISTS toxicity_submissions;
      ALTER TABLE insilico_analyses DROP CONSTRAINT insilico_analyses_kind_check;
      ALTER TABLE insilico_analyses ADD CONSTRAINT insilico_analyses_kind_check
        CHECK (kind IN ('phytochemistry', 'manual_metabolite'));
    `);
  }
}
