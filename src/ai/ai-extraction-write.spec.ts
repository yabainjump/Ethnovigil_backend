import type { DataSource } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { AiExtractionService } from './ai-extraction.service.js';
import { AiProviderError, type AiProvider } from './ai-provider.js';

/**
 * Point 2 de l'ADR-0034 : une sortie de modèle n'est jamais une donnée. Ce test exécute le flux complet d'une
 * extraction — lecture de l'espèce et de la source, appel du fournisseur, écriture — contre une base factice qui
 * enregistre chaque requête, et vérifie ce qui est écrit. Aucun appel distant, aucune base.
 */
const ABSTRACT = [
  'Vernonia amygdalina leaves are used as a bitter decoction in West Africa.',
  'Oral administration of the aqueous leaf extract at 400 mg/kg for 28 days caused hepatic enzyme',
  'elevation in Wistar rats, without mortality at the doses tested in this subchronic study.',
].join(' ');

interface Call { sql: string; parameters: unknown[] }

function fakeDatabase(calls: Call[]): DataSource {
  const query = async (sql: string, parameters: unknown[] = []) => {
    calls.push({ sql, parameters });
    if (sql.includes('FROM botanical_species'))
      return [{ scientificName: 'Vernonia amygdalina', validationStatus: 'validated' }];
    if (sql.includes('FROM scientific_sources'))
      return [{
        title: 'Subchronic toxicity', containerTitle: 'J. Ethnopharmacol.', authors: ['Okonkwo A'],
        publicationYear: 2021, doi: '10.1016/j.jep.2021.03', authorizedAbstract: ABSTRACT, reviewStatus: 'accepted',
      }];
    if (sql.includes('FROM species_synonyms')) return [{ name: 'Vernonia giorgii' }];
    if (sql.includes('INSERT INTO documentary_assertions')) return [{ id: 'assertion-1' }];
    return [];
  };
  return {
    query,
    transaction: async (work: (manager: { query: typeof query }) => Promise<unknown>) => work({ query }),
  } as unknown as DataSource;
}

function serviceWith(calls: Call[], answer: string | Error) {
  class TestService extends AiExtractionService {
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

    runJob() {
      return this.run({ id: 'run-1', speciesId: 'species-1', sourceId: 'source-1', requestedBy: 'reviewer-1' });
    }
  }
  return new TestService(fakeDatabase(calls));
}

const PROPOSAL = {
  category: 'toxicity',
  evidenceNature: 'experimental',
  statement: 'Le résumé rapporte une élévation des enzymes hépatiques chez le rat.',
  plantPart: 'feuilles',
  preparation: 'extrait aqueux',
  administrationRoute: 'orale',
  reportedDose: '400 mg/kg',
  reportedDuration: '28 jours',
  population: 'rats Wistar',
  quotedPassage: 'hepatic enzyme elevation in Wistar rats',
};

describe('écriture des propositions', () => {
  it('écrit une affirmation en attente, sa source et son lien avec l’extraction', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, JSON.stringify({ assertions: [PROPOSAL] })).runJob();
    const assertion = calls.find((call) => call.sql.includes('INSERT INTO documentary_assertions'));
    expect(assertion, 'une affirmation doit être écrite').toBeDefined();
    // Le statut n'est pas donné : la colonne vaut `pending` par défaut, et rien ici ne peut le changer.
    expect(assertion!.sql).not.toMatch(/verification_status/);
    expect(assertion!.parameters).toContain('toxicity');
    expect(calls.some((call) => call.sql.includes('INSERT INTO assertion_sources'))).toBe(true);
    const link = calls.find((call) => call.sql.includes('INSERT INTO ai_extraction_assertions'));
    expect(link!.parameters).toEqual(['assertion-1', 'run-1', PROPOSAL.quotedPassage]);
  });

  it('marque l’extraction terminée avec son compte de propositions', async () => {
    const calls: Call[] = [];
    const invented = { ...PROPOSAL, quotedPassage: 'the extract was lethal at every dose tested here' };
    await serviceWith(calls, JSON.stringify({ assertions: [PROPOSAL, invented] })).runJob();
    const completion = calls.find((call) => call.sql.includes("status = 'completed'"));
    expect(completion!.parameters).toEqual(['run-1', 'claude-opus-5-5', 'msg_test', 1, 1]);
  });

  it('n’écrit aucune affirmation quand le modèle n’a rien de citable à proposer', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, JSON.stringify({ assertions: [] })).runJob();
    expect(calls.some((call) => call.sql.includes('INSERT INTO documentary_assertions'))).toBe(false);
    expect(calls.some((call) => call.sql.includes("status = 'completed'"))).toBe(true);
  });

  it('consigne un échec de fournisseur sans détail technique, et n’écrit rien', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, new AiProviderError("Le fournisseur d'IA est indisponible")).runJob();
    expect(calls.some((call) => call.sql.includes('INSERT INTO documentary_assertions'))).toBe(false);
    const failure = calls.find((call) => call.sql.includes("status = 'failed'"));
    expect(failure!.parameters).toEqual(['run-1', "Le fournisseur d'IA est indisponible"]);
  });

  it('ne lit que l’espèce, ses synonymes et la source', async () => {
    const calls: Call[] = [];
    await serviceWith(calls, JSON.stringify({ assertions: [] })).runJob();
    const reads = calls.filter((call) => call.sql.trimStart().toUpperCase().startsWith('SELECT'));
    expect(reads).toHaveLength(3);
    for (const read of reads)
      expect(read.sql).toMatch(/botanical_species|scientific_sources|species_synonyms/);
  });
});
