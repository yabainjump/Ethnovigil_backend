/**
 * Europe PMC, PubMed et Crossref renvoient des titres et des résumés balisés : « &lt;i&gt;Acacia senegal&lt;/i&gt; »
 * ou « <i>In Vitro</i> » selon l'article, parfois les deux formes dans la même réponse. Relevé le 12 décembre 2026
 * sur huit espèces réelles du catalogue.
 *
 * Laisser ce balisage en base a deux conséquences. Le réviseur lit « &lt;i&gt; » au milieu d'une phrase. Et surtout,
 * le modèle de langage de J10 reçoit ce texte : s'il cite un passage en le débarrassant du balisage, le passage ne
 * se retrouve plus dans le texte envoyé et la proposition est écartée à tort par le point 8 de l'ADR-0034. Le
 * garde-fou le plus utile de la couche IA serait alors neutralisé par du bruit typographique.
 *
 * Ce nettoyage n'interprète rien : il retire une mise en forme et décode des entités. Aucun mot n'est changé, aucun
 * ordre n'est modifié, rien n'est résumé.
 */

const ENTITIES: Array<[RegExp, string]> = [
  [/&lt;/gi, '<'],
  [/&gt;/gi, '>'],
  [/&quot;/gi, '"'],
  [/&apos;/gi, "'"],
  [/&nbsp;/gi, ' '],
  // En dernier : décoder « &amp; » avant les autres recréerait des entités à partir de « &amp;lt; ».
  [/&amp;/gi, '&'],
];

/**
 * Ne retire qu'une balise plausible : un chevron suivi immédiatement d'une lettre ou d'une barre oblique. « p < 0.05 »
 * et « 10 < n » restent intacts, parce qu'un espace suit le chevron.
 */
const TAG = /<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/gi;

function decode(text: string): string {
  let result = text.replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => codePoint(parseInt(hex, 16)));
  result = result.replace(/&#(\d+);/g, (_, digits: string) => codePoint(Number(digits)));
  for (const [pattern, replacement] of ENTITIES) result = result.replace(pattern, replacement);
  return result;
}

function codePoint(value: number): string {
  // Un point de code hors plage, ou un caractère de contrôle, est remplacé par une espace plutôt que de faire
  // échouer tout l'import.
  if (!Number.isFinite(value) || value < 32 || value > 0x10ffff) return ' ';
  try { return String.fromCodePoint(value); } catch { return ' '; }
}

/** Retire la mise en forme et les entités d'un titre, d'un nom de revue ou d'un résumé scientifique. */
export function cleanScientificText(value: unknown): string {
  let text = String(value ?? '');
  if (!text) return '';
  // Retirer puis décoder, jusqu'à ce que le texte ne change plus : une balise peut être échappée une fois
  // (« &lt;i&gt; ») ou deux (« &amp;lt;i&amp;gt; »), et les deux formes doivent disparaître. Trois passes au plus,
  // pour que la boucle se termine quoi qu'arrive.
  for (let pass = 0; pass < 3; pass++) {
    const next = decode(text.replace(TAG, ' '));
    if (next === text) break;
    text = next;
  }
  return text
    .replace(TAG, ' ')
    .replace(/[\t\r\n ]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    // Une balise retirée laisse une espace : « <i>Piper nigrum</i>, » donnait « Piper nigrum , ». La ponctuation
    // est recollée au mot qui la précède.
    .replace(/ +([,;:.!?)\]])/g, '$1')
    .replace(/([([]) +/g, '$1')
    .trim();
}
