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
    expect(decision.rights).toContain('non en accès ouvert');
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

  // Relevé le 12 décembre 2026 sur 56 références réelles : cinq articles portent une licence libre tout en étant
  // fermés. Le motif disait alors « licence « cc by » », ce qui faisait passer un refus légitime pour une erreur.
  it('impute le refus à l’accès et non à la licence quand la licence est libre', () => {
    const decision = decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'N', license: 'cc by' });
    expect(decision.abstract).toBe('');
    expect(decision.rights).toContain('non en accès ouvert');
    expect(decision.rights).not.toMatch(/licence « cc by » hors liste/);
  });

  it('nomme les deux causes quand les deux manquent', () => {
    const decision = decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'N', license: 'elsevier user license' });
    expect(decision.rights).toContain('non en accès ouvert');
    expect(decision.rights).toContain('elsevier user license');
  });

  it('dit que la licence manque, plutôt que de prétendre l’article fermé', () => {
    const decision = decideAbstract({ abstractText: ABSTRACT, isOpenAccess: 'Y', license: '' });
    expect(decision.rights).toContain('licence non indiquée');
    expect(decision.rights).not.toContain('non en accès ouvert');
  });

  // Le résumé part vers le modèle de langage : un passage cité sans balisage doit pouvoir s'y retrouver (point 8
  // de l'ADR-0034), sans quoi le garde-fou écarterait des propositions correctes.
  it('nettoie le balisage du résumé conservé', () => {
    const decision = decideAbstract({
      abstractText: 'Leaves of &lt;i&gt;Vernonia amygdalina&lt;/i&gt; reduced glucose (p &lt; 0.05).',
      isOpenAccess: 'Y',
      license: 'cc by',
    });
    expect(decision.abstract).toBe('Leaves of Vernonia amygdalina reduced glucose (p < 0.05).');
  });
});
