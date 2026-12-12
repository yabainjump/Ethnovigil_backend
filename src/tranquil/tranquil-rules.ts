import type { UserRole } from '../database/entities.js';

/**
 * Règles de la console d'administration (ADR-0032), isolées de NestJS et de PostgreSQL pour être testées seules.
 *
 * Deux garde-fous protègent l'accès à la plateforme : un administrateur ne peut pas agir sur son propre compte, et le
 * dernier administrateur actif ne peut perdre ni son rôle ni son activité. Sans eux, une fausse manœuvre fermerait
 * définitivement la console, qu'aucun écran ne permet de rouvrir.
 */
export interface AccountState {
  /** Compte visé par l'action. */
  targetId: string;
  targetRole: UserRole;
  targetActive: boolean;
  /** Administrateur qui demande l'action. */
  actorId: string;
  /** Nombre d'administrateurs actifs en base, compte visé inclus. */
  activeAdmins: number;
}

const SELF_ROLE = 'Un administrateur ne peut pas changer son propre rôle.';
const SELF_ACTIVE = 'Un administrateur ne peut pas désactiver son propre compte.';
const LAST_ADMIN_ROLE = "Le dernier administrateur actif ne peut pas perdre son rôle d'administrateur.";
const LAST_ADMIN_ACTIVE = 'Le dernier administrateur actif ne peut pas être désactivé.';

/** Dernier administrateur actif : le compte visé est le seul qui reste pour administrer la plateforme. */
function isLastActiveAdmin(state: AccountState): boolean {
  return state.targetRole === 'admin' && state.targetActive && state.activeAdmins <= 1;
}

/** Message de refus d'un changement de rôle, ou `null` si l'action est permise. */
export function roleChangeError(state: AccountState, nextRole: UserRole): string | null {
  if (state.targetId === state.actorId) return SELF_ROLE;
  if (nextRole !== 'admin' && isLastActiveAdmin(state)) return LAST_ADMIN_ROLE;
  return null;
}

/** Message de refus d'une désactivation ou d'une réactivation, ou `null` si l'action est permise. */
export function activationChangeError(state: AccountState, nextActive: boolean): string | null {
  if (state.targetId === state.actorId) return SELF_ACTIVE;
  if (!nextActive && isLastActiveAdmin(state)) return LAST_ADMIN_ACTIVE;
  return null;
}

/** Files de revue présentées par la console, dans l'ordre d'affichage. La console compte, les réviseurs décident. */
export const REVIEW_QUEUES = [
  { key: 'identifications', label: 'Identifications botaniques proposées', route: '/analysis' },
  { key: 'accreditations', label: 'Accréditations déposées', route: '/analysis' },
  { key: 'speciesDrafts', label: "Fiches d'espèce en brouillon", route: '/plants' },
  { key: 'importCandidates', label: "Candidats d'import à examiner", route: '/catalog-admin' },
  { key: 'enrichmentResults', label: "Propositions d'enrichissement", route: '/catalog-admin' },
  { key: 'assertions', label: 'Affirmations documentaires à vérifier', route: '/literature' },
  { key: 'molecules', label: 'Molécules à valider', route: '/plants' },
  { key: 'predictions', label: 'Prédictions de toxicité à valider', route: '/plants' },
  { key: 'reports', label: 'Rapports en brouillon', route: '/plants' },
] as const;

export type ReviewQueueKey = (typeof REVIEW_QUEUES)[number]['key'];

export interface ReviewQueueCount { key: string; total: number; oldest: string | null }
export interface ReviewQueue { key: ReviewQueueKey; label: string; route: string; total: number; oldest: string | null; waitingDays: number | null }

/**
 * Assemble les files dans l'ordre d'affichage et calcule l'ancienneté de la plus ancienne demande. Une file absente du
 * relevé vaut zéro : une table vide ne doit pas faire disparaître sa ligne, qui dit justement qu'il n'y a rien à faire.
 */
export function buildReviewQueues(counts: readonly ReviewQueueCount[], now: Date): ReviewQueue[] {
  const byKey = new Map(counts.map((count) => [count.key, count]));
  return REVIEW_QUEUES.map((queue) => {
    const count = byKey.get(queue.key);
    const oldest = count?.oldest ?? null;
    return {
      key: queue.key, label: queue.label, route: queue.route,
      total: count?.total ?? 0, oldest, waitingDays: oldest ? waitingDays(oldest, now) : null,
    };
  });
}

/** Nombre de jours entiers écoulés depuis `iso`, jamais négatif : une horloge décalée ne produit pas une attente absurde. */
export function waitingDays(iso: string, now: Date): number {
  const elapsed = now.getTime() - new Date(iso).getTime();
  return Math.max(0, Math.floor(elapsed / 86_400_000));
}
