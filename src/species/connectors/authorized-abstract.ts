/**
 * J10 (ADR-0034, amendé le 12 décembre 2026) : à quelle condition le résumé d'un article peut-il être conservé
 * dans la base ?
 *
 * Europe PMC renvoie `abstractText` pour presque tous les articles, y compris ceux qui ne sont pas en accès
 * ouvert. Le renvoyer n'est pas l'autoriser : conserver le résumé d'un article sous droits réservés engagerait le
 * projet. La règle retenue est donc stricte — accès ouvert **et** licence libre explicitement nommée. Pour tout le
 * reste, le champ reste vide, et un réviseur peut toujours recopier le résumé à la main, sous sa responsabilité.
 */

import { cleanScientificText } from './scientific-text.js';

/** Licences qui autorisent la conservation et la réutilisation du texte, telles qu'Europe PMC les nomme. */
const OPEN_LICENCES = ['cc0', 'cc by', 'cc by-sa', 'cc by-nc', 'cc by-nc-sa', 'cc by-nd', 'cc by-nc-nd', 'public domain'];

/** Au-delà, ce n'est plus un résumé : on ne conserve pas un texte intégral déguisé. */
export const MAX_IMPORTED_ABSTRACT = 12_000;

export interface AbstractDecision {
  /** Le résumé à conserver, ou la chaîne vide quand la licence ne l'autorise pas. */
  abstract: string;
  /** Ce que la base enregistre dans `rights`, pour que la décision reste lisible plus tard. */
  rights: string;
  license: string;
}

/**
 * Décide ce qui peut être conservé d'un enregistrement Europe PMC. `isOpenAccess` vaut « Y » ou « N », `license`
 * est libre et parfois absente.
 */
export function decideAbstract(row: {
  abstractText?: unknown; isOpenAccess?: unknown; license?: unknown;
}): AbstractDecision {
  const license = String(row.license ?? '').trim().toLowerCase();
  const openAccess = String(row.isOpenAccess ?? '').trim().toUpperCase() === 'Y';
  const abstract = cleanScientificText(row.abstractText);
  if (!abstract) return { abstract: '', rights: 'Métadonnées Europe PMC ; aucun résumé fourni.', license };
  // Le motif nomme la cause réelle du refus, et non la première qui vient. Un article sous « cc by » mais fermé
  // existe : écrire « licence « cc by » » comme motif laisserait croire à une erreur. Relevé le 12 décembre 2026,
  // sur cinq articles parmi cinquante-six.
  if (!openAccess || !OPEN_LICENCES.includes(license)) {
    const causes: string[] = [];
    if (!openAccess) causes.push('article non en accès ouvert');
    if (!license) causes.push('licence non indiquée');
    else if (!OPEN_LICENCES.includes(license)) causes.push(`licence « ${license} » hors liste libre`);
    return { abstract: '', rights: `Métadonnées Europe PMC ; résumé non conservé (${causes.join(' ; ')}).`, license };
  }
  return {
    abstract: abstract.slice(0, MAX_IMPORTED_ABSTRACT),
    rights: `Résumé conservé sous licence ${license}, fourni par Europe PMC.`,
    license,
  };
}
