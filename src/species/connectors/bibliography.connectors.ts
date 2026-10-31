import { Injectable } from '@nestjs/common';
import { appEnvironment } from '../../config/environment.js';
import { ProviderHttpService } from './provider-http.service.js';
import type { BibliographyConnector, ConnectorStatus, JsonRecord } from './scientific-connector.js';

@Injectable()
export class EuropePmcConnector implements BibliographyConnector {
  readonly id = 'europe_pmc';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus { return { id: this.id, name: 'Europe PMC', mode: 'public_api', state: 'available', configured: true,
    bulkMethod: 'API de métadonnées paginée', rightsNote: 'Métadonnées seulement; aucun texte intégral téléchargé.' }; }
  async lookupPublications(name: string): Promise<JsonRecord[]> {
    const data = await this.http.json(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`\"${name}\"`)}&format=json&pageSize=8`);
    const rows = (((data['resultList'] as JsonRecord | undefined)?.['result']) as JsonRecord[] | undefined) ?? [];
    return rows.map((x) => ({ provider: this.id, externalId: String(x['pmid'] ?? x['pmcid'] ?? x['doi'] ?? ''), authors: String(x['authorString'] ?? ''),
      year: Number(x['pubYear'] ?? 0) || null, title: String(x['title'] ?? ''), containerTitle: String(x['journalTitle'] ?? ''), doi: String(x['doi'] ?? ''),
      pmid: String(x['pmid'] ?? ''), publicationType: String(x['pubType'] ?? ''), officialUrl: x['pmid'] ? `https://europepmc.org/article/MED/${x['pmid']}` : `https://europepmc.org/search?query=${encodeURIComponent(name)}`,
      rights: 'Metadata supplied by Europe PMC; full text not downloaded', license: '' })).filter((x) => x.externalId && x.title);
  }
}

@Injectable()
export class PubmedConnector implements BibliographyConnector {
  readonly id = 'pubmed';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus { return { id: this.id, name: 'PubMed / NCBI', mode: 'public_api', state: 'available', configured: Boolean(appEnvironment().ncbiApiKey),
    bulkMethod: 'E-utilities avec historique et lots; 3 req/s sans clé, 10 req/s avec clé', rightsNote: 'Métadonnées seulement; résumés non recopiés automatiquement.' }; }
  async lookupPublications(name: string): Promise<JsonRecord[]> {
    const key = appEnvironment().ncbiApiKey;
    const common = `tool=ethnovigil&email=admin%40ethnovigil.local${key ? `&api_key=${encodeURIComponent(key)}` : ''}`;
    const search = await this.http.json(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=5&term=${encodeURIComponent(`\"${name}\"`)}&${common}`);
    const ids = (((search['esearchresult'] as JsonRecord | undefined)?.['idlist']) as string[] | undefined) ?? [];
    if (!ids.length) return [];
    const summary = await this.http.json(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}&${common}`);
    const result = (summary['result'] as JsonRecord | undefined) ?? {};
    return ids.map((id) => result[id] as JsonRecord).filter(Boolean).map((x) => ({ provider: this.id, externalId: String(x['uid'] ?? ''),
      authors: Array.isArray(x['authors']) ? (x['authors'] as JsonRecord[]).map((a) => String(a['name'] ?? '')).join(', ') : '',
      year: Number(String(x['pubdate'] ?? '').slice(0, 4)) || null, title: String(x['title'] ?? ''), containerTitle: String(x['fulljournalname'] ?? x['source'] ?? ''),
      doi: '', pmid: String(x['uid'] ?? ''), publicationType: Array.isArray(x['pubtype']) ? (x['pubtype'] as string[]).join(', ') : '',
      officialUrl: `https://pubmed.ncbi.nlm.nih.gov/${String(x['uid'])}/`, rights: 'NCBI bibliographic metadata; full text not downloaded', license: '' }));
  }
}
