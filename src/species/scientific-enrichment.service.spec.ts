import { describe, expect, it } from 'vitest';
import { buildEnrichmentProposal } from './scientific-enrichment.service.js';
import { deduplicatePublications } from './scientific-providers.service.js';

const species = {
  version: 3,
  scientific_name: 'Prunus africana',
  genus: 'Prunus',
  family: 'Rosaceae',
  taxonomic_author: '(Hook.f.) Kalkman',
  taxon_rank: 'species',
  taxonomic_status: 'accepted',
};

describe('scientific enrichment proposal', () => {
  it('creates a traceable proposal without inventing unavailable fields', () => {
    const proposal = buildEnrichmentProposal(species, {
      ambiguous: false,
      gbif: { canonicalName: 'Prunus africana', scientificName: 'Prunus africana (Hook.f.) Kalkman', genus: 'Prunus', family: 'Rosaceae', rank: 'SPECIES', status: 'ACCEPTED', usageKey: 3021060, sourceUrl: 'https://www.gbif.org/species/3021060', confidence: 100, matchType: 'EXACT' },
      synonyms: [{ scientificName: 'Pygeum africanum', key: 1 }],
      enrichments: { inaturalist: { matched: true, externalId: '123', sourceUrl: 'https://www.inaturalist.org/taxa/123' } },
      literature: [{ provider: 'crossref', externalId: '10.1/test', title: 'Metadata', officialUrl: 'https://doi.org/10.1/test' }],
      retrievedAt: '2026-11-02T00:00:00.000Z',
    });
    expect(proposal.status).toBe('review_pending');
    expect(proposal.current.version).toBe(3);
    expect(proposal.proposed['externalIdentifiers']).toHaveLength(2);
    expect(proposal.unavailable).toContain('usages_ethnobotaniques');
    expect(proposal.proposed).not.toHaveProperty('images');
  });

  it('keeps an ambiguous match as a conflict and does not silently replace taxonomy', () => {
    const proposal = buildEnrichmentProposal(species, { ambiguous: true, gbif: { canonicalName: 'Prunus sp.' } });
    expect(proposal.status).toBe('conflict');
    expect((proposal.proposed['taxonomy'] as Record<string, unknown>)['ambiguous']).toBe(true);
  });

  it('deduplicates bibliography by DOI before provider identifier', () => {
    expect(deduplicatePublications([
      { provider: 'crossref', externalId: 'x', doi: '10.1/SAME', title: 'A', year: 2025 },
      { provider: 'europe_pmc', externalId: 'y', doi: '10.1/same', title: 'A copy', year: 2025 },
    ])).toHaveLength(1);
  });
});
