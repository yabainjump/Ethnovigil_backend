import type { MigrationInterface, QueryRunner } from 'typeorm';

// Point 9 de l'ADR-0034 : « un quota par utilisateur réutilise le mécanisme de `insilico_settings` plutôt que d'en
// créer un autre ». Deux colonnes y sont donc ajoutées, et non une table ni un écran de plus.
//
// Pourquoi des compteurs propres, et non les deux colonnes existantes : une analyse in silico consomme le CPU du
// serveur de calcul, un appel d'IA consomme de l'argent chez un fournisseur. Partager les mêmes valeurs ferait
// qu'une analyse phytochimique en cours empêcherait une extraction documentaire, ce qui n'a aucun sens pour la
// personne qui travaille. Même table, même écran, même verrou, compteurs distincts.
//
// Migration additive : aucune colonne n'est supprimée, aucune valeur existante n'est touchée.
export class AiQuota1764700000000 implements MigrationInterface {
  name = 'AiQuota1764700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // Défaut à 1 appel simultané : l'appel distant est long, et deux appels lancés par la même personne sur la même
    // plante ne font que doubler la facture et le travail de revue.
    await queryRunner.query(`
      ALTER TABLE insilico_settings
        ADD COLUMN IF NOT EXISTS max_active_ai_per_user integer NOT NULL DEFAULT 1
          CHECK (max_active_ai_per_user BETWEEN 1 AND 20),
        ADD COLUMN IF NOT EXISTS max_daily_ai_per_user integer NOT NULL DEFAULT 20
          CHECK (max_daily_ai_per_user BETWEEN 1 AND 500)`);
    // Le quota se compte sur les demandes d'une personne, par fenêtre de 24 heures : ces deux index servent
    // exactement cette lecture, faite avant chaque mise en file.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS ai_extractions_requester_idx ON ai_extractions (requested_by, created_at DESC)`);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS ai_syntheses_requester_idx ON ai_syntheses (requested_by, created_at DESC)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX IF EXISTS ai_syntheses_requester_idx');
    await queryRunner.query('DROP INDEX IF EXISTS ai_extractions_requester_idx');
    await queryRunner.query(`
      ALTER TABLE insilico_settings
        DROP COLUMN IF EXISTS max_daily_ai_per_user,
        DROP COLUMN IF EXISTS max_active_ai_per_user`);
  }
}
