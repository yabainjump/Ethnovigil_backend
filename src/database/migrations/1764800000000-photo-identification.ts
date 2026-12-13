import type { MigrationInterface, QueryRunner } from 'typeorm';

// ADR-0035 (J11) : identification assistée d'une plante à partir d'une photo.
//
// Ce que cette migration pose, et pourquoi :
//
// 1. `photo_identifications` — la traçabilité exigée par le point 10. Chaque analyse garde le fournisseur, le
//    modèle, sa version, la date, l'empreinte de l'image **telle qu'elle a été envoyée** (donc après nettoyage,
//    pas celle du fichier d'origine), l'identifiant de la réponse et le demandeur. On doit pouvoir savoir, plus
//    tard, quelles identifications du jeu de données ont commencé par une suggestion de machine.
//
// 2. `observations.ai_photo_consent` — le point 14. L'accord du répondant est demandé observation par observation,
//    et son absence rend la fonction absente de l'écran. Le défaut est donc `false` : une observation déjà
//    collectée, pour laquelle personne n'a rien demandé à personne, n'ouvre aucune photo à l'envoi. Un défaut qui
//    ouvrirait la fonction aurait fait sortir des photos sur lesquelles aucun accord n'a été recueilli.
//
// 3. `identification_proposals.photo_identification_id` — le lien facultatif annoncé dans les conséquences de
//    l'ADR. Facultatif parce qu'une proposition humaine n'en a pas, et `ON DELETE SET NULL` parce qu'effacer une
//    analyse ne doit jamais effacer la proposition qu'un réviseur a tranchée.
//
// 4. Les bornes du point 13 dans `insilico_settings`, avec des compteurs **encore distincts** de ceux de l'aide
//    documentaire (ADR-0034, point 9) : une analyse de photo et une demande documentaire ne coûtent pas la même
//    chose et ne servent pas les mêmes personnes — l'une est ouverte aux collecteurs, l'autre aux réviseurs.
//
// Migration additive : aucune colonne n'est supprimée, aucune valeur existante n'est touchée.
export class PhotoIdentification1764800000000 implements MigrationInterface {
  name = 'PhotoIdentification1764800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS photo_identifications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        photo_id uuid NOT NULL REFERENCES botanical_photos(id) ON DELETE CASCADE,
        observation_id uuid NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
        status varchar(16) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'running', 'completed', 'failed')),
        provider varchar(32) NOT NULL,
        model varchar(120) NOT NULL,
        model_version varchar(120) NOT NULL DEFAULT '',
        response_id varchar(160) NOT NULL DEFAULT '',
        -- Empreinte et taille de ce qui est **réellement parti**, une fois les métadonnées retirées.
        sent_sha256 varchar(64) NOT NULL DEFAULT '' CHECK (sent_sha256 = '' OR sent_sha256 ~ '^[0-9a-f]{64}$'),
        sent_bytes integer NOT NULL DEFAULT 0 CHECK (sent_bytes >= 0),
        -- Les segments retirés avant l'envoi, par leur nom : « APP1 », « eXIf »… jamais leur contenu.
        removed_metadata jsonb NOT NULL DEFAULT '[]'::jsonb,
        -- Le niveau rendu, en mots et dans une liste fermée (point 4). Vide tant que l'analyse n'a pas abouti.
        level varchar(32) NOT NULL DEFAULT ''
          CHECK (level IN ('', 'hypothese_a_verifier', 'plusieurs_genres_possibles', 'photo_insuffisante')),
        note text NOT NULL DEFAULT '',
        -- Les candidats rendus par le modèle, au plus cinq, sans aucun pourcentage (points 3 et 4).
        candidates jsonb NOT NULL DEFAULT '[]'::jsonb,
        -- Combien le serveur en a écartés : un nombre qui monte signale un modèle qui contourne la consigne.
        discarded_count integer NOT NULL DEFAULT 0 CHECK (discarded_count >= 0),
        safe_message text NOT NULL DEFAULT '',
        attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        requested_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        finished_at timestamptz
      )`);
    // Une analyse à la fois par photo : relancer la même photo pendant qu'elle est en file ne ferait que payer deux
    // fois la même réponse.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS photo_identifications_active_idx
        ON photo_identifications (photo_id) WHERE status IN ('pending', 'running')`);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS photo_identifications_requester_idx
        ON photo_identifications (requested_by, created_at DESC)`);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS photo_identifications_observation_idx
        ON photo_identifications (observation_id, created_at DESC)`);

    await queryRunner.query(`
      ALTER TABLE observations
        ADD COLUMN IF NOT EXISTS ai_photo_consent boolean NOT NULL DEFAULT false`);

    await queryRunner.query(`
      ALTER TABLE identification_proposals
        ADD COLUMN IF NOT EXISTS photo_identification_id uuid
          REFERENCES photo_identifications(id) ON DELETE SET NULL`);

    // Dix par jour (point 13) ; une analyse à la fois par personne, parce que l'appel est long et qu'une rafale ne
    // ferait que multiplier la facture sans aider l'enquêteur devant sa plante.
    await queryRunner.query(`
      ALTER TABLE insilico_settings
        ADD COLUMN IF NOT EXISTS max_active_photo_per_user integer NOT NULL DEFAULT 1
          CHECK (max_active_photo_per_user BETWEEN 1 AND 10),
        ADD COLUMN IF NOT EXISTS max_daily_photo_per_user integer NOT NULL DEFAULT 10
          CHECK (max_daily_photo_per_user BETWEEN 1 AND 100)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE insilico_settings
        DROP COLUMN IF EXISTS max_daily_photo_per_user,
        DROP COLUMN IF EXISTS max_active_photo_per_user`);
    await queryRunner.query(`
      ALTER TABLE identification_proposals DROP COLUMN IF EXISTS photo_identification_id`);
    await queryRunner.query('ALTER TABLE observations DROP COLUMN IF EXISTS ai_photo_consent');
    await queryRunner.query('DROP INDEX IF EXISTS photo_identifications_observation_idx');
    await queryRunner.query('DROP INDEX IF EXISTS photo_identifications_requester_idx');
    await queryRunner.query('DROP INDEX IF EXISTS photo_identifications_active_idx');
    await queryRunner.query('DROP TABLE IF EXISTS photo_identifications');
  }
}
