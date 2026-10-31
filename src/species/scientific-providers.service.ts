import { Injectable } from '@nestjs/common';
import { EuropePmcConnector, PubmedConnector } from './connectors/bibliography.connectors.js';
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
  ) {}

  statuses(): ConnectorStatus[] {
    return [this.gbif.status(), this.inaturalist.status(), this.wikimedia.status(), this.europePmc.status(), this.pubmed.status(),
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
    const [inat, images, europePmc, pubmed] = await Promise.allSettled([
      this.inaturalist.lookup(canonical), this.wikimedia.lookupMedia(canonical),
      this.europePmc.lookupPublications(canonical), this.pubmed.lookupPublications(canonical),
    ]);
    const literature = [...(europePmc.status === 'fulfilled' ? europePmc.value : []), ...(pubmed.status === 'fulfilled' ? pubmed.value : [])];
    return { ...base, images: images.status === 'fulfilled' ? images.value : [],
      literature: deduplicate(literature, (x) => `${String(x['pmid'] ?? '')}:${String(x['doi'] ?? '')}:${String(x['title'] ?? '')}`),
      enrichments: { inaturalist: inat.status === 'fulfilled' ? inat.value : { unavailable: true } } };
  }
}

function deduplicate(rows: JsonRecord[], key: (row: JsonRecord) => string) {
  const seen = new Set<string>();
  return rows.filter((row) => { const value = key(row).toLowerCase(); if (seen.has(value)) return false; seen.add(value); return true; });
}
