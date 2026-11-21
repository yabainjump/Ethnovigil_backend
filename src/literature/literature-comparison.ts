// Comparaison terrain/littérature et pistes à investiguer — J6.2 (ADR-0025, cahier des charges § 20 et 22).
// Fonctions pures : aucune ne conclut à une causalité ni à une toxicité; elles signalent ce qui mérite une investigation.

/** Manifestation de terrain rattachée à une espèce, par identification validée (J4) ou par nom scientifique présumé. */
export interface FieldEvent {
  observationId: string; speciesId: string | null; link: 'confirmed' | 'presumed' | 'none'; plantLabel: string;
  normalizedTermId: string | null; normalizedTerm: string; normalizationStatus: string; bodySystems: readonly string[];
  severity: string; evolution: string;
}

/** Affirmation documentaire validée, avec ses références acceptées. */
export interface LiteratureAssertion {
  id: string; speciesId: string; category: string; evidenceNature: string; statement: string; population: string;
  normalizedTermId: string | null; normalizedTerm: string; bodySystem: string;
  sources: Array<{ title: string; authors: string; year: number | null; journal: string; doi: string | null; url: string; passage: string; page: string }>;
}

export interface TermComparison {
  termId: string; term: string; bodySystem: string; fieldCount: number; confirmedCount: number; observations: number; assertions: LiteratureAssertion[];
}

export interface SpeciesComparison {
  both: TermComparison[]; fieldOnly: TermComparison[]; literatureOnly: TermComparison[];
  /** Affirmations sans terme du dictionnaire : affichées, mais non comparables automatiquement. */
  literatureUnlinked: LiteratureAssertion[];
  field: { observations: number; confirmedObservations: number; presumedObservations: number; manifestations: number; notNormalized: number };
}

/** Catégories documentaires comparables à des manifestations rapportées. */
export const COMPARABLE_CATEGORIES = ['adverse_effect', 'toxicity'] as const;

export function compareSpecies(events: readonly FieldEvent[], assertions: readonly LiteratureAssertion[], systemOf: (termId: string) => string): SpeciesComparison {
  const field = new Map<string, TermComparison & { observationIds: Set<string> }>();
  const observations = new Set<string>(); const confirmed = new Set<string>(); const presumed = new Set<string>();
  let notNormalized = 0;
  for (const event of events) {
    observations.add(event.observationId);
    (event.link === 'confirmed' ? confirmed : presumed).add(event.observationId);
    if (!event.normalizedTermId || (event.normalizationStatus !== 'accepted' && event.normalizationStatus !== 'modified')) { notNormalized += 1; continue; }
    const row = field.get(event.normalizedTermId) ?? { termId: event.normalizedTermId, term: event.normalizedTerm, bodySystem: systemOf(event.normalizedTermId),
      fieldCount: 0, confirmedCount: 0, observations: 0, assertions: [], observationIds: new Set<string>() };
    row.fieldCount += 1; if (event.link === 'confirmed') row.confirmedCount += 1; row.observationIds.add(event.observationId);
    field.set(event.normalizedTermId, row);
  }
  const literature = new Map<string, LiteratureAssertion[]>(); const literatureUnlinked: LiteratureAssertion[] = [];
  for (const assertion of assertions) {
    if (!(COMPARABLE_CATEGORIES as readonly string[]).includes(assertion.category)) continue;
    if (!assertion.normalizedTermId) { literatureUnlinked.push(assertion); continue; }
    literature.set(assertion.normalizedTermId, [...(literature.get(assertion.normalizedTermId) ?? []), assertion]);
  }
  const finish = ({ observationIds, ...row }: TermComparison & { observationIds: Set<string> }): TermComparison => ({ ...row, observations: observationIds.size });
  const byCount = (a: TermComparison, b: TermComparison) => b.fieldCount - a.fieldCount || b.assertions.length - a.assertions.length || a.term.localeCompare(b.term, 'fr');
  const both: TermComparison[] = []; const fieldOnly: TermComparison[] = []; const literatureOnly: TermComparison[] = [];
  for (const row of field.values()) {
    const documented = literature.get(row.termId);
    (documented ? both : fieldOnly).push({ ...finish(row), assertions: documented ?? [] });
  }
  for (const [termId, documented] of literature) {
    if (field.has(termId)) continue;
    literatureOnly.push({ termId, term: documented[0].normalizedTerm, bodySystem: documented[0].bodySystem, fieldCount: 0, confirmedCount: 0, observations: 0, assertions: documented });
  }
  return {
    both: both.sort(byCount), fieldOnly: fieldOnly.sort(byCount), literatureOnly: literatureOnly.sort(byCount), literatureUnlinked,
    field: { observations: observations.size, confirmedObservations: confirmed.size, presumedObservations: presumed.size, manifestations: events.length, notNormalized },
  };
}

export type SignalKind = 'frequent-system' | 'undocumented-term' | 'serious-outcome';
export interface InvestigationSignal { kind: SignalKind; plantLabel: string; speciesId: string | null; detail: string; count: number; observations: number; message: string }

/** Seuils des pistes (ADR-0025), volontairement bas pour une étude de thèse; à revoir avec l'équipe de recherche. */
export const SIGNAL_THRESHOLDS = { frequentManifestations: 3, frequentObservations: 2, undocumentedManifestations: 2 } as const;

/**
 * Pistes à investiguer (§ 22). Formulation imposée : « mérite une investigation complémentaire », jamais « toxique ».
 * - association fréquente plante–système;
 * - manifestation rapportée plusieurs fois avec une espèce mais absente de la littérature validée;
 * - manifestation rapportée comme sévère, avec séquelles ou décès.
 */
export function investigationSignals(events: readonly FieldEvent[], comparisons: ReadonlyMap<string, { label: string; comparison: SpeciesComparison }>, systemLabel: (value: string) => string): InvestigationSignal[] {
  const signals: InvestigationSignal[] = [];
  const bySystem = new Map<string, { plantLabel: string; speciesId: string | null; system: string; count: number; observations: Set<string> }>();
  const serious = new Map<string, { plantLabel: string; speciesId: string | null; count: number; observations: Set<string> }>();
  for (const event of events) {
    const plant = event.speciesId ?? `label:${event.plantLabel.toLocaleLowerCase('fr')}`;
    const systems = event.bodySystems.filter((value) => value && value !== 'unclassified');
    for (const system of systems) {
      const key = `${plant}|${system}`;
      const row = bySystem.get(key) ?? { plantLabel: event.plantLabel, speciesId: event.speciesId, system, count: 0, observations: new Set<string>() };
      row.count += 1; row.observations.add(event.observationId); bySystem.set(key, row);
    }
    if (event.severity === 'severe' || event.evolution === 'death' || event.evolution === 'sequelae') {
      const row = serious.get(plant) ?? { plantLabel: event.plantLabel, speciesId: event.speciesId, count: 0, observations: new Set<string>() };
      row.count += 1; row.observations.add(event.observationId); serious.set(plant, row);
    }
  }
  for (const row of bySystem.values()) {
    if (row.count < SIGNAL_THRESHOLDS.frequentManifestations || row.observations.size < SIGNAL_THRESHOLDS.frequentObservations) continue;
    const system = systemLabel(row.system).toLocaleLowerCase('fr');
    signals.push({ kind: 'frequent-system', plantLabel: row.plantLabel, speciesId: row.speciesId, detail: row.system, count: row.count, observations: row.observations.size,
      message: `Association fréquemment rapportée entre ${row.plantLabel} et des manifestations du système ${system} (${row.count} manifestations, ${row.observations.size} fiches). Elle mérite une investigation complémentaire.` });
  }
  for (const [speciesId, { label, comparison }] of comparisons) {
    for (const term of comparison.fieldOnly) {
      if (term.fieldCount < SIGNAL_THRESHOLDS.undocumentedManifestations) continue;
      signals.push({ kind: 'undocumented-term', plantLabel: label, speciesId, detail: term.term, count: term.fieldCount, observations: term.observations,
        message: `« ${term.term} » est rapporté ${term.fieldCount} fois avec ${label} mais n’apparaît pas dans la base bibliographique validée. Cette association mérite une investigation complémentaire.` });
    }
  }
  for (const row of serious.values()) {
    signals.push({ kind: 'serious-outcome', plantLabel: row.plantLabel, speciesId: row.speciesId, detail: 'severe', count: row.count, observations: row.observations.size,
      message: `${row.count} manifestation(s) rapportée(s) comme sévère(s), avec séquelles ou décès, après l’usage de ${row.plantLabel}. Ces cas méritent un examen individuel.` });
  }
  const order: Record<SignalKind, number> = { 'serious-outcome': 0, 'frequent-system': 1, 'undocumented-term': 2 };
  return signals.sort((a, b) => order[a.kind] - order[b.kind] || b.count - a.count || a.plantLabel.localeCompare(b.plantLabel, 'fr'));
}
