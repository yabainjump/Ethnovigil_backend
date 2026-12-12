import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { UserRole } from '../database/entities.js';
import type { AuditQueryDto, UserSearchQueryDto } from './tranquil.dto.js';
import { TranquilRepository } from './tranquil.repository.js';
import { activationChangeError, buildReviewQueues, roleChangeError } from './tranquil-rules.js';

/** Nombre de lignes rapportées par les listes de suivi (calcul, synchronisation) : un aperçu, pas un export. */
const WATCH_LIMIT = 50;
const DEFAULT_PAGE_SIZE = 25;

/** Convertit les dates PostgreSQL en ISO 8601, en laissant passer les valeurs déjà converties et les absences. */
function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

/**
 * Console d'administration (ADR-0032). Elle observe et agit sur les comptes ; elle ne décide à la place d'aucun
 * réviseur. Les files de revue y sont comptées, jamais traitées : chaque décision scientifique reste prise dans
 * l'écran qui la porte, par la personne habilitée.
 */
@Injectable()
export class TranquilService {
  constructor(private readonly repository: TranquilRepository) {}

  /** Vue d'ensemble : effectifs par domaine et total des revues en attente, avec l'ancienneté de la plus ancienne. */
  async overview(): Promise<Record<string, unknown>> {
    const [counts, queueCounts] = await Promise.all([this.repository.overview(), this.repository.reviewQueueCounts()]);
    const queues = buildReviewQueues(queueCounts.map((count) => ({ ...count, oldest: iso(count.oldest) })), new Date());
    const waiting = queues.filter((queue) => queue.waitingDays !== null).map((queue) => queue.waitingDays as number);
    return {
      accounts: { collectors: counts.collectors, reviewers: counts.reviewers, admins: counts.admins, inactive: counts.inactive },
      collection: { surveys: counts.surveys, observations: counts.observations, photoErrors: counts.photoErrors, validatedSpecies: counts.validatedSpecies },
      reviews: {
        total: queues.reduce((sum, queue) => sum + queue.total, 0),
        oldestWaitingDays: waiting.length ? Math.max(...waiting) : null,
      },
      compute: { running: counts.analysesRunning, failed: counts.analysesFailed + counts.toxicityFailed },
      sync: { conflicts: counts.conflicts, rejected: counts.rejectedOperations },
    };
  }

  /** Files de revue en attente, en lecture seule : chaque ligne renvoie vers l'écran où un réviseur décide. */
  async reviews(): Promise<Record<string, unknown>> {
    const counts = await this.repository.reviewQueueCounts();
    return { queues: buildReviewQueues(counts.map((count) => ({ ...count, oldest: iso(count.oldest) })), new Date()) };
  }

  async accounts(query: UserSearchQueryDto): Promise<Record<string, unknown>> {
    const page = await this.repository.accounts(query.page ?? 1, query.pageSize ?? DEFAULT_PAGE_SIZE, {
      query: query.query, role: query.role, active: query.active === undefined ? undefined : query.active === 'true',
    });
    return { ...page, items: page.items.map((item) => ({ ...item, createdAt: iso(item.createdAt) })) };
  }

  /**
   * Changement de rôle. L'effet est immédiat : le rôle inscrit dans le jeton de la personne ne correspond plus à
   * celui de la base, et `AuthGuard` refuse sa requête suivante. Rejouer la même décision ne produit aucun audit.
   */
  changeRole(targetId: string, nextRole: UserRole, actor: AuthenticatedUser): Promise<Record<string, unknown>> {
    return this.repository.transaction(async (manager) => {
      const activeAdmins = await this.repository.activeAdminCount(manager);
      const target = await this.repository.accountTarget(manager, targetId);
      if (!target) throw new NotFoundException('Compte introuvable');
      const refusal = roleChangeError({ targetId: target.id, targetRole: target.role, targetActive: target.active, actorId: actor.id, activeAdmins }, nextRole);
      if (refusal) throw new ConflictException(refusal);
      if (target.role === nextRole) return { id: target.id, role: target.role, active: target.active, changed: false };

      await manager.query('UPDATE users SET role = $2, updated_at = now() WHERE id = $1', [target.id, nextRole]);
      await this.repository.audit(manager, actor.id, 'user', target.id, `role_${target.role}_to_${nextRole}`);
      return { id: target.id, role: nextRole, active: target.active, changed: true };
    });
  }

  /** Désactivation ou réactivation d'un compte. Un compte désactivé perd sa session dès sa requête suivante. */
  changeActivation(targetId: string, nextActive: boolean, actor: AuthenticatedUser): Promise<Record<string, unknown>> {
    return this.repository.transaction(async (manager) => {
      const activeAdmins = await this.repository.activeAdminCount(manager);
      const target = await this.repository.accountTarget(manager, targetId);
      if (!target) throw new NotFoundException('Compte introuvable');
      const refusal = activationChangeError({ targetId: target.id, targetRole: target.role, targetActive: target.active, actorId: actor.id, activeAdmins }, nextActive);
      if (refusal) throw new ConflictException(refusal);
      if (target.active === nextActive) return { id: target.id, role: target.role, active: target.active, changed: false };

      await this.repository.setActive(manager, target.id, nextActive);
      await this.repository.audit(manager, actor.id, 'user', target.id, nextActive ? 'account_reactivated' : 'account_deactivated');
      return { id: target.id, role: target.role, active: nextActive, changed: true };
    });
  }

  /** Calcul : analyses et lots de prédictions encore ouverts ou en échec récent. */
  async compute(): Promise<Record<string, unknown>> {
    const [analyses, submissions] = await Promise.all([
      this.repository.computeAnalyses(WATCH_LIMIT), this.repository.computeSubmissions(WATCH_LIMIT),
    ]);
    return {
      analyses: analyses.map((row) => ({ ...row, createdAt: iso(row.createdAt) })),
      submissions: submissions.map((row) => ({ ...row, createdAt: iso(row.createdAt) })),
    };
  }

  /** Synchronisation : conflits et envois refusés, en métadonnées seulement. */
  async sync(): Promise<Record<string, unknown>> {
    const [conflicts, rejected] = await Promise.all([
      this.repository.conflicts(WATCH_LIMIT), this.repository.rejectedOperations(WATCH_LIMIT),
    ]);
    return {
      conflicts: conflicts.map((row) => ({ ...row, createdAt: iso(row.createdAt) })),
      rejected: rejected.map((row) => ({ ...row, createdAt: iso(row.createdAt) })),
    };
  }

  async auditEvents(query: AuditQueryDto): Promise<Record<string, unknown>> {
    const [page, entityTypes] = await Promise.all([
      this.repository.auditEvents(query.page ?? 1, query.pageSize ?? DEFAULT_PAGE_SIZE, {
        from: query.from, to: query.to, entityType: query.entityType, actorId: query.actorId,
      }),
      this.repository.auditEntityTypes(),
    ]);
    return { ...page, items: page.items.map((item) => ({ ...item, createdAt: iso(item.createdAt) })), entityTypes };
  }
}
