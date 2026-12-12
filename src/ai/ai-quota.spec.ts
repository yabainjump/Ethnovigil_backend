import type { DataSource, EntityManager } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { quotaError } from '../insilico/insilico.service.js';
import { AiQuotaService } from './ai-quota.service.js';

/**
 * Point 9 de l'ADR-0034 : le quota par utilisateur de la couche IA. Sans lui, un réviseur peut enchaîner les
 * appels distants, chacun facturé, et rien ne l'arrête.
 *
 * Ce que ces tests gardent : le verrou est pris **avant** le comptage et dans la même transaction que l'écriture,
 * extractions et synthèses sont comptées ensemble, et une ligne de réglages absente ne lève pas la borne.
 */
interface Call { sql: string; parameters: unknown[] }

function fakeManager(calls: Call[], rows: Record<string, unknown>[], settings?: Record<string, unknown> | null) {
  const query = async (sql: string, parameters: unknown[] = []) => {
    calls.push({ sql, parameters });
    if (sql.includes('FROM insilico_settings')) return settings === null ? [] : [settings ?? { maxActivePerUser: 2, maxDailyPerUser: 20 }];
    if (sql.includes('pg_advisory_xact_lock')) return [];
    if (sql.includes('ai_extractions')) return rows;
    return [];
  };
  return { query } as unknown as EntityManager & DataSource;
}

const service = (manager: EntityManager & DataSource) => new AiQuotaService(manager);

describe('quota de la couche IA', () => {
  it('compte ensemble les extractions et les synthèses', async () => {
    const calls: Call[] = [];
    const manager = fakeManager(calls, [{ active: 3, daily: 9 }]);
    expect(await service(manager).usage('reviewer-1')).toEqual({ active: 3, daily: 9 });
    const [count] = calls.filter((call) => call.sql.includes('ai_extractions'));
    // Une seule requête, qui additionne les deux files : ce qu'il faut borner est la dépense, pas le type d'appel.
    expect(count.sql).toContain('FROM ai_syntheses');
    expect(count.sql).toContain("interval '24 hours'");
    expect(count.parameters).toEqual(['reviewer-1']);
  });

  it('prend le verrou avant de compter, et dans la transaction de l’appelant', async () => {
    const calls: Call[] = [];
    const manager = fakeManager(calls, [{ active: 0, daily: 0 }]);
    await service(manager).refusalFor(manager, 'reviewer-1');
    // L'ordre compte : compter puis verrouiller laisserait deux demandes simultanées franchir la borne ensemble.
    expect(calls[0].sql).toContain('pg_advisory_xact_lock');
    expect(calls[0].parameters).toEqual(['ai:reviewer-1']);
    expect(calls.some((call) => call.sql.includes('FROM ai_syntheses'))).toBe(true);
  });

  it('refuse au-delà des appels simultanés, en nommant la bonne borne', async () => {
    const manager = fakeManager([], [{ active: 2, daily: 3 }]);
    const refusal = await service(manager).refusalFor(manager, 'reviewer-1');
    expect(refusal).toBe("Limite de 2 demande(s) d'aide documentaire simultanée(s) atteinte.");
  });

  it('refuse au-delà de la borne journalière', async () => {
    const manager = fakeManager([], [{ active: 0, daily: 20 }]);
    const refusal = await service(manager).refusalFor(manager, 'reviewer-1');
    expect(refusal).toMatch(/20 .* par 24 heures atteinte/);
  });

  it('laisse passer une demande sous les deux bornes', async () => {
    const manager = fakeManager([], [{ active: 1, daily: 5 }]);
    expect(await service(manager).refusalFor(manager, 'reviewer-1')).toBeNull();
  });

  it('ne lève pas la borne quand la ligne de réglages a disparu', async () => {
    // Une base vidée ou restaurée partiellement ne doit pas ouvrir la dépense en grand.
    const manager = fakeManager([], [{ active: 1, daily: 0 }], null);
    expect(await service(manager).settings()).toEqual({ maxActivePerUser: 1, maxDailyPerUser: 20 });
    expect(await service(manager).refusalFor(manager, 'reviewer-1')).toMatch(/1 .* simultanée\(s\) atteinte/);
  });

  it('rend les bornes et la consommation ensemble, pour que l’écran les affiche', async () => {
    const manager = fakeManager([], [{ active: 1, daily: 4 }]);
    expect(await service(manager).quota('reviewer-1')).toEqual({
      maxActivePerUser: 2, maxDailyPerUser: 20, active: 1, daily: 4,
    });
  });
});

describe('message de quota partagé avec J7', () => {
  it('garde le libellé d’origine quand aucun nom n’est donné', () => {
    // Le quota des analyses in silico ne doit pas changer de message parce que J10 réutilise la fonction.
    expect(quotaError({ active: 1, daily: 0 }, { maxActivePerUser: 1, maxDailyPerUser: 10 }))
      .toBe('Limite de 1 analyse(s) simultanée(s) atteinte.');
  });

  it('ne refuse rien sous les bornes', () => {
    expect(quotaError({ active: 0, daily: 0 }, { maxActivePerUser: 1, maxDailyPerUser: 10 })).toBeNull();
  });
});
