/**
 * J10 (ADR-0034, amendé le 12 décembre 2026) : à quelle condition le résumé d'un article peut-il être conservé
 * dans la base ?
 *
 * Europe PMC renvoie `abstractText` pour presque tous les articles, y compris ceux qui ne sont pas en accès
 * ouvert. Le renvoyer n'est pas l'autoriser : conserver le résumé d'un article sous droits réservés engagerait le
 * projet. La règle retenue est donc stricte — accès ouvert **et** licence libre explicitement nommée. Pour tout le
 * reste, le champ reste vide, et un réviseur peut toujours recopier le résumé à la main, sous sa responsabilité.
 */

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
  const abstract = String(row.abstractText ?? '').trim();
  if (!abstract) return { abstract: '', rights: 'Métadonnées Europe PMC ; aucun résumé fourni.', license };
  if (!openAccess || !OPEN_LICENCES.includes(license))
    return {
      abstract: '',
      rights: license
        ? `Métadonnées Europe PMC ; résumé non conservé (licence « ${license} »).`
        : 'Métadonnées Europe PMC ; résumé non conservé (article non ouvert).',
      license,
    };
  return {
    abstract: abstract.slice(0, MAX_IMPORTED_ABSTRACT),
    rights: `Résumé conservé sous licence ${license}, fourni par Europe PMC.`,
    license,
  };
}
