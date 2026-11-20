import type { MigrationInterface, QueryRunner } from 'typeorm';

// J5.3 (ADR-0021) : liste de localités modifiable par l'administrateur, initialisée avec celles de la fiche terrain.
// Table de référence indépendante : aucune enquête n'y est liée, la localité d'une enquête reste un texte libre.
export class Localities1763700000000 implements MigrationInterface {
  name = 'Localities1763700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE localities (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(160) NOT NULL CHECK (btrim(name) <> ''),
        position integer NOT NULL DEFAULT 0 CHECK (position BETWEEN 0 AND 10000),
        active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX uq_localities_name ON localities (lower(name));
      INSERT INTO localities (name, position) VALUES ('Bangangté', 0), ('Bazou', 1), ('Banekane', 2), ('Banngoulap', 3);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS localities;');
  }
}
