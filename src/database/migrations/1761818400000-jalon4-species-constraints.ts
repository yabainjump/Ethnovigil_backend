import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Jalon4SpeciesConstraints1761818400000 implements MigrationInterface {
  name = 'Jalon4SpeciesConstraints1761818400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_botanical_species_active_scientific_name" ON "botanical_species" (lower("scientific_name")) WHERE "validation_status" <> 'retired'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_botanical_species_active_scientific_name"`);
  }
}
