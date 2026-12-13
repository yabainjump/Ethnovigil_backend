/**
 * Niveaux du découpage administratif (ADR-0021 amendé), du plus large au plus fin. L'ordre de ce tableau est la
 * règle : le parent d'un niveau est toujours celui qui le précède, et une région n'a pas de parent.
 */
export const AREA_KINDS = ['region', 'department', 'subdivision', 'locality'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];

export function parentKindOf(kind: AreaKind): AreaKind | null {
  const index = AREA_KINDS.indexOf(kind);
  return index > 0 ? AREA_KINDS[index - 1] : null;
}

export function sqlList(values: readonly string[]): string {
  return values.map((value) => `'${value}'`).join(',');
}
