import { Injectable } from '@nestjs/common';
import { appEnvironment } from '../../config/environment.js';
import { ProviderHttpService } from './provider-http.service.js';
import { decideAbstract } from './authorized-abstract.js';
import { cleanScientificText } from './scientific-text.js';
import type { BibliographyConnector, ConnectorStatus, JsonRecord } from './scientific-connector.js';

@Injectable()
export class EuropePmcConnector implements BibliographyConnector {
  readonly id = 'europe_pmc';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus { return { id: this.id, name: 'Europe PMC', mode: 'public_api', state: 'available', configured: true,
    bulkMethod: 'API de métadonnées paginée',
    rightsNote: 'Métadonnées ; résumé conservé seulement si l’article est en accès ouvert sous licence libre (ADR-0034). Aucun texte intégral téléchargé.' }; }
  async lookupPublications(name: string): Promise<JsonRecord[]> {
    // `resultType=core` ajoute le résumé, l'accès ouvert et la licence. Le résumé n'est conservé que si cette
    // licence l'autorise : c'est `decideAbstract` qui tranche, et elle seule (ADR-0034).
    const data = await this.http.json(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`\"${name}\"`)}&format=json&resultType=core&pageSize=8`);
    const rows = (((data['resultList'] as JsonRecord | undefined)?.['result']) as JsonRecord[] | undefined) ?? [];
    return rows.map((x) => {
      const decision = decideAbstract(x);
      return { provider: this.id, externalId: String(x['pmid'] ?? x['pmcid'] ?? x['doi'] ?? ''), authors: String(x['authorString'] ?? ''),
        year: Number(x['pubYear'] ?? 0) || null, title: cleanScientificText(x['title']), containerTitle: cleanScientificText(x['journalTitle']), doi: String(x['doi'] ?? ''),
        pmid: String(x['pmid'] ?? ''), publicationType: String(x['pubType'] ?? ''), officialUrl: x['pmid'] ? `https://europepmc.org/article/MED/${x['pmid']}` : `https://europepmc.org/search?query=${encodeURIComponent(name)}`,
        authorizedAbstract: decision.abstract, rights: decision.rights, license: decision.license };
    }).filter((x) => x.externalId && x.title);
  }
}

@Injectable()
export class PubmedConnector implements BibliographyConnector {
  readonly id = 'pubmed';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus { return { id: this.id, name: 'PubMed / NCBI', mode: 'public_api', state: 'available', configured: Boolean(appEnvironment().ncbiApiKey),
    bulkMethod: 'E-utilities avec historique et lots; 3 req/s sans clé, 10 req/s avec clé', rightsNote: 'Métadonnées seulement; résumés non recopiés automatiquement.' }; }
  async lookupPublications(name: string): Promise<JsonRecord[]> {
    const environment = appEnvironment();
    const common = `tool=${encodeURIComponent(environment.ncbiTool)}${environment.ncbiEmail ? `&email=${encodeURIComponent(environment.ncbiEmail)}` : ''}${environment.ncbiApiKey ? `&api_key=${encodeURIComponent(environment.ncbiApiKey)}` : ''}`;
    const search = await this.http.json(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=5&term=${encodeURIComponent(`\"${name}\"`)}&${common}`);
    const ids = (((search['esearchresult'] as JsonRecord | undefined)?.['idlist']) as string[] | undefined) ?? [];
    if (!ids.length) return [];
    const summary = await this.http.json(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}&${common}`);
    const result = (summary['result'] as JsonRecord | undefined) ?? {};
    return ids.map((id) => result[id] as JsonRecord).filter(Boolean).map((x) => ({ provider: this.id, externalId: String(x['uid'] ?? ''),
      authors: Array.isArray(x['authors']) ? (x['authors'] as JsonRecord[]).map((a) => String(a['name'] ?? '')).join(', ') : '',
      year: Number(String(x['pubdate'] ?? '').slice(0, 4)) || null, title: cleanScientificText(x['title']), containerTitle: cleanScientificText(x['fulljournalname'] ?? x['source']),
      doi: '', pmid: String(x['uid'] ?? ''), publicationType: Array.isArray(x['pubtype']) ? (x['pubtype'] as string[]).join(', ') : '',
      officialUrl: `https://pubmed.ncbi.nlm.nih.gov/${String(x['uid'])}/`, rights: 'NCBI bibliographic metadata; full text not downloaded', license: '' }));
  }
}

@Injectable()
export class CrossrefConnector implements BibliographyConnector {
  readonly id = 'crossref';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus {
    return {
      id: this.id,
      name: 'Crossref',
      mode: 'public_api',
      state: 'available',
      configured: Boolean(appEnvironment().crossrefMailto),
      bulkMethod: 'API REST publique ciblée; pool poli lorsque CROSSREF_MAILTO est configuré',
      rightsNote: 'Métadonnées bibliographiques uniquement; aucun résumé recopié automatiquement.',
    };
  }
  async lookupPublications(name: string): Promise<JsonRecord[]> {
    const mailto = appEnvironment().crossrefMailto;
    const query = new URLSearchParams({
      'query.bibliographic': `"${name}"`,
      rows: '5',
      select: 'DOI,title,author,published-print,published-online,container-title,URL,type,publisher',
    });
    if (mailto) query.set('mailto', mailto);
    const data = await this.http.json(`https://api.crossref.org/v1/works?${query.toString()}`);
    const message = data['message'] as JsonRecord | undefined;
    const rows = (message?.['items'] as JsonRecord[] | undefined) ?? [];
    return rows.map((row) => {
      const doi = String(row['DOI'] ?? '').trim();
      const authors = Array.isArray(row['author'])
        ? (row['author'] as JsonRecord[]).map((author) => `${String(author['given'] ?? '')} ${String(author['family'] ?? '')}`.trim()).filter(Boolean).join(', ')
        : '';
      return {
        provider: this.id,
        externalId: doi,
        authors,
        year: crossrefYear(row),
        title: cleanScientificText(firstString(row['title'])),
        containerTitle: cleanScientificText(firstString(row['container-title']) || row['publisher']),
        doi,
        pmid: '',
        publicationType: String(row['type'] ?? ''),
        officialUrl: String(row['URL'] ?? (doi ? `https://doi.org/${doi}` : '')),
        rights: 'Crossref bibliographic metadata; abstract not copied',
        license: '',
      };
    }).filter((row) => row.externalId && row.title && row.officialUrl);
  }
}

function firstString(value: unknown) {
  return Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '');
}

function crossrefYear(row: JsonRecord): number | null {
  for (const key of ['published-print', 'published-online']) {
    const date = row[key] as JsonRecord | undefined;
    const parts = date?.['date-parts'];
    if (Array.isArray(parts) && Array.isArray(parts[0])) {
      const year = Number(parts[0][0]);
      if (Number.isInteger(year)) return year;
    }
  }
  return null;
}
