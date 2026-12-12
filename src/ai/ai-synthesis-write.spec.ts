import type { DataSource } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { AiProviderError, type AiProvider } from './ai-provider.js';
import { AiSynthesisReviewService } from './ai-synthesis-review.service.js';
import type { AiQuotaService } from './ai-quota.service.js';
import { AiSynthesisService } from './ai-synthesis.service.js';

/**
 * Points 2, 10 et 14 de l'ADR-0034. Ce test exécute le flux complet d'une synthèse — lecture des affirmations
 * acceptées, appel du fournisseur, écriture — contre une base factice qui enregistre chaque requête, et vérifie ce
 * qui est écrit. Aucun appel distant, aucune base.
 *
 * Ce qu'il surveille d'abord : que la production n'écrive jamais la décision du réviseur, et qu'un rapport ne
 * puisse lire qu'une synthèse acceptée.
 */
const STATEMENTS = [
  'L’écorce est employée en décoction contre la fièvre dans plusieurs régions.',
  'Une atteinte hépatique a été décrite après consommation d’un produit contenant trois plantes.',
  'Chez le rat, un extrait aqueux a réduit l’œdème induit à la carraghénine.',
];

interface Call { sql: string; parameters: unknown[] }

function fakeDatabase(calls: Call[], options: { assertions?: number; validated?: boolean } = {}): DataSource {
  const count = options.assertions ?? STATEMENTS.length;
  const query = async (sql: string, parameters: unknown[] = []) => {
    calls.push({ sql, parameters });
    if (sql.includes('FROM botanical_species'))
      return [{ scientificName: 'Alstonia boonei', validationStatus: options.validated === false ? 'pending' : 'validated' }];
    if (sql.includes('FROM species_synonyms')) return [{ name: 'Alstonia congensis' }];
    if (sql.includes('FROM documentary_assertions'))
      return STATEMENTS.slice(0, count).map((statement, index) => ({
        category: ['traditional_use', 'toxicity', 'therapeutic_indication'][index] ?? 'traditional_use',
        evidenceNature: 'clinical', statement, population: '', plantPart: '', reference: `10.1/${index}`,
      }));
    if (sql.includes('FROM species_metabolite_evidence'))
      return [{ name: 'échitamine', chemicalClass: 'alcaloïde', articleCount: 4 }];
    if (sql.includes('INSERT INTO ai_syntheses')) return [{ id: 'synthesis-1' }];
    return [];
  };
  return { query, transaction: async (work: (m: { query: typeof query }) => Promise<unknown>) => work({ query }) } as unknown as DataSource;
}

function serviceWith(calls: Call[], answer: string | Error, options: { assertions?: number; validated?: boolean } = {}) {
  class TestService extends AiSynthesisService {
    protected override provider(): AiProvider {
      return {
        name: 'anthropic',
        model: 'claude-opus-5-5',
        complete: async () => {
          if (answer instanceof Error) throw answer;
          return { text: answer, model: 'claude-opus-5-5', responseId: 'msg_test' };
        },
      };
    }

    runJob() { return this.run({ id: 'synthesis-1', speciesId: 'species-1' }); }
    // `start()` lit l'environnement du serveur : ce que ce test vérifie est la lecture, qui le précède.
    readFor(speciesId: string) { return this.readInput(speciesId); }
  }
  return new TestService(fakeDatabase(calls, options), unusedQuota());
}

/**
 * Le service prend un `AiQuotaService` depuis le point 9 (ADR-0034). Ces tests exercent la lecture, l'appel au
 * fournisseur et l'écriture, jamais la mise en file, donc le quota n'a rien à décider ici. Il échoue bruyamment
 * plutôt que de rendre une valeur par défaut : un test qui franchirait ce chemin doit le dire, pas passer en
 * silence avec une borne inventée.
 */
function unusedQuota(): AiQuotaService {
  return new Proxy({} as AiQuotaService, {
    get(_target, property) {
      throw new Error(`Ce test ne doit pas consulter le quota (${String(property)}).`);
    },
  });
}

const GOOD = JSON.stringify({
  sections: [
    { section: 'traditional', text: 'x'.repeat(120), quotedPassages: ['employée en décoction contre la fièvre'] },
    { section: 'safety', text: 'y'.repeat(120), quotedPassages: ['Une atteinte hépatique a été décrite'] },
  ],
});

const written = (calls: Call[], fragment: string) => calls.filter((call) => call.sql.includes(fragment));

describe('production d’une synthèse', () => {
  it('écrit les sections retenues et marque l’exécution terminée', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, GOOD).runJob();
    const [update] = written(calls, "UPDATE ai_syntheses SET status = 'completed'");
    expect(update).toBeDefined();
    const sections = JSON.parse(String(update.parameters[3])) as Array<{ section: string }>;
    expect(sections.map((section) => section.section)).toEqual(['traditional', 'safety']);
    expect(update.parameters[1]).toBe('claude-opus-5-5');
    expect(update.parameters[2]).toBe('msg_test');
  });

  it('compte la couverture lui-même, sans la demander au modèle', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, GOOD).runJob();
    const [update] = written(calls, "UPDATE ai_syntheses SET status = 'completed'");
    const coverage = JSON.parse(String(update.parameters[4])) as { covered: Array<{ category: string }>; missing: string[] };
    expect(coverage.covered.map((entry) => entry.category)).toContain('toxicity');
    expect(coverage.missing).toContain('adverse_effect');
  });

  it('ne valide jamais ce qu’elle produit', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, GOOD).runJob();
    for (const call of calls) {
      expect(call.sql).not.toMatch(/reviewed_by/i);
      expect(call.sql).not.toMatch(/SET[^;]*review_status/i);
    }
  });

  it('termine sans section quand le modèle ne cite rien de validé, plutôt que d’échouer', async () => {
    const calls: Call[] = [];
    const invented = JSON.stringify({
      sections: [{ section: 'safety', text: 'z'.repeat(120), quotedPassages: ['est contre-indiquée pendant la grossesse'] }],
    });
    await serviceWith(calls, invented).runJob();
    const [update] = written(calls, "UPDATE ai_syntheses SET status = 'completed'");
    expect(JSON.parse(String(update.parameters[3]))).toEqual([]);
    // L'appel a bien eu lieu : le dire « terminé sans rien à lire » est plus juste qu'un échec.
    expect(update.parameters[5]).toBe(1);
  });

  it('enregistre un échec sans détail technique quand le fournisseur tombe', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, new AiProviderError('Le fournisseur d’IA est indisponible')).runJob();
    const [failure] = written(calls, "status = 'failed'");
    expect(failure.parameters[1]).toBe('Le fournisseur d’IA est indisponible');
  });

  it('refuse une plante non validée', async () => {
    const calls: Call[] = [];
    await expect(serviceWith(calls, GOOD, { validated: false }).readFor('species-1')).rejects.toThrow(/species_not_validated/);
    expect(written(calls, 'INSERT INTO ai_syntheses')).toHaveLength(0);
  });

  it('refuse une plante qui n’a pas assez d’affirmations validées', async () => {
    const calls: Call[] = [];
    await expect(serviceWith(calls, GOOD, { assertions: 2 }).readFor('species-1')).rejects.toThrow(/not_enough_accepted_assertions/);
    expect(written(calls, 'INSERT INTO ai_syntheses')).toHaveLength(0);
  });

  it('ne lit que des affirmations acceptées, et des sources acceptées', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, GOOD).runJob();
    const [read] = written(calls, 'FROM documentary_assertions');
    expect(read.sql).toMatch(/verification_status = 'accepted'/);
    expect(read.sql).toMatch(/s\.review_status = 'accepted'/);
  });
});

describe('revue d’une synthèse', () => {
  function reviewDatabase(calls: Call[], rows: Record<string, unknown>[], exists = true) {
    const query = async (sql: string, parameters: unknown[] = []) => {
      calls.push({ sql, parameters });
      // `UPDATE ... RETURNING` rend la paire [lignes, nombre] : la forme réelle de PostgreSQL, pas une simplification.
      if (sql.includes('UPDATE ai_syntheses SET review_status')) return [rows, rows.length];
      if (sql.includes('SELECT id FROM ai_syntheses')) return exists ? [{ id: 'synthesis-1' }] : [];
      if (sql.includes("review_status = 'accepted'")) return rows;
      return [];
    };
    return { query } as unknown as DataSource;
  }

  const user = { id: 'reviewer-1' } as unknown as Parameters<AiSynthesisReviewService['review']>[3];

  it('accepte une synthèse et journalise la décision', async () => {
    const calls: Call[] = [];
    const service = new AiSynthesisReviewService(reviewDatabase(calls, [{ id: 'synthesis-1', speciesId: 'species-1' }]));
    expect(await service.review('synthesis-1', 'accepted', 'Relu, conforme aux sources.', user))
      .toEqual({ id: 'synthesis-1', reviewStatus: 'accepted' });
    const [audit] = written(calls, 'INSERT INTO audit_events');
    expect(audit.parameters[2]).toBe('synthesis_accepted');
  });

  it('refuse de retrancher une synthèse déjà tranchée', async () => {
    const calls: Call[] = [];
    const service = new AiSynthesisReviewService(reviewDatabase(calls, []));
    await expect(service.review('synthesis-1', 'accepted', '', user)).rejects.toThrow(/synthesis_not_reviewable/);
    expect(written(calls, 'INSERT INTO audit_events')).toHaveLength(0);
  });

  it('distingue une synthèse inconnue d’une synthèse déjà tranchée', async () => {
    const service = new AiSynthesisReviewService(reviewDatabase([], [], false));
    await expect(service.review('synthesis-1', 'rejected', '', user)).rejects.toThrow(/Not Found/);
  });

  it('ne rend au rapport qu’une synthèse acceptée, et la rend lisible', async () => {
    const calls: Call[] = [];
    const service = new AiSynthesisReviewService(reviewDatabase(calls, [{
      id: 'synthesis-1', provider: 'anthropic', model: 'claude-opus-5-5', modelVersion: 'claude-opus-5-5',
      sections: [
        { section: 'safety', text: 'Signaux.', quotedPassages: ['x'] },
        { section: 'traditional', text: 'Usages.', quotedPassages: ['y'] },
        { section: 'inconnue', text: 'À jeter.', quotedPassages: [] },
      ],
      coverage: { covered: [{ category: 'toxicity', count: 1 }], missing: ['interaction'] },
      assertionCount: 3, createdAt: '2026-12-12T10:00:00.000Z', reviewedAt: '2026-12-12T11:00:00.000Z',
    }]));
    const current = await service.current('species-1');
    expect(written(calls, 'FROM ai_syntheses')[0].sql).toMatch(/review_status = 'accepted'/);
    // Les sections sont remises dans l'ordre du rapport, titrées, et une section inconnue est ignorée.
    expect(current?.sections.map((section) => section.section)).toEqual(['traditional', 'safety']);
    expect(current?.sections[0].title).toBe('Usages rapportés');
    expect(current?.coverage.missing).toEqual(['interaction']);
    expect(current?.assertionCount).toBe(3);
  });

  it('rend null quand aucune synthèse n’a été acceptée', async () => {
    const service = new AiSynthesisReviewService(reviewDatabase([], []));
    expect(await service.current('species-1')).toBeNull();
  });
});
