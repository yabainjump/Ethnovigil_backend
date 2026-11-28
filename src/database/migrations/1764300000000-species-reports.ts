import type { MigrationInterface, QueryRunner } from 'typeorm';

// J8.1 (ADR-0030) : rapports scientifiques par plante. Chaque version est archivée : l'instantané des données (JSON),
// le PDF et le CSV vivent dans le stockage privé avec leur empreinte. Une version validée ne change plus jamais ;
// la validation refait le PDF et le CSV depuis le même instantané, avec le tampon du réviseur.
export class SpeciesReports1764300000000 implements MigrationInterface {
  name = 'SpeciesReports1764300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE species_reports (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE RESTRICT,
        version integer NOT NULL CHECK (version > 0),
        status varchar(16) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'validated', 'rejected')),
        format varchar(40) NOT NULL,
        generated_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        generated_at timestamptz NOT NULL DEFAULT now(),
        summary jsonb NOT NULL DEFAULT '{}'::jsonb,
        data_object_key varchar(300) NOT NULL, data_sha256 char(64) NOT NULL, data_bytes integer NOT NULL,
        pdf_object_key varchar(300) NOT NULL, pdf_sha256 char(64) NOT NULL, pdf_bytes integer NOT NULL,
        csv_object_key varchar(300) NOT NULL, csv_sha256 char(64) NOT NULL, csv_bytes integer NOT NULL,
        reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at timestamptz,
        review_note varchar(1000) NOT NULL DEFAULT '',
        UNIQUE (species_id, version),
        CONSTRAINT species_reports_review_consistency CHECK ((status = 'draft') = (reviewed_at IS NULL))
      );
      CREATE INDEX idx_species_reports_species ON species_reports (species_id, version DESC);
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS species_reports');
  }
}
