import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { UserRole } from '../database/entities.js';
import type { ReviewQueueCount } from './tranquil-rules.js';

export interface OverviewCounts {
  collectors: number; reviewers: number; admins: number; inactive: number;
  surveys: number; observations: number; photoErrors: number; validatedSpecies: number;
  analysesRunning: number; analysesFailed: number; toxicityFailed: number;
  conflicts: number; rejectedOperations: number;
}

export interface AccountRow {
  id: string; displayName: string; email: string | null; phoneE164: string | null;
  role: UserRole; active: boolean; verified: boolean; createdAt: string;
}

export interface AccountTarget { id: string; role: UserRole; active: boolean; displayName: string }

export interface AnalysisRow {
  id: string; kind: string; status: string; speciesName: string | null; requestedByName: string;
  errorCode: string | null; createdAt: string;
}

export interface SubmissionRow {
  id: string; tool: string; status: string; speciesName: string | null; requestedByName: string;
  moleculeCount: number; createdAt: string;
}

export interface ConflictRow { id: string; entityType: string; accountName: string; createdAt: string }
export interface RejectedOperationRow { operationId: string; entityType: string; accountName: string; code: string | null; createdAt: string }
export interface AuditRow { id: string; createdAt: string; action: string; entityType: string; entityId: string; actorName: string | null }

export interface Page<T> { items: T[]; total: number; page: number; pageSize: number }

/**
 * Accès PostgreSQL de la console d'administration (ADR-0032). En lecture, il ne rapporte que des effectifs, des
 * statuts, des dates et des métadonnées : aucune parole de répondant, aucun contenu de fiche, aucun instantané de
 * synchronisation ne remonte d'ici. Aucune table ne lui est propre ; il lit celles des autres modules.
 */
@Injectable()
export class TranquilRepository {
  constructor(private readonly db: DataSource) {}

  /** Compteurs de la vue d'ensemble, en une seule requête : chaque sous-requête alimente une tuile. */
  async overview(): Promise<OverviewCounts> {
    const rows = await this.db.query(`
      SELECT
        (SELECT count(*) FROM users WHERE active AND role = 'collector')::int AS "collectors",
        (SELECT count(*) FROM users WHERE active AND role = 'reviewer')::int AS "reviewers",
        (SELECT count(*) FROM users WHERE active AND role = 'admin')::int AS "admins",
        (SELECT count(*) FROM users WHERE NOT active)::int AS "inactive",
        (SELECT count(*) FROM surveys WHERE deleted_at IS NULL)::int AS "surveys",
        (SELECT count(*) FROM observations WHERE deleted_at IS NULL)::int AS "observations",
        (SELECT count(*) FROM botanical_photos WHERE deleted_at IS NULL AND transfer_status = 'error')::int AS "photoErrors",
        (SELECT count(*) FROM botanical_species WHERE validation_status = 'validated')::int AS "validatedSpecies",
        (SELECT count(*) FROM insilico_analyses WHERE status IN ('pending','running'))::int AS "analysesRunning",
        (SELECT count(*) FROM insilico_analyses WHERE status = 'failed' AND created_at > now() - interval '7 days')::int AS "analysesFailed",
        (SELECT count(*) FROM toxicity_submissions WHERE status = 'failed' AND created_at > now() - interval '7 days')::int AS "toxicityFailed",
        (SELECT count(*) FROM sync_conflicts)::int AS "conflicts",
        (SELECT count(*) FROM sync_operations WHERE response->>'status' = 'rejected' AND created_at > now() - interval '7 days')::int AS "rejectedOperations"
    `) as OverviewCounts[];
    return rows[0];
  }

  /**
   * Effectif et date la plus ancienne de chaque file de revue. Les clés correspondent à `REVIEW_QUEUES`. Les tables
   * sont interrogées en une fois : la console ne sert qu'à voir, et ne doit pas peser sur la base.
   */
  async reviewQueueCounts(): Promise<ReviewQueueCount[]> {
    return await this.db.query(`
      SELECT 'identifications' AS "key", count(*)::int AS "total", min(created_at) AS "oldest" FROM identification_proposals WHERE status = 'pending'
      UNION ALL SELECT 'accreditations', count(*)::int, min(created_at) FROM accreditations WHERE status = 'pending'
      UNION ALL SELECT 'speciesDrafts', count(*)::int, min(created_at) FROM botanical_species WHERE validation_status = 'draft'
      UNION ALL SELECT 'importCandidates', count(*)::int, min(created_at) FROM scientific_import_items WHERE status = 'pending'
      UNION ALL SELECT 'enrichmentResults', count(*)::int, min(created_at) FROM scientific_enrichment_results WHERE status = 'review_pending'
      UNION ALL SELECT 'assertions', count(*)::int, min(created_at) FROM documentary_assertions WHERE verification_status = 'pending'
      UNION ALL SELECT 'molecules', count(*)::int, min(created_at) FROM species_metabolite_evidence WHERE review_status = 'pending'
      UNION ALL SELECT 'predictions', count(*)::int, min(created_at) FROM toxicity_predictions WHERE review_status = 'pending'
      UNION ALL SELECT 'reports', count(*)::int, min(generated_at) FROM species_reports WHERE status = 'draft'
    `) as ReviewQueueCount[];
  }

  /** Liste paginée des comptes. `verified` vient d'une accréditation acceptée, et n'est pas un rôle (ADR-0010). */
  async accounts(page: number, pageSize: number, filters: { query?: string; role?: string; active?: boolean }): Promise<Page<AccountRow>> {
    const conditions: string[] = [];
    const parameters: unknown[] = [];
    if (filters.query) {
      parameters.push(`%${filters.query.trim().toLowerCase()}%`);
      conditions.push(`(lower(u.display_name) LIKE $${parameters.length} OR lower(coalesce(u.email, '')) LIKE $${parameters.length} OR coalesce(u.phone_e164, '') LIKE $${parameters.length})`);
    }
    if (filters.role) { parameters.push(filters.role); conditions.push(`u.role = $${parameters.length}`); }
    if (filters.active !== undefined) { parameters.push(filters.active); conditions.push(`u.active = $${parameters.length}`); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const totals = await this.db.query(`SELECT count(*)::int AS "total" FROM users u ${where}`, parameters) as { total: number }[];
    const items = await this.db.query(`
      SELECT u.id, u.display_name AS "displayName", u.email, u.phone_e164 AS "phoneE164", u.role, u.active,
        EXISTS (SELECT 1 FROM accreditations a WHERE a.user_id = u.id AND a.status = 'verified') AS "verified",
        u.created_at AS "createdAt"
      FROM users u ${where}
      ORDER BY u.active DESC, u.created_at DESC
      LIMIT $${parameters.length + 1} OFFSET $${parameters.length + 2}
    `, [...parameters, pageSize, (page - 1) * pageSize]) as AccountRow[];
    return { items, total: totals[0].total, page, pageSize };
  }

  /** Compte visé par une action, lu dans la transaction qui l'applique. */
  async accountTarget(manager: EntityManager, id: string): Promise<AccountTarget | null> {
    const rows = await manager.query('SELECT id, role, active, display_name AS "displayName" FROM users WHERE id = $1 FOR UPDATE', [id]) as AccountTarget[];
    return rows[0] ?? null;
  }

  /**
   * Nombre d'administrateurs actifs. Le verrou consultatif sérialise les actions sur les comptes : sans lui, deux
   * administrateurs se retirant mutuellement leur rôle au même instant liraient chacun « deux administrateurs » et
   * passeraient tous les deux, laissant la plateforme sans administrateur.
   */
  async activeAdminCount(manager: EntityManager): Promise<number> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['tranquil:accounts']);
    const rows = await manager.query(`SELECT count(*)::int AS "total" FROM users WHERE active AND role = 'admin'`) as { total: number }[];
    return rows[0].total;
  }

  async setActive(manager: EntityManager, id: string, active: boolean): Promise<void> {
    await manager.query('UPDATE users SET active = $2, updated_at = now() WHERE id = $1', [id, active]);
  }

  async audit(manager: EntityManager, actorId: string, entityType: string, entityId: string, action: string): Promise<void> {
    await manager.query('INSERT INTO audit_events (actor_id, entity_type, entity_id, action, revision) VALUES ($1, $2, $3, $4, NULL)',
      [actorId, entityType, entityId, action]);
  }

  transaction<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> { return this.db.transaction(work); }

  /** Analyses in silico en cours, en attente ou en échec récent : ce qui peut demander une intervention. */
  async computeAnalyses(limit: number): Promise<AnalysisRow[]> {
    return await this.db.query(`
      SELECT a.id, a.kind, a.status, s.scientific_name AS "speciesName", u.display_name AS "requestedByName",
        a.error_code AS "errorCode", a.created_at AS "createdAt"
      FROM insilico_analyses a
      LEFT JOIN botanical_species s ON s.id = a.species_id
      LEFT JOIN users u ON u.id = a.requested_by
      WHERE a.status IN ('pending','running') OR (a.status = 'failed' AND a.created_at > now() - interval '30 days')
      ORDER BY a.created_at DESC LIMIT $1
    `, [limit]) as AnalysisRow[];
  }

  /** Lots de prédictions toxicologiques encore ouverts ou en échec récent (ADR-0027). */
  async computeSubmissions(limit: number): Promise<SubmissionRow[]> {
    return await this.db.query(`
      SELECT t.id, t.tool, t.status, s.scientific_name AS "speciesName", u.display_name AS "requestedByName",
        t.molecule_count AS "moleculeCount", t.created_at AS "createdAt"
      FROM toxicity_submissions t
      LEFT JOIN botanical_species s ON s.id = t.species_id
      LEFT JOIN users u ON u.id = t.requested_by
      WHERE t.status IN ('awaiting_results','importing') OR (t.status = 'failed' AND t.created_at > now() - interval '30 days')
      ORDER BY t.created_at DESC LIMIT $1
    `, [limit]) as SubmissionRow[];
  }

  /** Conflits de synchronisation, en métadonnées seulement : les instantanés conservés ne sortent jamais d'ici. */
  async conflicts(limit: number): Promise<ConflictRow[]> {
    return await this.db.query(`
      SELECT c.id, c.entity_type AS "entityType", u.display_name AS "accountName", c.created_at AS "createdAt"
      FROM sync_conflicts c LEFT JOIN users u ON u.id = c.user_id
      ORDER BY c.created_at DESC LIMIT $1
    `, [limit]) as ConflictRow[];
  }

  /** Envois refusés par le serveur : seul le code de refus est lu, jamais la fiche que l'opération portait. */
  async rejectedOperations(limit: number): Promise<RejectedOperationRow[]> {
    return await this.db.query(`
      SELECT o.operation_id AS "operationId", o.entity_type AS "entityType", u.display_name AS "accountName",
        o.response->>'code' AS "code", o.created_at AS "createdAt"
      FROM sync_operations o LEFT JOIN users u ON u.id = o.user_id
      WHERE o.response->>'status' = 'rejected'
      ORDER BY o.created_at DESC LIMIT $1
    `, [limit]) as RejectedOperationRow[];
  }

  /** Journal d'audit paginé. Le type d'élément et l'auteur sont des filtres, jamais une recherche en texte libre. */
  async auditEvents(page: number, pageSize: number, filters: { from?: string; to?: string; entityType?: string; actorId?: string }): Promise<Page<AuditRow>> {
    const conditions: string[] = [];
    const parameters: unknown[] = [];
    if (filters.from) { parameters.push(filters.from); conditions.push(`e.created_at >= $${parameters.length}`); }
    if (filters.to) { parameters.push(filters.to); conditions.push(`e.created_at <= $${parameters.length}`); }
    if (filters.entityType) { parameters.push(filters.entityType); conditions.push(`e.entity_type = $${parameters.length}`); }
    if (filters.actorId) { parameters.push(filters.actorId); conditions.push(`e.actor_id = $${parameters.length}`); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const totals = await this.db.query(`SELECT count(*)::int AS "total" FROM audit_events e ${where}`, parameters) as { total: number }[];
    const items = await this.db.query(`
      SELECT e.id, e.created_at AS "createdAt", e.action, e.entity_type AS "entityType", e.entity_id AS "entityId",
        u.display_name AS "actorName"
      FROM audit_events e LEFT JOIN users u ON u.id = e.actor_id ${where}
      ORDER BY e.created_at DESC LIMIT $${parameters.length + 1} OFFSET $${parameters.length + 2}
    `, [...parameters, pageSize, (page - 1) * pageSize]) as AuditRow[];
    return { items, total: totals[0].total, page, pageSize };
  }

  /** Types d'éléments présents dans le journal, pour alimenter le filtre sans le coder en dur. */
  async auditEntityTypes(): Promise<string[]> {
    const rows = await this.db.query('SELECT DISTINCT entity_type AS "entityType" FROM audit_events ORDER BY 1') as { entityType: string }[];
    return rows.map((row) => row.entityType);
  }
}
