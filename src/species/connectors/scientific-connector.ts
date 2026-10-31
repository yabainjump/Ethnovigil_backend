export type JsonRecord = Record<string, unknown>;

export interface ConnectorStatus {
  id: string;
  name: string;
  mode: 'public_api' | 'authenticated_download' | 'official_dataset' | 'manual';
  state: 'available' | 'configuration_required' | 'manual_only';
  configured: boolean;
  bulkMethod: string;
  rightsNote: string;
}

export interface TaxonConnector {
  readonly id: string;
  status(): ConnectorStatus;
  lookup(name: string): Promise<JsonRecord>;
}

export interface MediaConnector {
  readonly id: string;
  status(): ConnectorStatus;
  lookupMedia(name: string): Promise<JsonRecord[]>;
}

export interface BibliographyConnector {
  readonly id: string;
  status(): ConnectorStatus;
  lookupPublications(name: string): Promise<JsonRecord[]>;
}
