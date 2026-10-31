import { Injectable } from '@nestjs/common';
import { appEnvironment } from '../../config/environment.js';
import { ProviderHttpService } from './provider-http.service.js';
import type { ConnectorStatus, JsonRecord, TaxonConnector } from './scientific-connector.js';

@Injectable()
export class GbifConnector implements TaxonConnector {
  readonly id = 'gbif';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus {
    const env = appEnvironment();
    return {
      id: this.id,
      name: 'GBIF',
      mode: 'public_api',
      state: 'available',
      configured: Boolean(env.gbifUsername && env.gbifPassword),
      bulkMethod: 'API de téléchargement GBIF authentifiée; API publique pour les recherches ciblées',
      rightsNote: 'Conserver dataset, licence, citation et DOI du téléchargement.',
    };
  }
  async lookup(requestedName: string): Promise<JsonRecord> {
    const match = await this.http.json(
      `https://api.gbif.org/v1/species/match?name=${encodeURIComponent(requestedName)}&kingdom=Plantae`,
    );
    const confidence = Number(match['confidence'] ?? 0);
    const ambiguous = confidence < 90 || match['matchType'] !== 'EXACT' || !match['usageKey'];
    if (ambiguous) return { requestedName, ambiguous: true, gbif: match, synonyms: [] };
    const key = Number(match['usageKey']);
    const [occurrences, synonyms] = await Promise.all([
      this.http.json(`https://api.gbif.org/v1/occurrence/search?taxon_key=${key}&country=CM&limit=0`).catch(() => ({ count: null })),
      this.http.json(`https://api.gbif.org/v1/species/${key}/synonyms?limit=100`).catch(() => ({ results: [] })),
    ]);
    return {
      requestedName,
      ambiguous: false,
      gbif: {
        ...match,
        cameroonOccurrenceCount: occurrences['count'] ?? null,
        sourceUrl: `https://www.gbif.org/species/${key}`,
        accessedAt: new Date().toISOString(),
      },
      synonyms: Array.isArray(synonyms['results']) ? synonyms['results'] : [],
    };
  }
}
