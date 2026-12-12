import { describe, expect, it } from 'vitest';
import {
  MAX_PROPOSALS, buildUserPrompt, containsPassage, parseProposals, type ExtractionInput,
} from './ai-extraction.prompt.js';

const ABSTRACT = [
  'Vernonia amygdalina leaves are widely used in West Africa as a bitter decoction.',
  'In this study, oral administration of the aqueous leaf extract at 400 mg/kg for 28 days caused',
  'hepatic enzyme elevation in Wistar rats. No mortality was observed. Pregnant women are advised',
  'against prolonged use because of reported uterine stimulation.',
].join(' ');

const INPUT: ExtractionInput = {
  scientificName: 'Vernonia amygdalina',
  synonyms: ['Vernonia giorgii'],
  sourceTitle: 'Subchronic toxicity of Vernonia amygdalina leaf extract',
  sourceContainer: 'Journal of Ethnopharmacology',
  sourceAuthors: ['Okonkwo A', 'Diallo M'],
  sourceYear: 2021,
  sourceDoi: '10.1016/j.jep.2021.03',
  authorizedAbstract: ABSTRACT,
};

function answer(assertions: unknown[]): string {
  return JSON.stringify({ assertions });
}

const VALID = {
  category: 'toxicity',
  evidenceNature: 'experimental',
  statement: 'Le résumé rapporte une élévation des enzymes hépatiques chez le rat Wistar.',
  plantPart: 'feuilles',
  preparation: 'extrait aqueux',
  administrationRoute: 'orale',
  reportedDose: '400 mg/kg',
  reportedDuration: '28 jours',
  population: 'rats Wistar',
  quotedPassage: 'hepatic enzyme elevation in Wistar rats',
};

describe('construction de la requête envoyée au fournisseur', () => {
  it("n'envoie que l'espèce, la source et le résumé autorisé", () => {
    const prompt = buildUserPrompt(INPUT);
    expect(prompt).toContain('Vernonia amygdalina');
    expect(prompt).toContain('Journal of Ethnopharmacology');
    expect(prompt).toContain('hepatic enzyme elevation');
    // Ce que le prompt ne doit jamais pouvoir porter : le type d'entrée ne l'expose pas, et rien ne l'y ajoute.
    expect(prompt).not.toMatch(/enquête|répondant|informateur|latitude|longitude|verbatim/i);
    // « observation » n'y figure que comme nature de preuve du vocabulaire J4.2, jamais comme donnée de terrain.
    expect(prompt.match(/observation/gi) ?? []).toHaveLength(
      (prompt.match(/field_observation/gi) ?? []).length,
    );
  });

  it('borne le résumé envoyé', () => {
    const prompt = buildUserPrompt({ ...INPUT, authorizedAbstract: 'a'.repeat(50_000) });
    expect(prompt.length).toBeLessThan(14_000);
  });
});

describe('relecture de la réponse du modèle', () => {
  it('retient une proposition complète qui cite le résumé', () => {
    const { kept, discarded } = parseProposals(answer([VALID]), ABSTRACT);
    expect(discarded).toBe(0);
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ category: 'toxicity', reportedDose: '400 mg/kg' });
  });

  it('écarte une proposition dont le passage est absent du résumé', () => {
    const invented = { ...VALID, quotedPassage: 'renal failure was observed in every treated animal' };
    const { kept, discarded } = parseProposals(answer([invented]), ABSTRACT);
    expect(kept).toHaveLength(0);
    expect(discarded).toBe(1);
  });

  it('écarte une catégorie ou une nature de preuve inventée', () => {
    const { kept, discarded } = parseProposals(
      answer([{ ...VALID, category: 'pharmacology' }, { ...VALID, evidenceNature: 'rumeur' }]),
      ABSTRACT,
    );
    expect(kept).toHaveLength(0);
    expect(discarded).toBe(2);
  });

  it('supporte une réponse entourée de texte ou de balises de code', () => {
    const raw = `Voici le résultat :\n\`\`\`json\n${answer([VALID])}\n\`\`\`\nFin.`;
    expect(parseProposals(raw, ABSTRACT).kept).toHaveLength(1);
  });

  it('rend une liste vide sur une réponse illisible, sans lever', () => {
    expect(parseProposals('je ne peux pas répondre', ABSTRACT)).toEqual({ kept: [], discarded: 0 });
  });

  it('borne le nombre de propositions retenues', () => {
    const many = Array.from({ length: MAX_PROPOSALS + 5 }, () => VALID);
    expect(parseProposals(answer(many), ABSTRACT).kept).toHaveLength(MAX_PROPOSALS);
  });
});

describe('contrôle du passage cité', () => {
  it('accepte une citation fidèle malgré la casse et les espaces', () => {
    expect(containsPassage(ABSTRACT, '  HEPATIC   enzyme elevation in Wistar rats ')).toBe(true);
  });

  it('accepte une apostrophe ou un tiret typographique recopié autrement', () => {
    expect(containsPassage("l’extrait aqueux — administré par voie orale", "l'extrait aqueux - administré par voie orale"))
      .toBe(true);
  });

  it('refuse un extrait trop court pour prouver quoi que ce soit', () => {
    expect(containsPassage(ABSTRACT, 'rats')).toBe(false);
  });

  it('refuse un extrait absent', () => {
    expect(containsPassage(ABSTRACT, 'the extract was lethal at every dose tested')).toBe(false);
  });
});
