// Statistiques descriptives de terrain — J6 (ADR-0023).
// Copie alignée sur ethnovigil_frontend/src/app/core/statistics/field-statistics.ts : toute modification doit être reportée
// des deux côtés, pour que le téléphone (fiches de l'enquêteur) et le serveur (toute l'étude) comptent pareil.
// Ces chiffres décrivent ce qui a été rapporté : ils n'établissent ni causalité ni toxicité.

export interface StatUse { plantParts: readonly string[]; preparationMethods: readonly string[]; administrationRoutes: readonly string[]; mixtureStatus: string }
export interface StatSource { respondentAlias: string; informantProfile: string; informantAgeGroup: string }
export interface StatEvent { reportedTerm: string; bodySystems: readonly string[]; severity: string; evolution: string; onsetCategory: string; patientAgeGroup: string }
export interface StatObservation {
  id: string; surveyId: string; localName: string; presumedScientificName: string; identificationStatus: string;
  /** Espèce du catalogue validée par un réviseur (J4) : connue du serveur seulement. */
  validatedSpeciesId?: string | null;
  uses: readonly StatUse[]; sources: readonly StatSource[]; adverseEvents: readonly StatEvent[];
}
export interface StatSurvey { id: string; locality: string }

/** Filtres du cahier des charges § 21. Les clés sont celles renvoyées dans `options` (plante, localité, terme) ou les valeurs des listes contrôlées. */
export interface StatFilters { plant?: string; locality?: string; bodySystem?: string; term?: string; plantPart?: string; preparation?: string; route?: string }

export interface Frequency { value: string; label: string; count: number; share: number }
export interface PlantRow { key: string; label: string; basis: 'scientific' | 'local'; observations: number; observationsWithManifestation: number; manifestations: number }
export interface Association { plantKey: string; plantLabel: string; value: string; label: string; count: number }
export interface Choice { key: string; label: string }

export interface FieldStatistics {
  totals: {
    surveys: number; observations: number; plants: number; identifiedSpecies: number; validatedSpecies: number; respondents: number;
    manifestations: number; observationsWithManifestation: number; associations: number;
  };
  /** Dénominateurs des parts : une même unité peut compter dans plusieurs lignes (choix multiples). */
  denominators: { observations: number; uses: number; sources: number; manifestations: number };
  frequencies: Record<FrequencyKey, Frequency[]>;
  plants: PlantRow[];
  systemAssociations: Association[];
  termAssociations: Association[];
  /** Valeurs proposées pour les filtres, calculées sur l'ensemble non filtré. */
  options: { plants: Choice[]; localities: Choice[]; terms: Choice[] };
}

export type FrequencyKey = 'terms' | 'bodySystems' | 'plantParts' | 'preparations' | 'routes' | 'mixtures' | 'localities'
  | 'informantProfiles' | 'informantAgeGroups' | 'patientAgeGroups' | 'severities' | 'evolutions' | 'onsetCategories';

export const UNCLASSIFIED_SYSTEM = 'unclassified';

/** Clé de regroupement d'un texte libre : casse, guillemets, espaces et ponctuation finale ignorés. */
export function textKey(value: string): string {
  return stripQuotes(value).toLocaleLowerCase('fr').replace(/\s+/g, ' ').trim();
}

/** Retire les guillemets d'ouverture et, en fin de texte, guillemets et ponctuation mêlés (« mal au ventre ».). */
function stripQuotes(value: string): string {
  return value.trim().replace(/^[«"“'‘\s]+/u, '').replace(/[»"”'’\s.,;:!?…]+$/u, '').trim();
}

/**
 * Plante d'une observation : le nom scientifique présumé s'il est saisi, sinon le nom local.
 * Le regroupement suit donc ce qui a été noté sur le terrain; une identification validée peut l'affiner côté serveur.
 */
export function plantOf(observation: Pick<StatObservation, 'presumedScientificName' | 'localName'>): { key: string; label: string; basis: 'scientific' | 'local' } {
  const scientific = observation.presumedScientificName.trim();
  if (scientific) return { key: `s:${textKey(scientific)}`, label: scientific.replace(/\s+/g, ' '), basis: 'scientific' };
  const local = observation.localName.trim();
  return { key: `l:${textKey(local)}`, label: local.replace(/\s+/g, ' ') || 'Nom non renseigné', basis: 'local' };
}

export function computeFieldStatistics(surveys: readonly StatSurvey[], observations: readonly StatObservation[], filters: StatFilters = {}): FieldStatistics {
  const surveyById = new Map(surveys.map((survey) => [survey.id, survey]));
  const localityOf = (surveyId: string) => { const raw = surveyById.get(surveyId)?.locality ?? ''; return { key: textKey(raw), label: stripQuotes(raw).replace(/\s+/g, ' ') }; };
  const options = { plants: new Labels(), localities: new Labels(), terms: new Labels() };
  for (const observation of observations) {
    const plant = plantOf(observation); options.plants.add(plant.key, plant.label);
    const locality = localityOf(observation.surveyId); if (locality.key) options.localities.add(locality.key, locality.label);
    for (const event of observation.adverseEvents) { const key = textKey(event.reportedTerm); if (key) options.terms.add(key, stripQuotes(event.reportedTerm)); }
  }

  const eventFilter = (event: StatEvent) => (!filters.term || textKey(event.reportedTerm) === filters.term)
    && (!filters.bodySystem || systemsOf(event).includes(filters.bodySystem));
  const eventFiltered = Boolean(filters.term || filters.bodySystem);
  const kept = observations.flatMap((observation) => {
    if (filters.plant && plantOf(observation).key !== filters.plant) return [];
    if (filters.locality && localityOf(observation.surveyId).key !== filters.locality) return [];
    if (filters.plantPart && !observation.uses.some((use) => use.plantParts.includes(filters.plantPart!))) return [];
    if (filters.preparation && !observation.uses.some((use) => use.preparationMethods.includes(filters.preparation!))) return [];
    if (filters.route && !observation.uses.some((use) => use.administrationRoutes.includes(filters.route!))) return [];
    const events = observation.adverseEvents.filter(eventFilter);
    if (eventFiltered && !events.length) return [];
    return [{ observation, events }];
  });

  const counters = Object.fromEntries(FREQUENCY_KEYS.map((key) => [key, new Counter()])) as Record<FrequencyKey, Counter>;
  const plants = new Map<string, PlantRow>();
  const systemPairs = new Counter(); const termPairs = new Counter();
  const respondents = new Set<string>(); let anonymousSources = 0;
  const identified = new Set<string>(); const validated = new Set<string>(); const surveysSeen = new Set<string>();
  let uses = 0; let sources = 0; let manifestations = 0; let withManifestation = 0;

  for (const { observation, events } of kept) {
    surveysSeen.add(observation.surveyId);
    const plant = plantOf(observation);
    const row = plants.get(plant.key) ?? { ...plant, observations: 0, observationsWithManifestation: 0, manifestations: 0 };
    row.observations += 1; row.manifestations += events.length; if (events.length) row.observationsWithManifestation += 1;
    plants.set(plant.key, row);
    if (observation.identificationStatus === 'confirmed' && observation.presumedScientificName.trim()) identified.add(textKey(observation.presumedScientificName));
    if (observation.validatedSpeciesId) validated.add(observation.validatedSpeciesId);
    const locality = localityOf(observation.surveyId); counters.localities.add(locality.key, locality.label);
    for (const use of observation.uses) {
      uses += 1;
      for (const part of use.plantParts) counters.plantParts.add(part);
      for (const method of use.preparationMethods) counters.preparations.add(method);
      for (const route of use.administrationRoutes) counters.routes.add(route);
      counters.mixtures.add(use.mixtureStatus || 'unknown');
    }
    for (const source of observation.sources) {
      sources += 1;
      const alias = textKey(source.respondentAlias);
      if (alias) respondents.add(`${observation.surveyId}|${alias}`); else anonymousSources += 1;
      counters.informantProfiles.add(source.informantProfile || 'unknown');
      counters.informantAgeGroups.add(source.informantAgeGroup || 'unknown');
    }
    if (events.length) withManifestation += 1;
    for (const event of events) {
      manifestations += 1;
      const term = textKey(event.reportedTerm); const termLabel = stripQuotes(event.reportedTerm);
      if (term) { counters.terms.add(term, termLabel); termPairs.add(`${plant.key}\u0000${term}`, termLabel); }
      for (const system of systemsOf(event)) { counters.bodySystems.add(system); systemPairs.add(`${plant.key}\u0000${system}`); }
      counters.severities.add(event.severity || 'unknown'); counters.evolutions.add(event.evolution || 'unknown');
      counters.onsetCategories.add(event.onsetCategory || 'unknown'); counters.patientAgeGroups.add(event.patientAgeGroup || 'unknown');
    }
  }

  const denominators = { observations: kept.length, uses, sources, manifestations };
  const denominatorOf: Record<FrequencyKey, number> = {
    terms: manifestations, bodySystems: manifestations, severities: manifestations, evolutions: manifestations, onsetCategories: manifestations,
    patientAgeGroups: manifestations, plantParts: uses, preparations: uses, routes: uses, mixtures: uses, localities: kept.length,
    informantProfiles: sources, informantAgeGroups: sources,
  };
  const pairs = (counter: Counter): Association[] => counter.entries().map(({ value, label, count }) => {
    const [plantKey, item] = value.split('\u0000'); const plant = plants.get(plantKey)!;
    return { plantKey, plantLabel: plant.label, value: item, label: label || item, count };
  });
  return {
    totals: {
      surveys: surveysSeen.size, observations: kept.length, plants: plants.size, identifiedSpecies: identified.size, validatedSpecies: validated.size,
      respondents: respondents.size + anonymousSources, manifestations, observationsWithManifestation: withManifestation, associations: termPairs.size,
    },
    denominators,
    frequencies: Object.fromEntries(FREQUENCY_KEYS.map((key) => [key, counters[key].entries().map((entry) => ({ ...entry, share: share(entry.count, denominatorOf[key]) }))])) as Record<FrequencyKey, Frequency[]>,
    plants: [...plants.values()].sort((a, b) => b.manifestations - a.manifestations || b.observations - a.observations || a.label.localeCompare(b.label, 'fr')),
    systemAssociations: pairs(systemPairs), termAssociations: pairs(termPairs),
    options: { plants: options.plants.sorted(), localities: options.localities.sorted(), terms: options.terms.sorted() },
  };
}

const FREQUENCY_KEYS: readonly FrequencyKey[] = ['terms', 'bodySystems', 'plantParts', 'preparations', 'routes', 'mixtures', 'localities',
  'informantProfiles', 'informantAgeGroups', 'patientAgeGroups', 'severities', 'evolutions', 'onsetCategories'];

/** Une manifestation sans système coché compte comme « non classé », pour que chaque manifestation apparaisse une fois au moins. */
function systemsOf(event: StatEvent): readonly string[] {
  const systems = event.bodySystems.filter((value) => value && value !== UNCLASSIFIED_SYSTEM);
  return systems.length ? systems : [UNCLASSIFIED_SYSTEM];
}

function share(count: number, denominator: number): number { return denominator ? Math.round((count / denominator) * 1000) / 1000 : 0; }

class Counter {
  private readonly items = new Map<string, { label: string; count: number }>();
  get size(): number { return this.items.size; }
  add(value: string, label = value): void { const item = this.items.get(value); if (item) item.count += 1; else this.items.set(value, { label, count: 1 }); }
  entries(): Array<{ value: string; label: string; count: number }> {
    return [...this.items.entries()].map(([value, item]) => ({ value, label: item.label, count: item.count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'));
  }
}

class Labels {
  private readonly items = new Map<string, string>();
  add(key: string, label: string): void { if (!this.items.has(key)) this.items.set(key, label); }
  sorted(): Choice[] { return [...this.items.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr')); }
}
