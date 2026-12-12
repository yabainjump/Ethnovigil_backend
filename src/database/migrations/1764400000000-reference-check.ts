import type { MigrationInterface, QueryRunner } from 'typeorm';

// J9 redéfini (ADR-0033) : les références d'une relation plante–métabolite deviennent vérifiables. `reference_checked`
// existait déjà, posé à vrai par la saisie manuelle d'un chercheur, dont le DOI est contrôlé auprès de doi.org.
// Ces deux colonnes disent quand le contrôle a eu lieu et ce qu'il a donné, pour les relations importées de LOTUS
// comme pour les autres. Un contrôle négatif n'écarte jamais la relation : il est montré au réviseur, qui décide.
export class ReferenceCheck1764400000000 implements MigrationInterface {
  name = 'ReferenceCheck1764400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE species_metabolite_evidence
        ADD COLUMN reference_checked_at timestamptz,
        ADD COLUMN reference_check_result varchar(16)
          CHECK (reference_check_result IN ('resolved', 'not_found'))`);
    // Les relations déjà vérifiées à la saisie n'ont pas de date : elles restent « vérifiée, date inconnue ».
    await queryRunner.query(`
      UPDATE species_metabolite_evidence SET reference_check_result = 'resolved' WHERE reference_checked = true`);
    // Le job de vérification prend les relations non encore contrôlées d'une espèce : cet index les trouve sans
    // parcourir toute la table.
    await queryRunner.query(`
      CREATE INDEX species_metabolite_evidence_unchecked_idx
        ON species_metabolite_evidence (species_id) WHERE reference_checked = false`);
    await queryRunner.query(`
      ALTER TABLE insilico_analyses DROP CONSTRAINT IF EXISTS insilico_analyses_kind_check`);
    await queryRunner.query(`
      ALTER TABLE insilico_analyses ADD CONSTRAINT insilico_analyses_kind_check
        CHECK (kind IN ('phytochemistry', 'manual_metabolite', 'toxicity_import', 'reference_check'))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM insilico_analyses WHERE kind = 'reference_check'`);
    await queryRunner.query(`
      ALTER TABLE insilico_analyses DROP CONSTRAINT IF EXISTS insilico_analyses_kind_check`);
    await queryRunner.query(`
      ALTER TABLE insilico_analyses ADD CONSTRAINT insilico_analyses_kind_check
        CHECK (kind IN ('phytochemistry', 'manual_metabolite', 'toxicity_import'))`);
    await queryRunner.query(`DROP INDEX IF EXISTS species_metabolite_evidence_unchecked_idx`);
    await queryRunner.query(`
      ALTER TABLE species_metabolite_evidence
        DROP COLUMN reference_check_result, DROP COLUMN reference_checked_at`);
  }
}
