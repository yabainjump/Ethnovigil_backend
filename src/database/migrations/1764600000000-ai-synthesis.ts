import type { MigrationInterface, QueryRunner } from 'typeorm';

// J10, second livrable (ADR-0034, points 1, 10 et 14) : synthèse par plante.
//
// Une seule table. La synthèse ne crée aucune donnée scientifique : elle organise des affirmations qu'un réviseur
// a déjà acceptées, et n'entre dans un rapport qu'après avoir été acceptée elle-même (point 10). `review_status`
// est donc distinct de `status` : le premier dit ce qu'un humain a décidé, le second où en est l'exécution.
//
// Le texte produit est conservé ici, pas dans `documentary_assertions` : une synthèse n'est pas une affirmation
// documentaire, elle n'a ni source unique ni passage unique, et la confondre avec une affirmation la ferait entrer
// dans les comparaisons terrain/littérature de J6.2, où elle n'a rien à faire.
export class AiSynthesis1764600000000 implements MigrationInterface {
  name = 'AiSynthesis1764600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE ai_syntheses (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        species_id uuid NOT NULL REFERENCES botanical_species(id) ON DELETE CASCADE,
        status varchar(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'running', 'completed', 'failed')),
        review_status varchar(16) NOT NULL DEFAULT 'pending'
          CHECK (review_status IN ('pending', 'accepted', 'rejected')),
        provider varchar(24) NOT NULL CHECK (provider IN ('anthropic', 'openrouter')),
        model varchar(120) NOT NULL,
        model_version varchar(120) NOT NULL DEFAULT '',
        response_id varchar(160) NOT NULL DEFAULT '',
        input_sha256 char(64) NOT NULL,
        input_chars integer NOT NULL DEFAULT 0 CHECK (input_chars >= 0),
        -- Les sections retenues, chacune avec les passages qu'elle cite : [{section, text, quotedPassages}].
        sections jsonb NOT NULL DEFAULT '[]'::jsonb,
        -- Ce que les affirmations acceptées couvrent et ce qu'elles laissent de côté : un comptage du serveur.
        coverage jsonb NOT NULL DEFAULT '{}'::jsonb,
        assertion_count integer NOT NULL DEFAULT 0 CHECK (assertion_count >= 0),
        metabolite_count integer NOT NULL DEFAULT 0 CHECK (metabolite_count >= 0),
        discarded_count integer NOT NULL DEFAULT 0 CHECK (discarded_count >= 0),
        safe_message text NOT NULL DEFAULT '',
        requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        reviewed_by uuid REFERENCES users(id) ON DELETE RESTRICT,
        reviewed_at timestamptz,
        review_note text NOT NULL DEFAULT '',
        created_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        finished_at timestamptz,
        -- Une décision de réviseur porte toujours un auteur et une date, ou aucun des deux.
        CONSTRAINT ai_syntheses_review_complete CHECK (
          (review_status = 'pending' AND reviewed_by IS NULL AND reviewed_at IS NULL)
          OR (review_status <> 'pending' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)))`);
    // Une seule synthèse à la fois par espèce : relancer pendant qu'elle tourne doublerait le texte à relire,
    // pour le même coût.
    await queryRunner.query(`
      CREATE UNIQUE INDEX ai_syntheses_active_idx ON ai_syntheses (species_id)
        WHERE status IN ('pending', 'running')`);
    await queryRunner.query(`
      CREATE INDEX ai_syntheses_species_idx ON ai_syntheses (species_id, created_at DESC)`);
    // Le rapport cherche la dernière synthèse acceptée de l'espèce : cet index sert cette lecture précise.
    await queryRunner.query(`
      CREATE INDEX ai_syntheses_accepted_idx ON ai_syntheses (species_id, reviewed_at DESC)
        WHERE review_status = 'accepted' AND status = 'completed'`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS ai_syntheses');
  }
}
