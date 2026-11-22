import type { MigrationInterface, QueryRunner } from 'typeorm';

// J7 (ADR-0022, ADR-0026) : moteur phytochimique. Tables additives, côté serveur, reliées au catalogue botanique.
// - lotus_* : copie locale d'une version figée de LOTUS (Zenodo), importée par le programme de calcul après contrôle
//   des empreintes. Aucune requête en direct à Wikidata pendant une analyse : le résultat est reproductible.
// - metabolites / species_metabolite_evidence : structures validées par RDKit et relations plante–métabolite, chacune
//   avec sa source, son niveau de preuve et sa revue humaine. Rien n'est « accepté » sans décision d'un réviseur.
// - insilico_analyses : jobs pris par le worker Python (FOR UPDATE SKIP LOCKED), sans port public.
export class Phytochemistry1764000000000 implements MigrationInterface {
  name = 'Phytochemistry1764000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE lotus_releases (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        version varchar(32) NOT NULL UNIQUE,
        doi varchar(100) NOT NULL,
        license varchar(40) NOT NULL,
        source_url text NOT NULL,
        files jsonb NOT NULL DEFAULT '[]'::jsonb,
        occurrence_count integer NOT NULL DEFAULT 0,
        structure_count integer NOT NULL DEFAULT 0,
        importer_version varchar(40) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'importing' CHECK (status IN ('importing','ready','failed')),
        imported_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE lotus_structures (
        release_id uuid NOT NULL REFERENCES lotus_releases(id) ON DELETE CASCADE,
        inchikey varchar(64) NOT NULL,
        wikidata varchar(64), inchi text, smiles text, smiles_2d text, formula varchar(200),
        exact_mass double precision, xlogp double precision, pubchem_cid varchar(200),
        name_iupac text, name_traditional text,
        np_pathway text, np_superclass text, np_class text,
        cf_superclass text, cf_class text, cf_direct_parent text,
        PRIMARY KEY (release_id, inchikey)
      );
      CREATE TABLE lotus_occurrences (
        release_id uuid NOT NULL REFERENCES lotus_releases(id) ON DELETE CASCADE,
        inchikey varchar(64) NOT NULL,
        organism_name text NOT NULL,
        organism_wikidata varchar(64),
        reference_doi text,
        reference_wikidata varchar(64),
        manual_validation varchar(32)
      );
      CREATE INDEX idx_lotus_occurrences_organism ON lotus_occurrences (release_id, lower(organism_name));

      CREATE TABLE insilico_settings (
        id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        max_active_per_user integer NOT NULL DEFAULT 1 CHECK (max_active_per_user BETWEEN 1 AND 20),
        max_daily_per_user integer NOT NULL DEFAULT 10 CHECK (max_daily_per_user BETWEEN 1 AND 500),
        updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO insilico_settings DEFAULT VALUES;

      CREATE TABLE insilico_analyses (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        kind varchar(32) NOT NULL CHECK (kind IN ('phytochemistry','manual_metabolite')),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE RESTRICT,
        status varchar(24) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','running','awaiting_validation','completed','failed','cancelled')),
        requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        parameters jsonb NOT NULL DEFAULT '{}'::jsonb,
        input_sha256 char(64),
        tool_versions jsonb NOT NULL DEFAULT '{}'::jsonb,
        progress jsonb NOT NULL DEFAULT '{}'::jsonb,
        result_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
        cancel_requested boolean NOT NULL DEFAULT false,
        error_code varchar(80),
        safe_message varchar(500),
        worker_id varchar(120),
        attempts integer NOT NULL DEFAULT 0,
        heartbeat_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        finished_at timestamptz,
        validated_by uuid REFERENCES users(id) ON DELETE SET NULL,
        validated_at timestamptz
      );
      CREATE UNIQUE INDEX uq_insilico_active_phytochemistry ON insilico_analyses (species_id)
        WHERE kind = 'phytochemistry' AND status IN ('pending','running');
      CREATE INDEX idx_insilico_queue ON insilico_analyses (created_at) WHERE status = 'pending';
      CREATE INDEX idx_insilico_species ON insilico_analyses (species_id, created_at DESC);
      CREATE INDEX idx_insilico_requester ON insilico_analyses (requested_by, created_at DESC);

      CREATE TABLE metabolites (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        inchikey varchar(27) NOT NULL UNIQUE CHECK (inchikey ~ '^[A-Z]{14}-[A-Z]{10}-[A-Z]$'),
        preferred_name text NOT NULL DEFAULT '',
        iupac_name text NOT NULL DEFAULT '',
        molecular_formula varchar(200) NOT NULL,
        exact_mass numeric(14,6),
        canonical_smiles text NOT NULL,
        inchi text,
        pubchem_cid integer CHECK (pubchem_cid > 0),
        wikidata_id varchar(32),
        np_pathway text NOT NULL DEFAULT '',
        np_superclass text NOT NULL DEFAULT '',
        np_class text NOT NULL DEFAULT '',
        classyfire_class text NOT NULL DEFAULT '',
        structure_source varchar(16) NOT NULL CHECK (structure_source IN ('lotus','pubchem')),
        rdkit_version varchar(32) NOT NULL,
        structure_warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );

      CREATE TABLE species_metabolite_evidence (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE RESTRICT,
        metabolite_id uuid NOT NULL REFERENCES metabolites(id) ON DELETE RESTRICT,
        evidence_level varchar(16) NOT NULL CHECK (evidence_level IN ('reported','identified','quantified')),
        source varchar(16) NOT NULL CHECK (source IN ('lotus','manual')),
        lotus_release_id uuid REFERENCES lotus_releases(id) ON DELETE RESTRICT,
        matched_name text NOT NULL DEFAULT '',
        match_kind varchar(40) NOT NULL DEFAULT 'accepted_name',
        reference_doi varchar(255),
        reference_wikidata varchar(64),
        reference_checked boolean NOT NULL DEFAULT false,
        plant_part varchar(120) NOT NULL DEFAULT '',
        extract_type varchar(120) NOT NULL DEFAULT '',
        method varchar(200) NOT NULL DEFAULT '',
        note varchar(1000) NOT NULL DEFAULT '',
        review_status varchar(16) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','accepted','rejected')),
        reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at timestamptz,
        review_note varchar(1000) NOT NULL DEFAULT '',
        analysis_id uuid REFERENCES insilico_analyses(id) ON DELETE SET NULL,
        created_by uuid REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT species_metabolite_evidence_has_reference CHECK (reference_doi IS NOT NULL OR reference_wikidata IS NOT NULL),
        CONSTRAINT species_metabolite_evidence_lotus_release CHECK (source <> 'lotus' OR lotus_release_id IS NOT NULL)
      );
      CREATE UNIQUE INDEX uq_species_metabolite_evidence ON species_metabolite_evidence
        (species_id, metabolite_id, source, coalesce(lower(reference_doi), ''), coalesce(reference_wikidata, ''));
      CREATE INDEX idx_species_metabolite_evidence_review ON species_metabolite_evidence (species_id, review_status);
      CREATE INDEX idx_species_metabolite_evidence_analysis ON species_metabolite_evidence (analysis_id) WHERE review_status = 'pending';
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS species_metabolite_evidence;
      DROP TABLE IF EXISTS metabolites;
      DROP TABLE IF EXISTS insilico_analyses;
      DROP TABLE IF EXISTS insilico_settings;
      DROP TABLE IF EXISTS lotus_occurrences;
      DROP TABLE IF EXISTS lotus_structures;
      DROP TABLE IF EXISTS lotus_releases;
    `);
  }
}
