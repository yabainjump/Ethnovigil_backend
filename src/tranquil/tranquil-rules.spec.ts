import { describe, expect, it } from 'vitest';
import { activationChangeError, buildReviewQueues, roleChangeError, waitingDays, type AccountState } from './tranquil-rules.js';

const state = (overrides: Partial<AccountState> = {}): AccountState => ({
  targetId: 'target', targetRole: 'collector', targetActive: true, actorId: 'actor', activeAdmins: 2, ...overrides,
});

describe('garde-fous des comptes', () => {
  it("refuse à un administrateur d'agir sur son propre compte", () => {
    const own = state({ targetId: 'actor', targetRole: 'admin' });
    expect(roleChangeError(own, 'collector')).toContain('son propre rôle');
    expect(activationChangeError(own, false)).toContain('son propre compte');
  });

  it('refuse de retirer son rôle au dernier administrateur actif', () => {
    const last = state({ targetRole: 'admin', activeAdmins: 1 });
    expect(roleChangeError(last, 'reviewer')).toContain('dernier administrateur');
    expect(activationChangeError(last, false)).toContain('dernier administrateur');
    // La même décision rejouée ne retire rien : elle reste permise.
    expect(roleChangeError(last, 'admin')).toBeNull();
    expect(activationChangeError(last, true)).toBeNull();
  });

  it('autorise les actions ordinaires', () => {
    expect(roleChangeError(state(), 'reviewer')).toBeNull();
    expect(activationChangeError(state(), false)).toBeNull();
    // Un deuxième administrateur actif existe : le compte visé peut perdre son rôle.
    expect(roleChangeError(state({ targetRole: 'admin', activeAdmins: 2 }), 'reviewer')).toBeNull();
    // Un administrateur déjà désactivé n'est pas le dernier administrateur actif.
    expect(roleChangeError(state({ targetRole: 'admin', targetActive: false, activeAdmins: 1 }), 'collector')).toBeNull();
  });
});

describe('files de revue', () => {
  const now = new Date('2026-12-12T08:00:00.000Z');

  it('garde les files vides et calcule les jours entiers attendus', () => {
    const queues = buildReviewQueues([
      { key: 'identifications', total: 3, oldest: '2026-12-03T08:00:00.000Z' },
      { key: 'reports', total: 1, oldest: '2026-12-12T07:00:00.000Z' },
    ], now);
    expect(queues).toHaveLength(9);
    expect(queues[0]).toMatchObject({ key: 'identifications', total: 3, waitingDays: 9 });
    expect(queues.find((queue) => queue.key === 'reports')).toMatchObject({ total: 1, waitingDays: 0 });
    // Une file sans ligne garde sa place et affiche zéro, sans ancienneté.
    expect(queues.find((queue) => queue.key === 'molecules')).toMatchObject({ total: 0, oldest: null, waitingDays: null });
  });

  it('ne produit jamais une attente négative', () => {
    expect(waitingDays('2026-12-20T00:00:00.000Z', now)).toBe(0);
  });
});
