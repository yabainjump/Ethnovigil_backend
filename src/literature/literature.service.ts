import { Injectable, NotFoundException } from '@nestjs/common';
import { BODY_SYSTEMS } from '../observations/field-vocabulary.js';
import { compareSpecies, investigationSignals, type InvestigationSignal, type SpeciesComparison } from './literature-comparison.js';
import { LiteratureRepository } from './literature.repository.js';

const SYSTEM_LABELS: Record<(typeof BODY_SYSTEMS)[number], string> = {
  digestive: 'digestif', neurological: 'neurologique', cutaneous: 'cutané', cardiovascular: 'cardiovasculaire', respiratory: 'respiratoire',
  hepatic: 'hépatique', 'renal-urinary': 'rénal ou urinaire', hematological: 'hématologique', 'immunological-allergic': 'immunologique ou allergique',
  reproductive: 'reproductif', general: 'général', other: 'autre', unclassified: 'non classé',
};
const systemLabel = (value: string) => SYSTEM_LABELS[value as keyof typeof SYSTEM_LABELS] ?? value;
export const COMPARISON_NOTICE = 'Rapprochement descriptif : une manifestation retrouvée dans les deux sources, ou une seule, ne démontre ni causalité ni toxicité. Les écarts sont des pistes d’investigation complémentaire.';

export interface SpeciesOverview {
  speciesId: string; scientificName: string; validationStatus: string; confirmedObservations: number; presumedObservations: number;
  manifestations: number; documented: number; both: number; fieldOnly: number; literatureOnly: number;
}

/** Comparaison terrain/littérature et pistes à investiguer, pour les réviseurs et l'administrateur (ADR-0025). */
@Injectable()
export class LiteratureService {
  constructor(private readonly repository: LiteratureRepository) {}

  async overview(): Promise<{ notice: string; species: SpeciesOverview[] }> {
    const { comparisons, species } = await this.compareAll();
    const rows = [...comparisons.entries()].map(([speciesId, comparison]) => {
      const info = species.get(speciesId)!;
      return { speciesId, scientificName: info.scientificName, validationStatus: info.validationStatus,
        confirmedObservations: comparison.field.confirmedObservations, presumedObservations: comparison.field.presumedObservations,
        manifestations: comparison.field.manifestations, documented: comparison.both.length + comparison.literatureOnly.length + comparison.literatureUnlinked.length,
        both: comparison.both.length, fieldOnly: comparison.fieldOnly.length, literatureOnly: comparison.literatureOnly.length };
    });
    return { notice: COMPARISON_NOTICE, species: rows.sort((a, b) => b.manifestations - a.manifestations || a.scientificName.localeCompare(b.scientificName, 'fr')) };
  }

  async comparison(speciesId: string): Promise<SpeciesComparison & { notice: string; speciesId: string; scientificName: string; validationStatus: string }> {
    const { comparisons, species } = await this.compareAll();
    const comparison = comparisons.get(speciesId); const info = species.get(speciesId);
    if (!comparison || !info) throw new NotFoundException('No field or literature data for this species');
    return { ...comparison, notice: COMPARISON_NOTICE, speciesId, scientificName: info.scientificName, validationStatus: info.validationStatus };
  }

  async signals(): Promise<{ notice: string; signals: InvestigationSignal[] }> {
    const { comparisons, species, events } = await this.compareAll();
    const labelled = new Map([...comparisons.entries()].map(([id, comparison]) => [id, { label: species.get(id)?.scientificName ?? id, comparison }]));
    return { notice: 'Pistes à investiguer : elles signalent des associations rapportées, sans conclure à une causalité ni à une toxicité.',
      signals: investigationSignals(events, labelled, systemLabel) };
  }

  /** Une comparaison par espèce ayant des données de terrain rattachées ou des affirmations validées comparables. */
  private async compareAll() {
    const [events, counts, documentedIds, termSystems] = await Promise.all([this.repository.fieldEvents(), this.repository.linkedObservationCounts(),
      this.repository.speciesWithAssertions(), this.repository.termSystems()]);
    const speciesIds = [...new Set([...counts.map((row) => row.speciesId), ...documentedIds])];
    const [assertions, speciesRows] = await Promise.all([this.repository.assertions(speciesIds), this.repository.species(speciesIds)]);
    const species = new Map(speciesRows.map((row) => [row.id, row]));
    const comparisons = new Map<string, SpeciesComparison>();
    for (const id of speciesIds) {
      const comparison = compareSpecies(events.filter((event) => event.speciesId === id), assertions.filter((assertion) => assertion.speciesId === id),
        (termId) => termSystems.get(termId) ?? 'unclassified');
      const count = counts.find((row) => row.speciesId === id);
      comparison.field.confirmedObservations = count?.confirmed ?? 0; comparison.field.presumedObservations = count?.presumed ?? 0;
      comparison.field.observations = comparison.field.confirmedObservations + comparison.field.presumedObservations;
      comparisons.set(id, comparison);
    }
    return { comparisons, species, events };
  }
}
