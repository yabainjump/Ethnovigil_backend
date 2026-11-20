import type { MigrationInterface, QueryRunner } from 'typeorm';
import { AGE_GROUPS, AGE_LIMITS, AGE_UNITS } from '../../observations/age-groups.js';
import {
  BODY_SYSTEMS, DOSE_COMPARISONS, EVENT_EVOLUTIONS, HARVEST_PLACES, HARVEST_SEASONS, INFORMANT_PROFILES,
  KNOWLEDGE_ANSWERS, MAX_INTAKES, MAX_TREATMENT_DAYS, MIXTURE_FREQUENCIES, MIXTURE_STATUSES, MIXTURE_SUBSTANCES, ONSET_CATEGORIES,
  SEXES, YES_NO_UNKNOWN, sqlList,
} from '../../observations/field-vocabulary.js';

const subset = (column: string, values: readonly string[]) => `CHECK (${column} <@ ARRAY[${sqlList(values)}]::text[])`;

// J5.3 (ADR-0021) : fiche d'enquête terrain. Migration additive : colonnes, contraintes et index ajoutés; la contrainte
// de l'évolution est élargie aux nouvelles valeurs. Aucune donnée existante n'est modifiée : seule la nouvelle colonne
// body_systems est initialisée à partir de body_system, conservé tel quel.
export class FieldSheet1763600000000 implements MigrationInterface {
  name = 'FieldSheet1763600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE observations
        ADD COLUMN form_number varchar(40) NOT NULL DEFAULT '',
        ADD COLUMN harvest_places text[] NOT NULL DEFAULT '{}' ${subset('harvest_places', HARVEST_PLACES)},
        ADD COLUMN harvest_village varchar(200) NOT NULL DEFAULT '',
        ADD COLUMN harvest_season varchar(16) NOT NULL DEFAULT 'unknown' CHECK (harvest_season IN (${sqlList(HARVEST_SEASONS)})),
        ADD COLUMN harvest_month smallint CHECK (harvest_month BETWEEN 1 AND 12);
      CREATE UNIQUE INDEX uq_observations_form_number ON observations (survey_id, lower(form_number))
        WHERE form_number <> '' AND deleted_at IS NULL;

      ALTER TABLE information_sources
        ADD COLUMN informant_profile varchar(24) NOT NULL DEFAULT 'unknown' CHECK (informant_profile IN (${sqlList(INFORMANT_PROFILES)})),
        ADD COLUMN informant_sex varchar(16) NOT NULL DEFAULT 'unknown' CHECK (informant_sex IN (${sqlList(SEXES)})),
        ADD COLUMN informant_age_years smallint CHECK (informant_age_years BETWEEN 0 AND ${AGE_LIMITS.years}),
        ADD COLUMN informant_age_group varchar(16) NOT NULL DEFAULT 'unknown' CHECK (informant_age_group IN (${sqlList(AGE_GROUPS)})),
        ADD COLUMN pregnancy_advice varchar(16) NOT NULL DEFAULT 'not-asked' CHECK (pregnancy_advice IN (${sqlList(KNOWLEDGE_ANSWERS)})),
        ADD COLUMN pregnancy_advice_plants varchar(500) NOT NULL DEFAULT '',
        ADD COLUMN child_advice varchar(16) NOT NULL DEFAULT 'not-asked' CHECK (child_advice IN (${sqlList(KNOWLEDGE_ANSWERS)})),
        ADD COLUMN child_advice_plants varchar(500) NOT NULL DEFAULT '';

      ALTER TABLE ethnobotanical_uses
        ADD COLUMN mixture_status varchar(16) NOT NULL DEFAULT 'unknown' CHECK (mixture_status IN (${sqlList(MIXTURE_STATUSES)})),
        ADD COLUMN mixture_plants varchar(500) NOT NULL DEFAULT '',
        ADD COLUMN mixture_substances text[] NOT NULL DEFAULT '{}' ${subset('mixture_substances', MIXTURE_SUBSTANCES)},
        ADD COLUMN mixture_frequency varchar(16) NOT NULL DEFAULT 'unknown' CHECK (mixture_frequency IN (${sqlList(MIXTURE_FREQUENCIES)}));

      ALTER TABLE adverse_events
        ADD COLUMN body_systems text[] NOT NULL DEFAULT '{}' ${subset('body_systems', BODY_SYSTEMS)},
        ADD COLUMN onset_category varchar(16) NOT NULL DEFAULT 'unknown' CHECK (onset_category IN (${sqlList(ONSET_CATEGORIES)})),
        ADD COLUMN dose_at_event varchar(200) NOT NULL DEFAULT '',
        ADD COLUMN dose_comparison varchar(16) NOT NULL DEFAULT 'unknown' CHECK (dose_comparison IN (${sqlList(DOSE_COMPARISONS)})),
        ADD COLUMN intakes_before_event integer CHECK (intakes_before_event BETWEEN 0 AND ${MAX_INTAKES}),
        ADD COLUMN treatment_duration_days integer CHECK (treatment_duration_days BETWEEN 0 AND ${MAX_TREATMENT_DAYS}),
        ADD COLUMN patient_age_value integer CHECK (patient_age_value BETWEEN 0 AND ${Math.max(...Object.values(AGE_LIMITS))}),
        ADD COLUMN patient_age_unit varchar(8) NOT NULL DEFAULT 'years' CHECK (patient_age_unit IN (${sqlList(AGE_UNITS)})),
        ADD COLUMN patient_age_group varchar(16) NOT NULL DEFAULT 'unknown' CHECK (patient_age_group IN (${sqlList(AGE_GROUPS)})),
        ADD COLUMN pregnancy varchar(16) NOT NULL DEFAULT 'unknown' CHECK (pregnancy IN (${sqlList(YES_NO_UNKNOWN)})),
        ADD COLUMN pregnancy_month smallint CHECK (pregnancy_month BETWEEN 1 AND 9),
        ADD COLUMN breastfeeding varchar(16) NOT NULL DEFAULT 'unknown' CHECK (breastfeeding IN (${sqlList(YES_NO_UNKNOWN)})),
        ADD CONSTRAINT adverse_events_pregnancy_month_requires_pregnancy CHECK (pregnancy_month IS NULL OR pregnancy = 'yes'),
        DROP CONSTRAINT IF EXISTS adverse_events_evolution_check,
        ADD CONSTRAINT adverse_events_evolution_check CHECK (evolution IN (${sqlList(EVENT_EVOLUTIONS)}));

      -- Les manifestations J5 gardent leur système unique; il devient la liste d'un élément.
      UPDATE adverse_events SET body_systems = ARRAY[body_system] WHERE body_system <> 'unclassified' AND body_systems = '{}';
      CREATE INDEX idx_adverse_events_body_systems ON adverse_events USING gin (body_systems);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_adverse_events_body_systems;
      ALTER TABLE adverse_events DROP CONSTRAINT IF EXISTS adverse_events_evolution_check,
        ADD CONSTRAINT adverse_events_evolution_check CHECK (evolution IN ('resolved','improving','persisting','worsening','unknown')) NOT VALID,
        DROP CONSTRAINT IF EXISTS adverse_events_pregnancy_month_requires_pregnancy,
        DROP COLUMN IF EXISTS breastfeeding, DROP COLUMN IF EXISTS pregnancy_month, DROP COLUMN IF EXISTS pregnancy,
        DROP COLUMN IF EXISTS patient_age_group, DROP COLUMN IF EXISTS patient_age_unit, DROP COLUMN IF EXISTS patient_age_value,
        DROP COLUMN IF EXISTS treatment_duration_days, DROP COLUMN IF EXISTS intakes_before_event, DROP COLUMN IF EXISTS dose_comparison,
        DROP COLUMN IF EXISTS dose_at_event, DROP COLUMN IF EXISTS onset_category, DROP COLUMN IF EXISTS body_systems;
      ALTER TABLE ethnobotanical_uses DROP COLUMN IF EXISTS mixture_frequency,
        DROP COLUMN IF EXISTS mixture_substances, DROP COLUMN IF EXISTS mixture_plants, DROP COLUMN IF EXISTS mixture_status;
      ALTER TABLE information_sources DROP COLUMN IF EXISTS child_advice_plants, DROP COLUMN IF EXISTS child_advice,
        DROP COLUMN IF EXISTS pregnancy_advice_plants, DROP COLUMN IF EXISTS pregnancy_advice, DROP COLUMN IF EXISTS informant_age_group,
        DROP COLUMN IF EXISTS informant_age_years, DROP COLUMN IF EXISTS informant_sex, DROP COLUMN IF EXISTS informant_profile;
      DROP INDEX IF EXISTS uq_observations_form_number;
      ALTER TABLE observations DROP COLUMN IF EXISTS harvest_month, DROP COLUMN IF EXISTS harvest_season,
        DROP COLUMN IF EXISTS harvest_village, DROP COLUMN IF EXISTS harvest_places, DROP COLUMN IF EXISTS form_number;
    `);
  }
}
