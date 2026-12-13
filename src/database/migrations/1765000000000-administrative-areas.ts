import type { MigrationInterface, QueryRunner } from 'typeorm';
import { AREA_KINDS, sqlList } from '../../localities/area-kinds.js';

/**
 * Découpage administratif en cascade (ADR-0021 amendé). Migration additive sur la table `localities`, qui garde
 * son nom : la renommer casserait l'adresse `/api/v1/localities` et le cache des téléphones sans rien apporter.
 *
 * L'unicité change de forme. Elle portait sur le nom seul, ce qui interdisait qu'un arrondissement et son
 * chef-lieu portent le même nom — or c'est le cas de Bangangté. Elle porte désormais sur le niveau, le parent et
 * le nom. Les lignes existantes deviennent des localités sans parent : exact tant que personne ne les rattache.
 */
export class AdministrativeAreas1765000000000 implements MigrationInterface {
  name = 'AdministrativeAreas1765000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE localities
        ADD COLUMN kind varchar(16) NOT NULL DEFAULT 'locality' CHECK (kind IN (${sqlList(AREA_KINDS)})),
        ADD COLUMN parent_id uuid REFERENCES localities(id) ON DELETE RESTRICT,
        ADD CONSTRAINT localities_region_has_no_parent CHECK (kind <> 'region' OR parent_id IS NULL);

      DROP INDEX IF EXISTS uq_localities_name;
      CREATE UNIQUE INDEX uq_localities_name ON localities (kind, lower(name), coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid));
      CREATE INDEX idx_localities_parent ON localities (parent_id) WHERE parent_id IS NOT NULL;
    `);

    // Découpage du terrain d'enquête. Les dix régions du Cameroun, puis le seul département documenté ici, le Ndé,
    // et ses quatre arrondissements. Les localités déjà saisies ne sont pas rattachées : qui dépend de quoi se
    // décide depuis la console, pas par une migration qui devinerait.
    await queryRunner.query(`
      INSERT INTO localities (name, position, kind) VALUES
        ('Adamaoua', 0, 'region'), ('Centre', 1, 'region'), ('Est', 2, 'region'), ('Extrême-Nord', 3, 'region'),
        ('Littoral', 4, 'region'), ('Nord', 5, 'region'), ('Nord-Ouest', 6, 'region'), ('Ouest', 7, 'region'),
        ('Sud', 8, 'region'), ('Sud-Ouest', 9, 'region')
      ON CONFLICT DO NOTHING;

      INSERT INTO localities (name, position, kind, parent_id)
        SELECT 'Ndé', 0, 'department', id FROM localities WHERE kind = 'region' AND name = 'Ouest'
      ON CONFLICT DO NOTHING;

      INSERT INTO localities (name, position, kind, parent_id)
        SELECT value, ordinality - 1, 'subdivision', department.id
          FROM localities AS department,
               unnest(ARRAY['Bangangté', 'Bazou', 'Tonga', 'Bassamba']) WITH ORDINALITY AS arrondissement(value, ordinality)
         WHERE department.kind = 'department' AND department.name = 'Ndé'
      ON CONFLICT DO NOTHING;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Les lignes posées ci-dessus sont retirées, mais jamais les localités saisies par l'équipe.
    await queryRunner.query(`
      DELETE FROM localities WHERE kind IN ('subdivision', 'department', 'region');
      DROP INDEX IF EXISTS idx_localities_parent;
      DROP INDEX IF EXISTS uq_localities_name;
      ALTER TABLE localities
        DROP CONSTRAINT IF EXISTS localities_region_has_no_parent,
        DROP COLUMN IF EXISTS parent_id,
        DROP COLUMN IF EXISTS kind;
      CREATE UNIQUE INDEX uq_localities_name ON localities (lower(name));
    `);
  }
}
