import { describe, expect, it } from 'vitest';

import { ASSERTION_CATEGORIES } from './ai-extraction.prompt.js';
import {
  SYNTHESIS_SECTIONS, SYNTHESIS_SYSTEM_PROMPT, buildSynthesisPrompt, citableText, containsPassage, coverageOf,
  parseSynthesis, type SynthesisInput,
} from './ai-synthesis.prompt.js';

const input = (overrides: Partial<SynthesisInput> = {}): SynthesisInput => ({
  scientificName: 'Alstonia boonei',
  synonyms: ['Alstonia congensis'],
  assertions: [
    {
      category: 'traditional_use', evidenceNature: 'traditional_report',
      statement: 'L’écorce est employée en décoction contre la fièvre dans plusieurs régions du Cameroun.',
      population: 'adultes', plantPart: 'écorce', reference: '10.1/aaa',
    },
    {
      category: 'toxicity', evidenceNature: 'clinical',
      statement: 'Une atteinte hépatique et rénale a été décrite après consommation d’un produit contenant trois plantes.',
      population: 'adulte', plantPart: '', reference: '10.1/bbb',
    },
    {
      category: 'therapeutic_indication', evidenceNature: 'experimental',
      statement: 'Chez le rat, un extrait aqueux a réduit l’œdème induit à la carraghénine.',
      population: '', plantPart: 'feuille', reference: '10.1/ccc',
    },
  ],
  metabolites: [{ name: 'échitamine', chemicalClass: 'alcaloïde indolique', articleCount: 4 }],
  ...overrides,
});

const answer = (sections: unknown) => JSON.stringify({ sections });

describe('texte envoyé pour une synthèse', () => {
  it("n'envoie que l'espèce, ses synonymes, les énoncés validés et les métabolites acceptés", () => {
    const prompt = buildSynthesisPrompt(input());
    expect(prompt).toContain('Alstonia boonei');
    expect(prompt).toContain('Alstonia congensis');
    expect(prompt).toContain('L’écorce est employée en décoction');
    expect(prompt).toContain('échitamine');
    expect(prompt).toContain('4 articles');
    // Rien du terrain ne peut y entrer : le type d'entrée ne le décrit pas, et le texte ne le nomme pas.
    expect(prompt).not.toMatch(/répondant|enquête|observation|village|latitude/i);
  });

  it('dit combien d’affirmations ont été validées, et par qui elles l’ont été', () => {
    expect(buildSynthesisPrompt(input())).toContain('Affirmations documentaires acceptées par un réviseur (3)');
    expect(SYNTHESIS_SYSTEM_PROMPT).toMatch(/un réviseur humain a déjà vérifiées et acceptées/);
  });

  it('dit qu’il n’y a aucun métabolite plutôt que de taire la question', () => {
    expect(buildSynthesisPrompt(input({ metabolites: [] }))).toContain('Aucun métabolite accepté');
  });

  it('interdit la causalité et la conclusion d’efficacité', () => {
    expect(SYNTHESIS_SYSTEM_PROMPT).toMatch(/n'affirme aucun lien de cause à effet/);
    expect(SYNTHESIS_SYSTEM_PROMPT).toMatch(/ne conclus pas à l'efficacité ni à l'innocuité/);
    expect(SYNTHESIS_SYSTEM_PROMPT).toMatch(/n'ajoute aucun fait/);
  });

  it('ne rend citables que les énoncés validés, jamais la consigne ni les métabolites', () => {
    const citable = citableText(input());
    expect(citable).toContain('L’écorce est employée en décoction');
    expect(citable).not.toContain('échitamine');
    expect(citable).not.toContain('Alstonia boonei');
  });
});

describe('garde-fou du point 8 appliqué à une synthèse', () => {
  const body = 'Les affirmations validées rapportent un usage traditionnel de l’écorce, et une atteinte hépatique décrite après la consommation d’un produit composite.';

  it('retient une section qui cite un énoncé validé', () => {
    const { kept, discarded } = parseSynthesis(
      answer([{ section: 'traditional', text: body, quotedPassages: ['employée en décoction contre la fièvre'] }]),
      input(),
    );
    expect(discarded).toBe(0);
    expect(kept).toHaveLength(1);
    expect(kept[0].section).toBe('traditional');
    expect(kept[0].quotedPassages).toEqual(['employée en décoction contre la fièvre']);
  });

  it('écarte une section dont le passage ne figure dans aucun énoncé validé', () => {
    // Le cas qui compte : une phrase vraisemblable, mais que personne n'a validée.
    const { kept, discarded } = parseSynthesis(
      answer([{ section: 'safety', text: body, quotedPassages: ['est contre-indiquée pendant la grossesse'] }]),
      input(),
    );
    expect(kept).toHaveLength(0);
    expect(discarded).toBe(1);
  });

  it('écarte une section qui ne cite que la consigne ou un nom de molécule', () => {
    const { kept } = parseSynthesis(
      answer([{ section: 'experimental', text: body, quotedPassages: ['échitamine (alcaloïde indolique)'] }]),
      input(),
    );
    expect(kept).toHaveLength(0);
  });

  it('ne garde que les passages retrouvables quand une section en cite plusieurs', () => {
    const { kept } = parseSynthesis(
      answer([{
        section: 'traditional', text: body,
        quotedPassages: ['employée en décoction contre la fièvre', 'selon une enquête menée au Nigeria'],
      }]),
      input(),
    );
    expect(kept[0].quotedPassages).toEqual(['employée en décoction contre la fièvre']);
  });

  it('accepte un passage recopié aux espaces et apostrophes près', () => {
    expect(containsPassage("L’écorce est  employée en décoction", "l'écorce est employée en décoction")).toBe(true);
    // Mais pas un passage trop court pour prouver quoi que ce soit.
    expect(containsPassage('L’écorce est employée', 'écorce')).toBe(false);
  });

  it('ne retient pas une section vide, et ne la compte pas comme écartée', () => {
    const { kept, discarded } = parseSynthesis(
      answer([
        { section: 'traditional', text: body, quotedPassages: ['employée en décoction contre la fièvre'] },
        { section: 'experimental', text: '', quotedPassages: [] },
      ]),
      input(),
    );
    expect(kept).toHaveLength(1);
    expect(discarded).toBe(0);
  });

  it('écarte une section inconnue et une section rendue deux fois', () => {
    const { kept, discarded } = parseSynthesis(
      answer([
        { section: 'traditional', text: body, quotedPassages: ['employée en décoction contre la fièvre'] },
        { section: 'conclusion', text: body, quotedPassages: ['employée en décoction contre la fièvre'] },
        { section: 'traditional', text: body, quotedPassages: ['une atteinte hépatique et rénale a été décrite'] },
      ]),
      input(),
    );
    expect(kept).toHaveLength(1);
    expect(discarded).toBe(2);
  });

  it('remet les sections dans l’ordre du rapport', () => {
    const { kept } = parseSynthesis(
      answer([
        { section: 'safety', text: body, quotedPassages: ['une atteinte hépatique et rénale a été décrite'] },
        { section: 'traditional', text: body, quotedPassages: ['employée en décoction contre la fièvre'] },
      ]),
      input(),
    );
    expect(kept.map((section) => section.section)).toEqual(['traditional', 'safety']);
    expect(SYNTHESIS_SECTIONS.indexOf(kept[0].section)).toBeLessThan(SYNTHESIS_SECTIONS.indexOf(kept[1].section));
  });

  it('rend une liste vide sur une réponse qui n’est pas du JSON', () => {
    expect(parseSynthesis('Je ne peux pas répondre.', input()).kept).toHaveLength(0);
  });
});

describe('couverture des affirmations validées', () => {
  it('compte les catégories présentes et nomme celles qui manquent', () => {
    const coverage = coverageOf(input().assertions, ASSERTION_CATEGORIES);
    expect(coverage.covered).toEqual([
      { category: 'traditional_use', count: 1 },
      { category: 'therapeutic_indication', count: 1 },
      { category: 'toxicity', count: 1 },
    ]);
    expect(coverage.missing).toContain('adverse_effect');
    expect(coverage.missing).toContain('risk_population');
    expect(coverage.missing).not.toContain('toxicity');
    // Les neuf catégories sont réparties entre les deux listes, sans perte ni doublon.
    expect(coverage.covered.length + coverage.missing.length).toBe(ASSERTION_CATEGORIES.length);
  });

  it('ne compte rien quand aucune affirmation n’est validée', () => {
    const coverage = coverageOf([], ASSERTION_CATEGORIES);
    expect(coverage.covered).toEqual([]);
    expect(coverage.missing).toHaveLength(ASSERTION_CATEGORIES.length);
  });
});
