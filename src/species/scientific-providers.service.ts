import { Injectable } from '@nestjs/common';
import { appEnvironment } from '../config/environment.js';
import { CrossrefConnector, EuropePmcConnector, PubmedConnector } from './connectors/bibliography.connectors.js';
import { GbifConnector } from './connectors/gbif.connector.js';
import { InaturalistConnector } from './connectors/inaturalist.connector.js';
import type { ConnectorStatus, JsonRecord } from './connectors/scientific-connector.js';
import { WikimediaConnector } from './connectors/wikimedia.connector.js';

@Injectable()
export class ScientificProvidersService {
  constructor(
    private readonly gbif: GbifConnector,
    private readonly inaturalist: InaturalistConnector,
    private readonly wikimedia: WikimediaConnector,
    private readonly europePmc: EuropePmcConnector,
    private readonly pubmed: PubmedConnector,
    private readonly crossref: CrossrefConnector,
  ) {}

  statuses(): ConnectorStatus[] {
    return [this.gbif.status(), this.inaturalist.status(), this.wikimedia.status(), this.europePmc.status(), this.pubmed.status(), this.crossref.status(),
      { id: 'wfo', name: 'World Flora Online', mode: 'official_dataset', state: 'available', configured: true,
        bulkMethod: 'Distribution officielle versionnée (Darwin Core) importée en flux après prévisualisation',
        rightsNote: 'Backbone WFO distribué sous CC0; conserver version, DOI et provenance.' },
      { id: 'powo', name: 'Plants of the World Online', mode: 'manual', state: 'manual_only', configured: false,
        bulkMethod: 'Vérification manuelle ou jeu de données autorisé par Kew', rightsNote: 'Aucune API publique supposée; respecter les conditions Kew.' },
      { id: 'african_plant_database', name: 'African Plant Database', mode: 'manual', state: 'manual_only', configured: false,
        bulkMethod: 'Import manuel de métadonnées autorisées', rightsNote: 'Aucun accès automatisé n’est activé sans accord documenté.' },
    ];
  }

  async candidate(requestedName: string): Promise<JsonRecord> {
    const base = await this.gbif.lookup(requestedName);
    const gbif = base['gbif'] as JsonRecord | undefined;
    const canonical = String(gbif?.['canonicalName'] ?? requestedName);
    if (base['ambiguous']) return { ...base, images: [], literature: [], enrichments: {} };
    const [inat, images, europePmc, pubmed, crossref] = await Promise.allSettled([
      this.inaturalist.lookup(canonical), this.wikimedia.lookupMedia(canonical),
      this.europePmc.lookupPublications(canonical), this.pubmed.lookupPublications(canonical), this.crossref.lookupPublications(canonical),
    ]);
    const literature = [...settled(europePmc), ...settled(pubmed), ...settled(crossref)];
    return { ...base, images: images.status === 'fulfilled' ? images.value : [],
      literature: deduplicatePublications(literature),
      enrichments: { inaturalist: inat.status === 'fulfilled' ? inat.value : { unavailable: true } } };
  }

  async enrichmentCandidate(requestedName: string, requestedProviders?: string[]): Promise<JsonRecord> {
    const base = await this.gbif.lookup(requestedName);
    const gbif = base['gbif'] as JsonRecord | undefined;
    const canonical = String(gbif?.['canonicalName'] ?? requestedName);
    if (base['ambiguous']) return { ...base, literature: [], enrichments: {}, retrievedAt: new Date().toISOString() };
    const configured = new Set(appEnvironment().scientificProviders);
    const enabled = new Set((requestedProviders ?? [...configured]).filter((provider) => configured.has(provider)));
    const [inat, europePmc, pubmed, crossref] = await Promise.allSettled([
      enabled.has('inaturalist') ? this.inaturalist.lookup(canonical) : Promise.resolve({ disabled: true }),
      enabled.has('europe_pmc') ? this.europePmc.lookupPublications(canonical) : Promise.resolve([]),
      enabled.has('pubmed') ? this.pubmed.lookupPublications(canonical) : Promise.resolve([]),
      enabled.has('crossref') ? this.crossref.lookupPublications(canonical) : Promise.resolve([]),
    ]);
    return {
      ...base,
      literature: deduplicatePublications([...settled(europePmc), ...settled(pubmed), ...settled(crossref)]),
      enrichments: { inaturalist: inat.status === 'fulfilled' ? inat.value : { unavailable: true } },
      retrievedAt: new Date().toISOString(),
    };
  }
}

function settled(result: PromiseSettledResult<JsonRecord[]>): JsonRecord[] {
  return result.status === 'fulfilled' ? result.value : [];
}

export function deduplicatePublications(rows: JsonRecord[]) {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const doi = String(row['doi'] ?? '').trim().toLowerCase();
    const pmid = String(row['pmid'] ?? '').trim().toLowerCase();
    const title = String(row['title'] ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    const key = doi ? `doi:${doi}` : pmid ? `pmid:${pmid}` : `title:${title}:${String(row['year'] ?? '')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
