import { describe, expect, it } from 'vitest';

import { ASSERTION_CATEGORIES, SYSTEM_PROMPT } from './ai-extraction.prompt.js';

/**
 * Ce que trois séries d'extractions réelles ont coûté à établir, le 12 décembre 2026.
 *
 * Les neuf catégories de `documentary_assertions` viennent de J4.2, écrites pour l'enquête de terrain. L'aide
 * documentaire lit surtout de la pharmacologie expérimentale. Sans définition explicite, le modèle lit chaque
 * catégorie au sens courant et se trompe de façon régulière ; avec une définition trop étroite, il s'abstient sur
 * des articles entièrement exploitables. Les règles ci-dessous sont le réglage mesuré, pas une préférence.
 *
 * Ces tests ne jugent pas la qualité des extractions — cela demande des appels réels et facturés. Ils empêchent
 * seulement qu'on reperde l'acquis en simplifiant le prompt.
 */
describe('SYSTEM_PROMPT', () => {
  it('définit chacune des catégories que le schéma accepte', () => {
    // Une catégorie ajoutée au schéma sans être définie ici serait lue au sens courant par le modèle.
    for (const category of ASSERTION_CATEGORIES) {
      expect(SYSTEM_PROMPT, `catégorie non définie dans le prompt : ${category}`).toContain(`- ${category} :`);
    }
  });

  it('écarte les trois confusions relevées sur des extractions réelles', () => {
    // Un protocole d'extraction au méthanol était proposé comme « préparation » traditionnelle.
    expect(SYSTEM_PROMPT).toMatch(/protocole d'extraction de laboratoire n'en est pas une/);
    // Une activité larvicide était proposée comme « toxicité » de la plante : lu vite, cela se retourne.
    expect(SYSTEM_PROMPT).toMatch(/jamais une toxicité de la plante/);
    // L'effet d'une association était attribué à la plante seule.
    expect(SYSTEM_PROMPT).toMatch(/plutôt que de l'attribuer à la plante seule/);
  });

  it('demande de nommer le sujet de l’observation au lieu de s’abstenir', () => {
    // Deuxième relevé : réserver les propositions à l'humain a fait tomber la série de 37 à 2 propositions, en
    // supprimant des résultats pharmacologiques réels. Ce qu'il faut est la qualification, pas l'abstention.
    expect(SYSTEM_PROMPT).toMatch(/Sujet de l’étude/);
    expect(SYSTEM_PROMPT).toMatch(/dis dans l'énoncé sur quoi l'observation a été faite/);
    expect(SYSTEM_PROMPT).toMatch(/chez l'humain comme dans un modèle expérimental/);
  });

  it('conserve les règles qui interdisent de produire de la connaissance', () => {
    expect(SYSTEM_PROMPT).toMatch(/n'invente aucune publication/);
    expect(SYSTEM_PROMPT).toMatch(/ne déduis rien/);
    expect(SYSTEM_PROMPT).toMatch(/n'affirme aucun lien de cause à effet/);
    expect(SYSTEM_PROMPT).toMatch(/citer un passage copié mot pour mot/);
  });
});
