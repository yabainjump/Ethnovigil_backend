import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { quotaError } from '../insilico/insilico.service.js';

/**
 * Point 9 de l'ADR-0034 : le quota par utilisateur de la couche IA.
 *
 * Il réutilise le mécanisme de `insilico_settings` — même table de réglages, même écran d'administration, même
 * verrou transactionnel — avec des compteurs propres, parce qu'une analyse in silico dépense du CPU et un appel
 * d'IA dépense de l'argent.
 *
 * Extractions et synthèses sont comptées **ensemble** : ce qui doit être borné est la dépense, pas le type
 * d'appel. La décision elle-même vient de `quotaError`, la fonction pure déjà écrite et déjà testée pour J7.
 *
 * Ce fichier contient du SQL, donc il est relu par `ai-whitelist.spec.ts` comme les deux services : aucune table
 * d'enquête ne peut y entrer sans faire échouer la suite.
 */
export interface AiQuota {
  maxActivePerUser: number;
  maxDailyPerUser: number;
  active: number;
  daily: number;
}

@Injectable()
export class AiQuotaService {
  constructor(private readonly db: DataSource) {}

  /** Les deux bornes réglées par l'administrateur, et ce que la personne a déjà consommé. */
  async quota(userId: string, manager: DataSource | EntityManager = this.db): Promise<AiQuota> {
    const [settings, usage] = await Promise.all([this.settings(manager), this.usage(userId, manager)]);
    return { ...settings, ...usage };
  }

  async settings(manager: DataSource | EntityManager = this.db): Promise<{ maxActivePerUser: number; maxDailyPerUser: number }> {
    const rows = await manager.query<Array<{ maxActivePerUser: number; maxDailyPerUser: number }>>(
      `SELECT max_active_ai_per_user AS "maxActivePerUser", max_daily_ai_per_user AS "maxDailyPerUser"
         FROM insilico_settings WHERE id = 1`,
    );
    // Mêmes valeurs de repli que la migration : une ligne de réglages effacée ne doit pas lever la borne.
    const row = rows[0];
    return {
      maxActivePerUser: Number(row?.maxActivePerUser ?? 1),
      maxDailyPerUser: Number(row?.maxDailyPerUser ?? 20),
    };
  }

  /**
   * Ce que cette personne a en cours, et ce qu'elle a demandé depuis 24 heures, extractions et synthèses
   * additionnées. Un échec compte : il a coûté un appel, ou au moins une tentative.
   */
  async usage(userId: string, manager: DataSource | EntityManager = this.db): Promise<{ active: number; daily: number }> {
    const rows = await manager.query<Array<{ active: number; daily: number }>>(
      `SELECT (SELECT count(*) FROM ai_extractions WHERE requested_by = $1 AND status IN ('pending', 'running'))
            + (SELECT count(*) FROM ai_syntheses WHERE requested_by = $1 AND status IN ('pending', 'running')) AS active,
              (SELECT count(*) FROM ai_extractions WHERE requested_by = $1 AND created_at > now() - interval '24 hours')
            + (SELECT count(*) FROM ai_syntheses WHERE requested_by = $1 AND created_at > now() - interval '24 hours') AS daily`,
      [userId],
    );
    return { active: Number(rows[0]?.active ?? 0), daily: Number(rows[0]?.daily ?? 0) };
  }

  /**
   * Verrou transactionnel par personne : deux demandes simultanées ne peuvent pas franchir la borne ensemble.
   * Espace de nommage distinct de celui de J7, sans quoi lancer une analyse bloquerait une extraction.
   */
  async lockUser(manager: EntityManager, userId: string): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`ai:${userId}`]);
  }

  /**
   * Règle les deux bornes. Une route dédiée plutôt qu'un champ ajouté à celle de J7 : les deux quotas ne bornent
   * pas la même ressource, et étendre le contrat existant exposerait J7 à une régression pour rien.
   */
  async updateSettings(input: { maxActivePerUser: number; maxDailyPerUser: number }, actorId: string) {
    return this.db.transaction(async (manager) => {
      // Ligne unique posée par la migration de J7 ; recréée si elle a été effacée (base vidée, restauration partielle).
      await manager.query(
        `INSERT INTO insilico_settings (id, max_active_ai_per_user, max_daily_ai_per_user, updated_by, updated_at)
         VALUES (1, $1, $2, $3, now())
         ON CONFLICT (id) DO UPDATE SET max_active_ai_per_user = EXCLUDED.max_active_ai_per_user,
           max_daily_ai_per_user = EXCLUDED.max_daily_ai_per_user, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [input.maxActivePerUser, input.maxDailyPerUser, actorId],
      );
      await manager.query(
        `INSERT INTO audit_events (actor_id, entity_type, entity_id, action)
         VALUES ($1, 'insilico_settings', '00000000-0000-0000-0000-000000000001', 'ai_quota_updated')`,
        [actorId],
      );
      return this.settings(manager);
    });
  }

  /**
   * Prend le verrou, compte, et rend le motif de refus s'il y en a un. À appeler dans la transaction qui insère la
   * demande : hors transaction, le verrou serait relâché avant l'écriture et ne servirait à rien.
   */
  async refusalFor(manager: EntityManager, userId: string): Promise<string | null> {
    await this.lockUser(manager, userId);
    const [settings, usage] = [await this.settings(manager), await this.usage(userId, manager)];
    return quotaError(usage, settings, "demande(s) d'aide documentaire");
  }

  // --- J11 (ADR-0035), point 13 : l'identification par photo a ses propres bornes.
  //
  // Compteurs distincts de ceux de l'aide documentaire, dans la même table de réglages : les deux ne bornent pas
  // la même dépense et ne servent pas les mêmes personnes — l'une est ouverte aux collecteurs sur le terrain,
  // l'autre aux réviseurs devant un article. Mêmes mécanismes, mêmes replis, même verrou par personne.

  async photoQuota(userId: string, manager: DataSource | EntityManager = this.db): Promise<AiQuota> {
    const [settings, usage] = await Promise.all([this.photoSettings(manager), this.photoUsage(userId, manager)]);
    return { ...settings, ...usage };
  }

  async photoSettings(manager: DataSource | EntityManager = this.db): Promise<{ maxActivePerUser: number; maxDailyPerUser: number }> {
    const rows = await manager.query<Array<{ maxActivePerUser: number; maxDailyPerUser: number }>>(
      `SELECT max_active_photo_per_user AS "maxActivePerUser", max_daily_photo_per_user AS "maxDailyPerUser"
         FROM insilico_settings WHERE id = 1`,
    );
    const row = rows[0];
    // Replis identiques à ceux de la migration : dix par jour, une à la fois (point 13).
    return {
      maxActivePerUser: Number(row?.maxActivePerUser ?? 1),
      maxDailyPerUser: Number(row?.maxDailyPerUser ?? 10),
    };
  }

  async photoUsage(userId: string, manager: DataSource | EntityManager = this.db): Promise<{ active: number; daily: number }> {
    const rows = await manager.query<Array<{ active: number; daily: number }>>(
      `SELECT (SELECT count(*) FROM photo_identifications
                WHERE requested_by = $1 AND status IN ('pending', 'running')) AS active,
              (SELECT count(*) FROM photo_identifications
                WHERE requested_by = $1 AND created_at > now() - interval '24 hours') AS daily`,
      [userId],
    );
    return { active: Number(rows[0]?.active ?? 0), daily: Number(rows[0]?.daily ?? 0) };
  }

  /** Espace de nommage encore distinct : demander une analyse de photo ne doit pas bloquer une extraction. */
  async lockUserForPhoto(manager: EntityManager, userId: string): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`ai-photo:${userId}`]);
  }

  async photoRefusalFor(manager: EntityManager, userId: string): Promise<string | null> {
    await this.lockUserForPhoto(manager, userId);
    const [settings, usage] = [await this.photoSettings(manager), await this.photoUsage(userId, manager)];
    return quotaError(usage, settings, 'analyse(s) de photo');
  }

  async updatePhotoSettings(input: { maxActivePerUser: number; maxDailyPerUser: number }, actorId: string) {
    return this.db.transaction(async (manager) => {
      await manager.query(
        `INSERT INTO insilico_settings (id, max_active_photo_per_user, max_daily_photo_per_user, updated_by, updated_at)
         VALUES (1, $1, $2, $3, now())
         ON CONFLICT (id) DO UPDATE SET max_active_photo_per_user = EXCLUDED.max_active_photo_per_user,
           max_daily_photo_per_user = EXCLUDED.max_daily_photo_per_user, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [input.maxActivePerUser, input.maxDailyPerUser, actorId],
      );
      await manager.query(
        `INSERT INTO audit_events (actor_id, entity_type, entity_id, action)
         VALUES ($1, 'insilico_settings', '00000000-0000-0000-0000-000000000002', 'ai_photo_quota_updated')`,
        [actorId],
      );
      return this.photoSettings(manager);
    });
  }
}
