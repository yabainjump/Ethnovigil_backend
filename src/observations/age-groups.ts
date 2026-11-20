// Tranches d'âge J5.3 (ADR-0021), alignées sur ethnovigil_frontend/src/app/core/models/age-groups.ts.
const ADULT_BANDS: Array<[number, number]> = [[18, 24], ...Array.from({ length: 12 }, (_, index): [number, number] => [25 + index * 5, 29 + index * 5])];

export const AGE_GROUPS = ['unknown', 'newborn', 'infant', 'young-child', 'child', 'adolescent', ...ADULT_BANDS.map(([from, to]) => `${from}-${to}`), '85-plus'] as const;
export const AGE_UNITS = ['years', 'months', 'days'] as const;
export type AgeUnit = typeof AGE_UNITS[number];
export const AGE_LIMITS: Record<AgeUnit, number> = { years: 120, months: 1440, days: 3650 };

export function ageGroupsFor(value: number, unit: AgeUnit): string[] {
  if (!Number.isInteger(value) || value < 0 || value > AGE_LIMITS[unit]) return [];
  if (unit === 'days') return value <= 27 ? ['newborn'] : value < 730 ? ['infant'] : byYears(Math.floor(value / 365.25));
  if (unit === 'months') return value === 0 ? ['newborn', 'infant'] : value <= 23 ? ['infant'] : byYears(Math.floor(value / 12));
  return byYears(value);
}

function byYears(years: number): string[] {
  if (years === 0) return ['newborn', 'infant'];
  if (years === 1) return ['infant'];
  if (years <= 5) return ['young-child'];
  if (years <= 11) return ['child'];
  if (years <= 17) return ['adolescent'];
  const band = ADULT_BANDS.find(([from, to]) => years >= from && years <= to);
  return [band ? `${band[0]}-${band[1]}` : '85-plus'];
}

/** Une tranche est cohérente si elle correspond à l'âge réel, ou reste « inconnue » quand l'âge est ambigu. */
export function ageGroupConsistent(value: number | null | undefined, unit: AgeUnit, group: string): boolean {
  if (value === null || value === undefined) return (AGE_GROUPS as readonly string[]).includes(group);
  const possible = ageGroupsFor(value, unit);
  return possible.includes(group) || (possible.length > 1 && group === 'unknown');
}
