import { Injectable } from '@nestjs/common';
import { appEnvironment } from '../../config/environment.js';
import { ProviderHttpService } from './provider-http.service.js';
import type { ConnectorStatus, JsonRecord, TaxonConnector } from './scientific-connector.js';

@Injectable()
export class InaturalistConnector implements TaxonConnector {
  readonly id = 'inaturalist';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus {
    return {
      id: this.id,
      name: 'iNaturalist',
      mode: 'public_api',
      state: 'available',
      configured: Boolean(appEnvironment().inaturalistAccessToken),
      bulkMethod: 'Exports iNaturalist ou jeu iNaturalist publié sur GBIF; jamais une boucle de recherche massive',
      rightsNote: 'Licence propre à chaque observation et média; validation humaine requise.',
    };
  }
  async lookup(name: string): Promise<JsonRecord> {
    const data = await this.http.json(
      `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(name)}&rank=species&is_active=true&per_page=10`,
    );
    const rows = Array.isArray(data['results']) ? (data['results'] as JsonRecord[]) : [];
    const exact = rows.find((row) => String(row['name'] ?? '').toLowerCase() === name.toLowerCase());
    if (!exact) return { matched: false };
    return {
      matched: true,
      externalId: String(exact['id'] ?? ''),
      scientificName: String(exact['name'] ?? ''),
      preferredCommonName: String(exact['preferred_common_name'] ?? ''),
      rank: String(exact['rank'] ?? ''),
      observationsCount: Number(exact['observations_count'] ?? 0),
      sourceUrl: `https://www.inaturalist.org/taxa/${String(exact['id'])}`,
      accessedAt: new Date().toISOString(),
    };
  }
}
