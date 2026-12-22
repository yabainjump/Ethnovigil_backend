import type { MigrationInterface, QueryRunner } from 'typeorm';

// J8, amendement de l'ADR-0027 du 22 décembre 2026 : un fichier de résultats PAR MOLÉCULE.
//
// Le premier fichier réel de ProTox 3.0 a démenti l'hypothèse d'origine. L'export de son interface web ne porte
// aucune colonne nommant la molécule — le formulaire n'en accepte qu'une à la fois — et le script d'API, qui
// produisait la colonne `input`, n'existe plus (404, vérifié le 22 décembre 2026). La molécule est donc désignée
// dans l'application au moment du dépôt, et non lue dans le fichier.
//
// Migration ADDITIVE : le lot garde ses colonnes de fichier, qui restent utilisées par les fichiers couvrant
// plusieurs molécules (profil générique, ou script d'API s'il revient). Aucune donnée existante n'est touchée.
export class ToxicityFilePerMolecule1765100000000 implements MigrationInterface {
  name = 'ToxicityFilePerMolecule1765100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE toxicity_submission_molecules
        ADD COLUMN source_file_name varchar(255) NOT NULL DEFAULT '',
        ADD COLUMN source_sha256 char(64),
        ADD COLUMN source_bytes integer,
        ADD COLUMN object_key varchar(255),
        ADD COLUMN analysis_id uuid REFERENCES insilico_analyses(id) ON DELETE SET NULL,
        ADD COLUMN deposited_at timestamptz,
        ADD COLUMN imported_at timestamptz;

      -- Même garantie que pour le lot : les trois champs du fichier vont ensemble, ou aucun.
      ALTER TABLE toxicity_submission_molecules
        ADD CONSTRAINT toxicity_submission_molecules_file_complete
          CHECK ((source_sha256 IS NULL) = (object_key IS NULL) AND (source_sha256 IS NULL) = (source_bytes IS NULL));

      -- Retrouver le lot et la molécule depuis le job d'import, comme le fait déjà le lot.
      CREATE INDEX idx_toxicity_submission_molecules_analysis
        ON toxicity_submission_molecules (analysis_id) WHERE analysis_id IS NOT NULL;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_toxicity_submission_molecules_analysis;
      ALTER TABLE toxicity_submission_molecules
        DROP CONSTRAINT IF EXISTS toxicity_submission_molecules_file_complete;
      ALTER TABLE toxicity_submission_molecules
        DROP COLUMN IF EXISTS imported_at,
        DROP COLUMN IF EXISTS deposited_at,
        DROP COLUMN IF EXISTS analysis_id,
        DROP COLUMN IF EXISTS object_key,
        DROP COLUMN IF EXISTS source_bytes,
        DROP COLUMN IF EXISTS source_sha256,
        DROP COLUMN IF EXISTS source_file_name;
    `);
  }
}
