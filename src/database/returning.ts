/**
 * Sous PostgreSQL, `DataSource.query` ne renvoie pas la même chose selon la requête :
 *
 * - un `SELECT` renvoie les lignes, `[{ id: … }]` ;
 * - un `INSERT … RETURNING` renvoie **aussi** les lignes, `[{ id: … }]` ;
 * - un `UPDATE … RETURNING` et un `DELETE … RETURNING` renvoient **une paire** `[lignes, nombre de lignes
 *   touchées]`, donc `[[{ id: … }], 1]`, et `[[], 0]` quand aucune ligne ne correspond.
 *
 * Autrement dit, la forme dépend du verbe, et rien dans le code appelant ne le signale. Les quatre formes ont été
 * relevées côte à côte le 12 décembre 2026 contre PostgreSQL 18. Le piège est silencieux et
 * coûteux : `result[0]` d'un `UPDATE … RETURNING` est un tableau, donc toujours vrai, même vide. Un `if (!result[0])
 * throw new NotFoundException()` ne se déclenche jamais, et `return result[0]` renvoie `[{ … }]` au lieu de
 * `{ … }`. C'est ainsi que l'enregistrement d'un résumé sur une source inexistante répondait 200, et que la mise en
 * pause d'un travail déjà terminé passait pour un succès.
 *
 * Ces deux fonctions lisent le résultat sans supposer la forme, pour que le code appelant redevienne lisible.
 */

/** Les lignes renvoyées, quelle que soit la forme du résultat. */
export function returnedRows<T>(result: unknown): T[] {
  if (!Array.isArray(result)) return [];
  // La paire d'un UPDATE … RETURNING : deux éléments, un tableau puis un nombre. Une ligne de SELECT est toujours
  // un objet, jamais un tableau, donc la distinction est sûre.
  if (result.length === 2 && Array.isArray(result[0]) && typeof result[1] === 'number') return result[0] as T[];
  return result as T[];
}

/** La première ligne renvoyée, ou `null` quand la requête n'a touché aucune ligne. */
export function returnedRow<T>(result: unknown): T | null {
  return returnedRows<T>(result)[0] ?? null;
}
