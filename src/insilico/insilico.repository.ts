import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { AnalysisStatus, EvidenceLevel } from './insilico.dto.js';
import { readPhytochemistry, type PhytochemistryMetabolite } from './phytochemistry-read.js';

export interface SpeciesSummary { id: string; scientificName: string; validationStatus: string }
export interface QuotaSettings { maxActivePerUser: number; maxDailyPerUser: number }
export interface QuotaUsage { active: number; daily: number }
export interface AnalysisRow {
  id: string; kind: 'phytochemistry' | 'manual_metabolite' | 'toxicity_import' | 'reference_check'; status: AnalysisStatus; requestedBy: string; requestedByName: string;
  parameters: Record<string, unknown>; resultSummary: Record<string, unknown>; toolVersions: Record<string, string>; inputSha256: string | null;
  progress: Record<string, unknown>; errorCode: string | null; safeMessage: string | null; cancelRequested: boolean;
  createdAt: string; startedAt: string | null; finishedAt: string | null; validatedAt: string | null;
}
export interface NewAnalysis { kind: AnalysisRow['kind']; speciesId: string; requestedBy: string; parameters: Record<string, unknown> }
export interface LotusRelease { version: string; doi: string; license: string; sourceUrl: string; importedAt: string; occurrenceCount: number; structureCount: number }

/** Accès PostgreSQL du module in silico (ADR-0022, ADR-0026). Les jobs sont exécutés par le worker Python. */
@Injectable()
export class InsilicoRepository {
  constructor(private readonly db: DataSource) {}

  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> { return this.db.transaction(work); }

  async species(id: string, manager: DataSource | EntityManager = this.db): Promise<SpeciesSummary | null> {
    const rows = await manager.query('SELECT id, scientific_name AS "scientificName", validation_status AS "validationStatus" FROM botanical_species WHERE id = $1', [id]) as SpeciesSummary[];
    return rows[0] ?? null;
  }

  async settings(manager: DataSource | EntityManager = this.db): Promise<QuotaSettings> {
    const rows = await manager.query('SELECT max_active_per_user AS "maxActivePerUser", max_daily_per_user AS "maxDailyPerUser" FROM insilico_settings WHERE id = 1') as QuotaSettings[];
    return rows[0] ?? { maxActivePerUser: 1, maxDailyPerUser: 10 };
  }

  async updateSettings(input: QuotaSettings, actorId: string): Promise<QuotaSettings> {
    return this.db.transaction(async (manager) => {
      // Ligne unique créée par la migration ; recréée si elle a été effacée (base de test vidée, restauration partielle).
      await manager.query(`INSERT INTO insilico_settings (id, max_active_per_user, max_daily_per_user, updated_by, updated_at) VALUES (1, $1, $2, $3, now())
        ON CONFLICT (id) DO UPDATE SET max_active_per_user = EXCLUDED.max_active_per_user, max_daily_per_user = EXCLUDED.max_daily_per_user,
          updated_by = EXCLUDED.updated_by, updated_at = now()`, [input.maxActivePerUser, input.maxDailyPerUser, actorId]);
      await this.audit(manager, actorId, 'insilico_settings', SETTINGS_ENTITY_ID, 'updated');
      return this.settings(manager);
    });
  }

  /** Verrou transactionnel par utilisateur : deux demandes simultanées ne peuvent pas dépasser le quota. */
  async lockUser(manager: EntityManager, userId: string): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`insilico:${userId}`]);
  }

  async usage(userId: string, manager: DataSource | EntityManager = this.db): Promise<QuotaUsage> {
    const rows = await manager.query(`SELECT count(*) FILTER (WHERE status IN ('pending','running'))::int AS active,
        count(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS daily
      FROM insilico_analyses WHERE requested_by = $1`, [userId]) as QuotaUsage[];
    return rows[0] ?? { active: 0, daily: 0 };
  }

  async insertAnalysis(manager: EntityManager, input: NewAnalysis): Promise<string> {
    const rows = await manager.query(`INSERT INTO insilico_analyses (kind, species_id, requested_by, parameters, progress)
      VALUES ($1, $2, $3, $4::jsonb, '{"step":"queued"}'::jsonb) RETURNING id`, [input.kind, input.speciesId, input.requestedBy, JSON.stringify(input.parameters)]) as Array<{ id: string }>;
    await this.audit(manager, input.requestedBy, 'insilico_analysis', rows[0].id, 'requested');
    return rows[0].id;
  }

  async analyses(speciesId: string, limit = 20): Promise<AnalysisRow[]> {
    return this.db.query(`${ANALYSIS_SELECT} WHERE a.species_id = $1 ORDER BY a.created_at DESC LIMIT $2`, [speciesId, limit]);
  }

  async analysis(id: string): Promise<AnalysisRow | null> {
    const rows = await this.db.query(`${ANALYSIS_SELECT} WHERE a.id = $1`, [id]) as AnalysisRow[];
    return rows[0] ?? null;
  }

  /** Annule un job en file, ou demande l'arrêt d'un job en cours (le worker annule alors sa transaction). */
  async cancel(id: string, actorId: string): Promise<AnalysisStatus | null> {
    return this.db.transaction(async (manager) => {
      const rows = await manager.query(`UPDATE insilico_analyses SET
          status = CASE WHEN status = 'pending' THEN 'cancelled' ELSE status END,
          finished_at = CASE WHEN status = 'pending' THEN now() ELSE finished_at END,
          safe_message = CASE WHEN status = 'pending' THEN 'Analyse annulée avant son exécution.' ELSE safe_message END,
          cancel_requested = true
        WHERE id = $1 AND status IN ('pending','running') RETURNING status`, [id]) as Array<{ status: AnalysisStatus }> | [Array<{ status: AnalysisStatus }>, number];
      const row = (Array.isArray(rows[0]) ? rows[0][0] : rows[0]) as { status: AnalysisStatus } | undefined;
      if (row) await this.audit(manager, actorId, 'insilico_analysis', id, 'cancel_requested');
      return row?.status ?? null;
    });
  }

  phytochemistry(speciesIds: string[], statuses: Array<'pending' | 'accepted' | 'rejected'>): Promise<Map<string, PhytochemistryMetabolite[]>> {
    return readPhytochemistry(this.db, speciesIds, statuses, { withPending: true });
  }

  async evidenceCounts(speciesId: string): Promise<Record<'pending' | 'accepted' | 'rejected', { evidence: number; metabolites: number }>> {
    const rows = await this.db.query(`SELECT review_status AS status, count(*)::int AS evidence, count(DISTINCT metabolite_id)::int AS metabolites
      FROM species_metabolite_evidence WHERE species_id = $1 GROUP BY review_status`, [speciesId]) as Array<{ status: 'pending' | 'accepted' | 'rejected'; evidence: number; metabolites: number }>;
    const empty = { evidence: 0, metabolites: 0 };
    const counts = { pending: { ...empty }, accepted: { ...empty }, rejected: { ...empty } };
    for (const row of rows) counts[row.status] = { evidence: row.evidence, metabolites: row.metabolites };
    return counts;
  }

  async lotusRelease(): Promise<LotusRelease | null> {
    const rows = await this.db.query(`SELECT version, doi, license, source_url AS "sourceUrl", imported_at AS "importedAt", occurrence_count AS "occurrenceCount",
        structure_count AS "structureCount" FROM lotus_releases WHERE status = 'ready' ORDER BY imported_at DESC LIMIT 1`) as LotusRelease[];
    return rows[0] ?? null;
  }

  /**
   * Décision de revue sur un lot de preuves. Une analyse en attente de validation dont toutes les preuves ont été
   * examinées passe à « terminée », avec le réviseur et la date.
   */
  async review(ids: string[], decision: 'accepted' | 'rejected', note: string, actorId: string): Promise<{ updated: number; completedAnalyses: number }> {
    return this.db.transaction(async (manager) => {
      const updated = await manager.query(`UPDATE species_metabolite_evidence SET review_status = $2, reviewed_by = $3, reviewed_at = now(),
          review_note = $4, updated_at = now() WHERE id = ANY($1::uuid[]) RETURNING id, analysis_id`, [ids, decision, actorId, note]) as unknown[];
      const changed = (Array.isArray(updated[0]) ? updated[0] : updated) as Array<{ id: string; analysis_id: string | null }>;
      const analysisIds = [...new Set(changed.map((row) => row.analysis_id).filter((id): id is string => Boolean(id)))];
      let completed: Array<{ id: string }> = [];
      if (analysisIds.length) {
        const result = await manager.query(`UPDATE insilico_analyses a SET status = 'completed', validated_by = $2, validated_at = now()
          WHERE a.id = ANY($1::uuid[]) AND a.status = 'awaiting_validation'
            AND NOT EXISTS (SELECT 1 FROM species_metabolite_evidence e WHERE e.analysis_id = a.id AND e.review_status = 'pending') RETURNING a.id`, [analysisIds, actorId]) as unknown[];
        completed = (Array.isArray(result[0]) ? result[0] : result) as Array<{ id: string }>;
      }
      for (const row of changed) await this.audit(manager, actorId, 'species_metabolite_evidence', row.id, decision);
      for (const row of completed) await this.audit(manager, actorId, 'insilico_analysis', row.id, 'validated');
      return { updated: changed.length, completedAnalyses: completed.length };
    });
  }

  private async audit(manager: EntityManager, actorId: string, entityType: string, entityId: string, action: string): Promise<void> {
    await manager.query('INSERT INTO audit_events (actor_id, entity_type, entity_id, action, revision) VALUES ($1, $2, $3, $4, 1)', [actorId, entityType, entityId, action]);
  }
}

/** audit_events.entity_id est obligatoire : les réglages, ligne unique, ont un identifiant fixe. */
const SETTINGS_ENTITY_ID = '00000000-0000-0000-0000-000000000000';
const ANALYSIS_SELECT = `SELECT a.id, a.kind, a.status, a.requested_by AS "requestedBy", coalesce(u.display_name, '') AS "requestedByName",
  a.parameters, a.result_summary AS "resultSummary", a.tool_versions AS "toolVersions", a.input_sha256 AS "inputSha256", a.progress,
  a.error_code AS "errorCode", a.safe_message AS "safeMessage", a.cancel_requested AS "cancelRequested", a.created_at AS "createdAt",
  a.started_at AS "startedAt", a.finished_at AS "finishedAt", a.validated_at AS "validatedAt"
  FROM insilico_analyses a LEFT JOIN users u ON u.id = a.requested_by`;

export type { EvidenceLevel };
