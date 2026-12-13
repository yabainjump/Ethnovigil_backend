import type { MigrationInterface, QueryRunner } from 'typeorm';
import { DOSE_UNITS, MAX_DOSE_AMOUNT, sqlList } from '../../observations/field-vocabulary.js';

// Unités de dose du terrain (ADR-0021 amendé). Migration additive : quatre colonnes ajoutées, aucune supprimée.
// `plant_quantity` et `prepared_quantity` quittent la saisie mais restent en base et dans les exports : ce qui a
// déjà été recueilli n'est pas effacé par un changement d'écran.
export class DoseUnits1764900000000 implements MigrationInterface {
  name = 'DoseUnits1764900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE ethnobotanical_uses
        ADD COLUMN administered_amount double precision CHECK (administered_amount >= 0 AND administered_amount <= ${MAX_DOSE_AMOUNT}),
        ADD COLUMN administered_unit varchar(24) NOT NULL DEFAULT 'unknown' CHECK (administered_unit IN (${sqlList(DOSE_UNITS)}));

      ALTER TABLE adverse_events
        ADD COLUMN dose_at_event_amount double precision CHECK (dose_at_event_amount >= 0 AND dose_at_event_amount <= ${MAX_DOSE_AMOUNT}),
        ADD COLUMN dose_at_event_unit varchar(24) NOT NULL DEFAULT 'unknown' CHECK (dose_at_event_unit IN (${sqlList(DOSE_UNITS)}));
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE ethnobotanical_uses
        DROP COLUMN IF EXISTS administered_amount, DROP COLUMN IF EXISTS administered_unit;
      ALTER TABLE adverse_events
        DROP COLUMN IF EXISTS dose_at_event_amount, DROP COLUMN IF EXISTS dose_at_event_unit;
    `);
  }
}
