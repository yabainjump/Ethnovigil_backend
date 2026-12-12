import { describe, expect, it } from 'vitest';
import { MAX_IMPORTED_ABSTRACT, decideAbstract } from './authorized-abstract.js';

/**
 * J10 (ADR-0034, amendement du 12 décembre 2026). Europe PMC renvoie le résumé de presque tous les articles, y
 * compris ceux qui ne sont pas en accès ouvert. Ces tests gardent la seule règle qui compte : on ne conserve que ce
 * qu'une licence libre autorise, et le refus est consigné en clair plutôt que silencieux.
 */
const ABSTRACT = 'Vernonia amygdalina leaves are used as a bitter decoction in West Africa, with reported hepatic effects.';

describe('résumé conservé à l’import', () => {
  it('conserve le résumé d’un article en accès ouvert sous licence Creative Commons', () => {
    const decision = decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'Y', license: 'cc by' });
    expect(decision.abstract).toBe(ABSTRACT);
    expect(decision.rights).toContain('cc by');
  });

  it('accepte les variantes de licence libre, casse et espaces compris', () => {
    for (const license of ['CC0', 'cc by-nc', ' cc by-sa ', 'public domain']) {
      expect(decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'Y', license }).abstract).toBe(ABSTRACT);
    }
  });

  it('refuse le résumé d’un article qui n’est pas en accès ouvert, et le dit', () => {
    const decision = decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'N', license: '' });
    expect(decision.abstract).toBe('');
    expect(decision.rights).toContain('non ouvert');
  });

  it('refuse une licence inconnue en la nommant, pour que le refus reste vérifiable', () => {
    const decision = decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'Y', license: 'elsevier user license' });
    expect(decision.abstract).toBe('');
    expect(decision.rights).toContain('elsevier user license');
  });

  it('refuse un article ouvert sans licence déclarée : l’accès n’est pas le droit de conserver', () => {
    expect(decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'Y' }).abstract).toBe('');
  });

  it('borne la longueur, pour qu’un texte intégral ne passe pas pour un résumé', () => {
    const decision = decideAbstract({ abstractText: 'a'.repeat(50_000), isOpenAccess: 'Y', license: 'cc by' });
    expect(decision.abstract).toHaveLength(MAX_IMPORTED_ABSTRACT);
  });

  it('reste muet quand aucun résumé n’est fourni', () => {
    const decision = decideAbstract({ isOpenAccess: 'Y', license: 'cc by' });
    expect(decision.abstract).toBe('');
    expect(decision.rights).toContain('aucun résumé');
  });
});
