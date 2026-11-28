import type { MigrationInterface, QueryRunner } from 'typeorm';

// ADR-0029 : validation des fiches d'espèce par un réviseur ou l'administrateur, depuis la fiche plante.
// Le journal d'audit ne porte aucun contenu métier (ADR-0006) : le motif et la date de la dernière décision
// vivent sur la fiche elle-même. Migration additive, sans perte : les fiches existantes gardent leur statut.
export class SpeciesValidation1764200000000 implements MigrationInterface {
  name = 'SpeciesValidation1764200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE botanical_species
        ADD COLUMN IF NOT EXISTS validation_note varchar(1000) NOT NULL DEFAULT '',
        ADD COLUMN IF NOT EXISTS validated_at timestamptz;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE botanical_species
        DROP COLUMN IF EXISTS validated_at,
        DROP COLUMN IF EXISTS validation_note;
    `);
  }
}
